use std::io::{self, ErrorKind};
use std::ops::ControlFlow::{self, Break, Continue};
use std::path::Path;

use anyhow::{Context, Result, bail, ensure};
use async_tempfile::TempFile;
use futures::TryStreamExt;
use reqwest::{Method, Response, StatusCode, header};
use tokio::fs;
use tokio::io::{AsyncSeekExt, AsyncWrite, AsyncWriteExt, BufWriter};
use tokio::process::Command;
use tokio_util::io::StreamReader;

use crate::bilibili::{BestStream, Client, ErrorForStatusExt};
use crate::config::ARGS;

const BUFFER_SIZE: usize = 2 * 1024 * 1024;
const MAX_RETRIES: usize = 5;

pub struct Downloader {
    client: Client,
    max_chunk_size: u64,
    cdn_sorting: bool,
}

impl Downloader {
    // Downloader 使用带有默认 Header 的 Client 构建
    // 拿到 url 后下载文件不需要任何 cookie 作为身份凭证
    // 但如果不设置默认 Header，下载时会遇到 403 Forbidden 错误
    pub fn new(client: Client, chunk_size_mib: u64, cdn_sorting: bool) -> Self {
        Self {
            client,
            max_chunk_size: chunk_size_mib * (1 << 20),
            cdn_sorting,
        }
    }

    pub async fn fetch_image(&self, url: &str, path: &Path) -> Result<()> {
        let resp = self
            .client
            .request(Method::GET, url, None)
            .send()
            .await?
            .error_for_status_ext()?;
        let mut file = BufWriter::with_capacity(BUFFER_SIZE, TempFile::new().await?);
        resp.copy_to(&mut file).await?;
        file.flush().await?;
        persist_temp_file(file.into_inner(), path).await
    }

    pub async fn fetch_video(&self, streams: &BestStream, path: &Path) -> Result<()> {
        let file = match streams {
            BestStream::Mixed(video) | BestStream::VideoAudio { video, audio: None } => {
                self.fetch_stream(video.url(self.cdn_sorting)).await?
            }
            BestStream::VideoAudio {
                video,
                audio: Some(audio),
            } => {
                let (video, audio) = tokio::try_join!(
                    self.fetch_stream(video.url(self.cdn_sorting)),
                    self.fetch_stream(audio.url(self.cdn_sorting))
                )?;
                merge(video, audio).await?
            }
        };
        persist_temp_file(file, path).await
    }

    async fn fetch_stream(&self, url: &str) -> Result<TempFile> {
        let mut file = BufWriter::with_capacity(BUFFER_SIZE, TempFile::new().await?);
        let mut file_size = None;
        let mut offset = 0u64;
        let mut retries = 0;
        loop {
            // 参考 yt-dlp 引入些许随机浮动
            let chunk_size = rand::random_range(self.max_chunk_size * 95 / 100..=self.max_chunk_size);
            let end = offset.saturating_add(chunk_size).min(file_size.unwrap_or(u64::MAX)) - 1;
            let result: Result<ControlFlow<(), u64>> = async {
                let resp = self
                    .client
                    .request(Method::GET, url, None)
                    .header(header::ACCEPT_ENCODING, "identity")
                    .header(header::RANGE, format!("bytes={offset}-{end}"))
                    .send()
                    .await?
                    .error_for_status_ext()?;
                match resp.status() {
                    StatusCode::OK => {
                        // 服务器忽略了 Range，直接从头写入完整数据
                        if offset > 0 {
                            file.rewind().await?;
                            file.get_ref().set_len(0).await?;
                        }
                        file_size = resp.header_content_length();
                        resp.copy_to(&mut file).await?;
                        Ok(Break(()))
                    }
                    StatusCode::PARTIAL_CONTENT => {
                        let (start, last, size) = resp.header_content_range().context("invalid Content-Range")?;
                        ensure!(
                            start == offset && last <= end,
                            "unexpected Content-Range: bytes {start}-{last}/{size} for bytes={offset}-{end}"
                        );
                        ensure!(
                            file_size.is_none_or(|previous| previous == size),
                            "file size changed during download"
                        );
                        file_size = Some(size);
                        let received = resp.copy_to(&mut file).await?;
                        let expected = last - start + 1;
                        ensure!(received == expected, io::Error::from(ErrorKind::UnexpectedEof));
                        let next = last + 1;
                        if next == size {
                            Ok(Break(()))
                        } else {
                            Ok(Continue(next))
                        }
                    }
                    status => bail!("unexpected HTTP status: {status}"),
                }
            }
            .await;
            match result {
                Ok(Break(())) => break,
                Ok(Continue(next)) => offset = next,
                Err(e) if retries < MAX_RETRIES && is_retryable(&e) => {
                    file.flush().await?;
                    offset = file.stream_position().await?;
                    if file_size == Some(offset) {
                        break;
                    }
                    retries += 1;
                }
                Err(e) => {
                    file.into_inner().drop_async().await;
                    return Err(e);
                }
            }
        }
        file.flush().await?;
        Ok(file.into_inner())
    }
}

async fn merge(video: TempFile, audio: TempFile) -> Result<TempFile> {
    let output_file = TempFile::new().await?;
    let output = Command::new(ARGS.ffmpeg_path.as_deref().unwrap_or("ffmpeg"))
        .args([
            "-i",
            video.file_path().to_string_lossy().as_ref(),
            "-i",
            audio.file_path().to_string_lossy().as_ref(),
            "-c",
            "copy",
            "-strict",
            "unofficial",
            "-f",
            "mp4",
            "-y",
            output_file.file_path().to_string_lossy().as_ref(),
        ])
        .output()
        .await
        .context("failed to run ffmpeg")?;
    if !output.status.success() {
        bail!("ffmpeg error: {}", str::from_utf8(&output.stderr).unwrap_or("unknown"));
    }
    tokio::join!(video.drop_async(), audio.drop_async());
    Ok(output_file)
}

fn is_retryable(e: &anyhow::Error) -> bool {
    if let Some(e) = e.downcast_ref::<reqwest::Error>() {
        return e.is_timeout()
            || e.is_request()
            || e.is_body()
            || e.is_decode()
            || e.status().is_some_and(|s| s.is_server_error());
    }
    e.downcast_ref::<io::Error>().is_some_and(|e| {
        e.kind() == ErrorKind::UnexpectedEof || e.get_ref().is_some_and(|inner| inner.is::<reqwest::Error>())
    })
}

async fn persist_temp_file(file: TempFile, path: &Path) -> Result<()> {
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent).await?;
    }
    fs::copy(file.file_path(), path).await?;
    file.drop_async().await;
    Ok(())
}

trait ResponseExt {
    /// reqwest 的 content_length() 返回响应体大小，不一定等于 Content-Length 头的值。
    /// https://github.com/seanmonstar/reqwest/issues/1814
    fn header_content_length(&self) -> Option<u64>;
    fn header_content_range(&self) -> Option<(u64, u64, u64)>;
    async fn copy_to<W: AsyncWrite + Unpin>(self, writer: &mut W) -> Result<u64>;
}

impl ResponseExt for Response {
    fn header_content_length(&self) -> Option<u64> {
        self.headers()
            .get(header::CONTENT_LENGTH)
            .and_then(|v| v.to_str().ok())
            .and_then(|s| s.parse::<u64>().ok())
    }

    fn header_content_range(&self) -> Option<(u64, u64, u64)> {
        let value = self.headers().get(header::CONTENT_RANGE)?.to_str().ok()?;
        let (range, size) = value.strip_prefix("bytes ")?.split_once('/')?;
        let (start, end) = range.split_once('-')?;
        let (start, end, size) = (start.parse().ok()?, end.parse().ok()?, size.parse().ok()?);
        (start <= end && end < size).then_some((start, end, size))
    }

    async fn copy_to<W: AsyncWrite + Unpin>(self, writer: &mut W) -> Result<u64> {
        let expected = self.header_content_length();
        let mut stream_reader = StreamReader::new(self.bytes_stream().map_err(io::Error::other));
        let received = tokio::io::copy(&mut stream_reader, writer).await?;
        match (expected, received) {
            (_, 0) => bail!("empty response body"),
            (Some(size), n) if n < size => bail!(io::Error::from(ErrorKind::UnexpectedEof)),
            _ => Ok(received),
        }
    }
}

#[cfg(test)]
mod tests {
    use std::path::Path;

    use anyhow::Result;

    use crate::bilibili::{BiliClient, Video};
    use crate::config::VersionedConfig;
    use crate::database::setup_database;
    use crate::downloader::Downloader;

    #[ignore = "only for manual test"]
    #[tokio::test(flavor = "multi_thread")]
    async fn test_parse_and_download_video() -> Result<()> {
        VersionedConfig::init_for_test(&setup_database(Path::new("./test.sqlite")).await?).await?;
        let config = VersionedConfig::get().read();
        let client = BiliClient::new();
        let video = Video::new(&client, "BV1QJmaYKEv4", &config.credential);
        let pages = video.get_pages().await.expect("failed to get pages");
        let first_page = pages.into_iter().next().expect("no page found");
        let mut page_analyzer = video
            .get_page_analyzer(&first_page)
            .await
            .expect("failed to get page analyzer");
        let json_info = serde_json::to_string_pretty(&page_analyzer.info)?;
        tokio::fs::write("./debug_playurl.json", json_info).await?;
        let best_stream = page_analyzer
            .best_stream(&config.filter_option)
            .expect("failed to get best stream");
        let downloader = Downloader::new(client.client, config.download_chunk_size, config.cdn_sorting);
        downloader
            .fetch_video(&best_stream, Path::new("./output.mp4"))
            .await
            .expect("failed to download video");
        Ok(())
    }
}
