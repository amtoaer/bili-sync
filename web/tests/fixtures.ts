import type { Config, VideoInfo, VideoSourceDetail, VideoResponse } from '../src/api/types';

export function config(): Config {
	return {
		auth_token: 'example',
		bind_address: '127.0.0.1:12345',
		credential: {
			sessdata: 'sample',
			bili_jct: 'sample',
			buvid3: 'sample',
			dedeuserid: 'sample',
			ac_time_value: 'sample'
		},
		filter_option: {
			video_max_quality: 'Quality8k',
			video_min_quality: 'Quality360p',
			audio_max_quality: 'QualityHiRES',
			audio_min_quality: 'Quality64k',
			codecs: ['AVC', 'HEV', 'AV1'],
			no_dolby_video: false,
			no_dolby_audio: false,
			no_hdr: false,
			no_hires: false
		},
		danmaku_option: {
			duration: 15,
			font: '黑体',
			font_size: 25,
			width_ratio: 1.2,
			horizontal_gap: 20,
			lane_size: 32,
			float_percentage: 0.5,
			bottom_percentage: 0.3,
			opacity: 76,
			bold: true,
			outline: 0.8,
			time_offset: 0
		},
		danmaku_update_policy: { enabled: false, milestones: [] },
		skip_option: {
			no_poster: false,
			no_video_nfo: false,
			no_upper: false,
			no_danmaku: false,
			no_subtitle: false
		},
		video_name: '{{title}}',
		page_name: '{{bvid}}',
		notifiers: null,
		ignore_common_errors: false,
		favorite_default_path: '/a',
		collection_default_path: '/b',
		submission_default_path: '/c',
		interval: 1200,
		upper_path: '/upper',
		nfo_time_type: 'favtime',
		concurrent_limit: { video: 3, page: 2, rate_limit: { limit: 4, duration: 250 } },
		download_chunk_size: 32,
		time_format: '%Y-%m-%d',
		cdn_sorting: false,
		try_upower_anyway: false,
		version: 0
	};
}
export const video: VideoInfo = {
	id: 1,
	bvid: 'BVexample',
	name: '视频测试',
	upper_name: '示例',
	valid: true,
	should_download: true,
	download_status: [0, 1, 7, 7, 0],
	favorite_id: 1,
	collection_id: null,
	submission_id: null,
	watch_later_id: null
};
export const pages: VideoResponse['pages'] = [
	{ id: 1, pid: 1, video_id: 1, name: '分P1', download_status: [0, 1, 7, 7, 0] },
	{ id: 2, pid: 2, video_id: 1, name: '分P2', download_status: [7, 7, 7, 7, 7] }
];
export const source: VideoSourceDetail = {
	id: 1,
	name: '收藏夹1',
	enabled: true,
	rule: null,
	ruleDisplay: null,
	filterOption: null,
	useDynamicApi: null,
	archiveGraphicDynamics: null,
	latestRowAt: null,
	path: '/example'
};
