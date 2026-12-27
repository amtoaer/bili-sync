use std::collections::HashSet;
use std::io::ErrorKind;
use std::path::{Path, PathBuf};
use std::time::Duration;

use anyhow::{Context, Result, bail, ensure};
use bili_sync_entity::submission;
use futures::StreamExt;
use reqwest::{Url, header, redirect};
use serde::Serialize;
use serde_json::Value;
use tokio::{fs, io::AsyncWriteExt};
use uuid::Uuid;

use crate::bilibili::{BiliClient, Credential, Dynamic, ErrorForStatusExt};

const MAX_IMAGE_BYTES: u64 = 50 * 1024 * 1024;

#[derive(Debug)]
struct GraphicPost {
    id: String,
    author: String,
    published_at: i64,
    title: String,
    text: String,
    images: Vec<Url>,
}

#[derive(Serialize)]
struct SavedImage {
    filename: String,
    source: String,
}

#[derive(Serialize)]
struct SavedPost<'a> {
    id: &'a str,
    author: &'a str,
    upper_id: i64,
    published_at: i64,
    source: String,
    title: &'a str,
    text: &'a str,
    images: &'a [SavedImage],
}

fn timestamp(item: &Value) -> Option<i64> {
    let v = &item["modules"]["module_author"]["pub_ts"];
    v.as_i64().or_else(|| v.as_str()?.parse().ok()).filter(|n| *n > 0)
}

fn image_url(value: &str) -> Result<Url> {
    let absolute = if value.starts_with("//") {
        format!("https:{value}")
    } else {
        value.to_owned()
    };
    let mut url = Url::parse(&absolute)?;
    if url.scheme() == "http" {
        url.set_scheme("https")
            .map_err(|_| anyhow::anyhow!("invalid image scheme"))?;
    }
    ensure!(
        url.scheme() == "https"
            && url.username().is_empty()
            && url.password().is_none()
            && url.port_or_known_default() == Some(443)
            && url
                .host_str()
                .is_some_and(|host| host == "hdslb.com" || host.ends_with(".hdslb.com")),
        "image URL is not an allowed Bilibili CDN URL"
    );
    Ok(url)
}

fn parse_post(item: &Value) -> Result<Option<GraphicPost>> {
    let kind = item["type"].as_str().unwrap_or_default();
    if !matches!(kind, "DYNAMIC_TYPE_DRAW" | "DYNAMIC_TYPE_WORD" | "DYNAMIC_TYPE_OPUS") {
        return Ok(None);
    }
    let id = item["id_str"].as_str().context("graphic dynamic without id")?;
    ensure!(
        !id.is_empty() && id.len() <= 32 && id.bytes().all(|b| b.is_ascii_digit()),
        "invalid dynamic id"
    );
    let published_at = timestamp(item).context("graphic dynamic without valid timestamp")?;
    let modules = &item["modules"];
    let dynamic = &modules["module_dynamic"];
    let opus = &dynamic["major"]["opus"];
    let text = opus["summary"]["text"]
        .as_str()
        .filter(|text| !text.is_empty())
        .or_else(|| dynamic["desc"]["text"].as_str())
        .unwrap_or_default()
        .to_owned();
    let title = opus["title"].as_str().unwrap_or_default().to_owned();
    let author = modules["module_author"]["name"].as_str().unwrap_or_default().to_owned();
    let mut images = Vec::new();
    let mut seen = HashSet::new();
    for array in [opus["pics"].as_array(), dynamic["major"]["draw"]["items"].as_array()]
        .into_iter()
        .flatten()
    {
        for pic in array {
            let raw = pic["url"]
                .as_str()
                .or_else(|| pic["src"].as_str())
                .context("graphic dynamic has an invalid image")?;
            let url = image_url(raw)?;
            if seen.insert(url.clone()) {
                images.push(url);
            }
        }
    }
    ensure!(
        kind != "DYNAMIC_TYPE_DRAW" || !images.is_empty(),
        "image dynamic has no recognized images"
    );
    ensure!(
        !text.is_empty() || !title.is_empty() || !images.is_empty(),
        "empty graphic dynamic"
    );
    Ok(Some(GraphicPost {
        id: id.into(),
        author,
        published_at,
        title,
        text,
        images,
    }))
}

fn image_extension(content_type: &str) -> Result<&'static str> {
    match content_type.split(';').next().unwrap_or_default().trim() {
        "image/jpeg" => Ok("jpg"),
        "image/png" => Ok("png"),
        "image/webp" => Ok("webp"),
        "image/gif" => Ok("gif"),
        "image/avif" => Ok("avif"),
        "image/bmp" => Ok("bmp"),
        _ => bail!("unsupported image content type"),
    }
}

async fn download_image(client: &reqwest::Client, url: &Url, dir: &Path, index: usize) -> Result<SavedImage> {
    let resp = client.get(url.clone()).send().await?.error_for_status_ext()?;
    ensure!(resp.status().is_success(), "unexpected CDN response");
    ensure!(
        resp.content_length().is_none_or(|n| n <= MAX_IMAGE_BYTES),
        "image exceeds size limit"
    );
    let ext = image_extension(
        resp.headers()
            .get(header::CONTENT_TYPE)
            .context("missing image content type")?
            .to_str()?,
    )?;
    let filename = format!("image-{:03}.{ext}", index + 1);
    let mut file = fs::File::create(dir.join(&filename)).await?;
    let mut stream = resp.bytes_stream();
    let mut total = 0u64;
    while let Some(bytes) = stream.next().await {
        let bytes = bytes?;
        total += bytes.len() as u64;
        ensure!(total <= MAX_IMAGE_BYTES, "image exceeds size limit");
        file.write_all(&bytes).await?;
    }
    ensure!(total > 0, "empty image");
    file.flush().await?;
    Ok(SavedImage {
        filename,
        source: url.to_string(),
    })
}

async fn archive_post<F, Fut>(root: &Path, upper_id: i64, post: &GraphicPost, fetch: F) -> Result<bool>
where
    F: Fn(Url, PathBuf, usize) -> Fut,
    Fut: std::future::Future<Output = Result<SavedImage>>,
{
    let target = root.join(&post.id);
    // Never overwrite an existing archive. The directory is published only after all assets are saved.
    if fs::try_exists(&target).await? {
        ensure!(
            fs::try_exists(target.join("post.json")).await?,
            "existing incomplete dynamic archive"
        );
        return Ok(false);
    }
    let staging = root.join(format!(".{}-{}.tmp", post.id, Uuid::new_v4()));
    fs::create_dir(&staging).await?;
    let result: Result<()> = async {
        let mut images = Vec::new();
        for (index, url) in post.images.iter().enumerate() {
            images.push(fetch(url.clone(), staging.clone(), index).await?);
        }
        let source = format!("https://t.bilibili.com/{}", post.id);
        let saved = SavedPost {
            id: &post.id,
            author: &post.author,
            upper_id,
            published_at: post.published_at,
            source: source.clone(),
            title: &post.title,
            text: &post.text,
            images: &images,
        };
        let published =
            chrono::DateTime::from_timestamp_secs(post.published_at).context("invalid dynamic publication time")?;
        fs::write(
            staging.join("post.txt"),
            format!(
                "{}\n{}\n{}\n{}\n\n{}\n",
                post.author,
                published.to_rfc3339(),
                source,
                post.title,
                post.text
            ),
        )
        .await?;
        fs::write(staging.join("post.json"), serde_json::to_vec_pretty(&saved)?).await?;
        fs::rename(&staging, &target).await?;
        Ok(())
    }
    .await;
    if result.is_err() {
        // Remove only the uniquely named staging directory we just created.
        let _ = fs::remove_dir_all(&staging).await;
    }
    result?;
    Ok(true)
}

async fn read_checkpoint(path: &Path) -> Result<i64> {
    match fs::read_to_string(path).await {
        Ok(value) => value
            .trim()
            .parse::<i64>()
            .context("invalid graphic archive checkpoint"),
        Err(err) if err.kind() == ErrorKind::NotFound => Ok(0),
        Err(err) => Err(err.into()),
    }
}

async fn write_checkpoint(path: &Path, value: i64) -> Result<()> {
    let temp = path.with_extension(format!("{}.tmp", Uuid::new_v4()));
    fs::write(&temp, value.to_string()).await?;
    if let Err(err) = fs::rename(&temp, path).await {
        let _ = fs::remove_file(temp).await;
        return Err(err.into());
    }
    Ok(())
}

pub async fn archive(bili_client: &BiliClient, credential: &Credential, source: &submission::Model) -> Result<()> {
    ensure!(source.upper_id > 0, "invalid submission UID");
    let root = PathBuf::from(&source.path)
        .join("dynamics")
        .join(source.upper_id.to_string());
    fs::create_dir_all(&root).await?;
    let checkpoint = root.join("checkpoint");
    let previous = read_checkpoint(&checkpoint).await?;
    let mut newest = previous;
    // CDN requests never carry login credentials, never follow redirects, and only accept image data.
    let images = reqwest::Client::builder()
        .redirect(redirect::Policy::none())
        .connect_timeout(Duration::from_secs(10))
        .timeout(Duration::from_secs(90))
        .referer(false)
        .default_headers(header::HeaderMap::from_iter([(
            header::REFERER,
            header::HeaderValue::from_static("https://www.bilibili.com/"),
        )]))
        .build()?;
    let dynamic = Dynamic::new(bili_client, source.upper_id.to_string(), credential);
    let mut offset = None;
    let mut seen_offsets = HashSet::new();
    let mut added = 0usize;
    loop {
        let response = dynamic.get_graphic_page(offset.take()).await?;
        let data = &response["data"];
        let has_more = data["has_more"]
            .as_bool()
            .context("graphic dynamic feed has no has_more")?;
        let items = match data["items"].as_array() {
            Some(items) => items.as_slice(),
            None if !has_more && data["items"].is_null() => &[],
            None => bail!("graphic dynamic feed has no items"),
        };
        // A pinned old post may precede new ones; stop only after a whole page is older.
        let mut entirely_older = previous > 0 && !items.is_empty();
        for item in items {
            let ts = timestamp(item);
            entirely_older &= ts.is_some_and(|n| n < previous);
            if let Some(ts) = ts {
                newest = newest.max(ts);
                if ts < previous {
                    continue;
                }
            }
            if let Some(post) = parse_post(item)? {
                let client = &images;
                if archive_post(&root, source.upper_id, &post, |url, dir, index| async move {
                    download_image(client, &url, &dir, index).await
                })
                .await?
                {
                    added += 1;
                }
            }
        }
        if !has_more || entirely_older {
            break;
        }
        let next = data["offset"]
            .as_str()
            .filter(|s| !s.is_empty())
            .context("graphic dynamic feed has no offset")?;
        ensure!(
            seen_offsets.insert(next.to_owned()),
            "graphic dynamic feed repeated an offset"
        );
        offset = Some(next.to_owned());
    }
    // A failed fetch/image write exits before checkpoint advancement; completed folders are skipped on retry.
    if newest != previous {
        write_checkpoint(&checkpoint, newest).await?;
    }
    info!("Archived {} graphic dynamics for UP {}", added, source.upper_id);
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn item(kind: &str, major: Value) -> Value {
        json!({"id_str":"123456789012345", "type":kind, "modules":{
            "module_author":{"name":"Fixture", "pub_ts":"1700000000"},
            "module_dynamic":{"desc":{"text":"Synthetic text only"}, "major":major}
        }})
    }

    #[test]
    fn parses_text_and_both_picture_shapes() {
        let text = parse_post(&item("DYNAMIC_TYPE_WORD", Value::Null)).unwrap().unwrap();
        assert_eq!(text.text, "Synthetic text only");
        assert_eq!(text.published_at, 1700000000);
        assert!(text.images.is_empty());
        let draw = item(
            "DYNAMIC_TYPE_DRAW",
            json!({"draw":{"items":[{"src":"https://i0.hdslb.com/bfs/album/fake.png"}]}}),
        );
        assert_eq!(parse_post(&draw).unwrap().unwrap().images.len(), 1);
        let opus = item(
            "DYNAMIC_TYPE_DRAW",
            json!({"opus":{"summary":{"text":"New shape"},"pics":[{"url":"//i0.hdslb.com/bfs/album/fake.jpg"}]}}),
        );
        let parsed = parse_post(&opus).unwrap().unwrap();
        assert_eq!(parsed.text, "New shape");
        assert_eq!(parsed.images.len(), 1);
        assert!(parse_post(&item("DYNAMIC_TYPE_AV", Value::Null)).unwrap().is_none());
    }

    #[test]
    fn rejects_path_traversal_and_non_cdn_assets() {
        let mut bad = item("DYNAMIC_TYPE_WORD", Value::Null);
        bad["id_str"] = json!("../bad");
        assert!(parse_post(&bad).is_err());
        assert!(image_url("https://hdslb.com.evil.example/a.jpg").is_err());
        assert!(image_url("https://127.0.0.1/a.jpg").is_err());
        assert!(image_url("https://i0.hdslb.com:8443/a.jpg").is_err());
        assert!(image_extension("text/html").is_err());
    }

    #[tokio::test]
    async fn saves_once_and_keeps_checkpoint_separate() {
        let root = std::env::temp_dir().join(format!("bili-graphic-test-{}", Uuid::new_v4()));
        fs::create_dir(&root).await.unwrap();
        let post = parse_post(&item("DYNAMIC_TYPE_WORD", Value::Null)).unwrap().unwrap();
        let unexpected_image = |_: Url, _: PathBuf, _: usize| async { bail!("text-only dynamic has an image") };
        assert!(archive_post(&root, 123, &post, unexpected_image).await.unwrap());
        assert!(!archive_post(&root, 123, &post, unexpected_image).await.unwrap());
        let saved: Value =
            serde_json::from_slice(&fs::read(root.join(&post.id).join("post.json")).await.unwrap()).unwrap();
        assert_eq!(saved["text"], "Synthetic text only");
        assert_eq!(saved["source"], format!("https://t.bilibili.com/{}", post.id));
        let cp = root.join("checkpoint");
        assert_eq!(read_checkpoint(&cp).await.unwrap(), 0);
        write_checkpoint(&cp, post.published_at).await.unwrap();
        assert_eq!(read_checkpoint(&cp).await.unwrap(), post.published_at);
        fs::remove_dir_all(root).await.unwrap();
    }

    #[tokio::test]
    async fn image_archive_is_committed_only_after_all_images() {
        let root = std::env::temp_dir().join(format!("bili-graphic-test-{}", Uuid::new_v4()));
        fs::create_dir(&root).await.unwrap();
        let raw = item(
            "DYNAMIC_TYPE_DRAW",
            json!({"draw":{"items":[
                {"src":"https://i0.hdslb.com/bfs/album/fake1.png"},
                {"src":"https://i0.hdslb.com/bfs/album/fake2.png"}
            ]}}),
        );
        let post = parse_post(&raw).unwrap().unwrap();
        let fetch = |url: Url, dir: PathBuf, index: usize| async move {
            if index == 1 {
                bail!("synthetic transfer failure");
            }
            let filename = format!("image-{index}.png");
            fs::write(dir.join(&filename), b"synthetic-image").await?;
            Ok(SavedImage {
                filename,
                source: url.to_string(),
            })
        };
        assert!(archive_post(&root, 123, &post, fetch).await.is_err());
        assert!(!fs::try_exists(root.join(&post.id)).await.unwrap());
        assert!(fs::read_dir(&root).await.unwrap().next_entry().await.unwrap().is_none());
        let fetch = |url: Url, dir: PathBuf, index: usize| async move {
            let filename = format!("image-{index}.png");
            fs::write(dir.join(&filename), b"synthetic-image").await?;
            Ok(SavedImage {
                filename,
                source: url.to_string(),
            })
        };
        assert!(archive_post(&root, 123, &post, fetch).await.unwrap());
        assert!(!archive_post(&root, 123, &post, fetch).await.unwrap());
        assert_eq!(
            fs::read(root.join(&post.id).join("image-1.png")).await.unwrap(),
            b"synthetic-image"
        );
        let saved: Value =
            serde_json::from_slice(&fs::read(root.join(&post.id).join("post.json")).await.unwrap()).unwrap();
        assert_eq!(saved["images"].as_array().unwrap().len(), 2);
        fs::remove_dir_all(root).await.unwrap();
    }

    #[tokio::test]
    async fn migration_preserves_existing_submission_and_defaults_off() {
        use bili_sync_migration::{Migrator, MigratorTrait};
        use sea_orm::{ConnectionTrait, Database, EntityTrait};

        let db = Database::connect("sqlite::memory:").await.unwrap();
        let prior = (Migrator::migrations().len() - 1) as u32;
        Migrator::up(&db, Some(prior)).await.unwrap();
        db.execute_unprepared("INSERT INTO submission (upper_id, upper_name, path, enabled, use_dynamic_api) VALUES (123, 'Fixture', '/fixture', 1, 1)").await.unwrap();
        Migrator::up(&db, None).await.unwrap();
        let model = submission::Entity::find().one(&db).await.unwrap().unwrap();
        assert_eq!(model.upper_id, 123);
        assert!(model.enabled);
        assert!(model.use_dynamic_api);
        assert!(!model.archive_graphic_dynamics);
        assert_eq!(model.path, "/fixture");
    }
}
