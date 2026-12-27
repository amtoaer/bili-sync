import { test as base, expect, type Page } from '@playwright/test';
import { config, video, pages, source } from '../fixtures';
export { expect };
export function fixtures() {
	return {
		'/api/config': config(),
		'/api/dashboard': {
			enabled_favorites: 3,
			enabled_collections: 5,
			enabled_submissions: 1,
			enable_watch_later: false,
			videos_by_day: [2, 1, 4, 8, 4, 0, 3].map((cnt, i) => ({ cnt, day: `2026-11-0${i + 1}` }))
		},
		'/api/task/download': true,
		'/api/video-sources': { favorite: [source], collection: [], submission: [], watch_later: [] },
		'/api/videos': { videos: [video], total_count: 1 },
		'/api/videos/1': { video, pages },
		'/api/videos/1/reset-status': { video, pages: [pages[0]], resetted: true },
		'/api/videos/1/clear-and-reset-status': { video, warning: null },
		'/api/videos/1/update-status': { video, pages, success: true },
		'/api/videos/update-status': { success: true, updated_videos_count: 1, updated_pages_count: 2 },
		'/api/videos/reset-status': {
			resetted: true,
			resetted_videos_count: 1,
			resetted_pages_count: 2
		},
		'/api/video-sources/details': {
			favorites: [source],
			collections: [],
			submissions: [
				{ ...source, name: '示例投稿', useDynamicApi: false, archiveGraphicDynamics: false }
			],
			watch_later: [{ ...source, name: '稍后再看' }]
		},
		'/api/video-sources/favorites/default-path': '/test',
		'/api/video-sources/favorites': true,
		'/api/video-sources/favorites/1': { ruleDisplay: null },
		'/api/video-sources/favorites/1/full-sync': { removed_count: 1, warnings: ['保留本地文件'] },
		'/api/video-sources/favorites/1/evaluate': true,
		'/api/me/favorites': {
			favorites: [
				{
					type: 'favorite',
					fid: 1,
					mid: 1,
					title: '测试',
					media_count: 1,
					invalid: false,
					subscribed: false
				}
			]
		},
		'/api/me/collections': { collections: [], total: 0 },
		'/api/me/uppers': { uppers: [], total: 0 },
		'/api/login/qrcode/generate': { url: 'https://example.invalid/mock', qrcode_key: 'mock' },
		'/api/login/qrcode/poll': {
			status: 'success',
			credential: { ...config().credential, sessdata: 'new' }
		},
		'/api/config/notifiers/ping': null
	};
}
export async function mock(page: Page) {
	const data: Record<string, unknown> = fixtures();
	const events: string[] = [];
	const requests: { path: string; method: string; body: unknown; search: string }[] = [];
	await page.addInitScript(() => {
		if (!sessionStorage.getItem('test-started')) {
			localStorage.setItem('authToken', 'example');
			sessionStorage.setItem('test-started', 'yes');
		}
	});
	await page.route('**/api/**', async (r) => {
		const req = r.request();
		const url = new URL(req.url());
		const path = url.pathname;
		const body = req.postDataJSON();
		requests.push({ path, method: req.method(), body, search: url.search });
		if (req.headers().authorization !== dataToken())
			return r.fulfill({ status: 401, json: { status_code: 401, message: 'unauthorized' } });
		if (!(path in data)) return r.fulfill({ status: 404, json: { message: 'Unexpected request' } });
		if (path === '/api/config' && req.method() === 'PUT') {
			if (body.version !== (data[path] as ReturnType<typeof config>).version)
				return r.fulfill({
					status: 500,
					json: { message: '配置版本不匹配，请刷新页面修改后重新提交' }
				});
			data[path] = { ...body, version: body.version + 1 };
		}
		return r.fulfill({ json: { status_code: 200, data: data[path] } });
	});
	function dataToken() {
		return (data['/api/config'] as ReturnType<typeof config>).auth_token;
	}
	await page.routeWebSocket('**/api/ws', (ws) =>
		ws.onMessage((msg) => {
			events.push(String(msg));
			const t = JSON.parse(String(msg)).subscribe;
			if (t === 'tasks')
				ws.send(
					JSON.stringify({
						tasks: {
							is_running: false,
							last_run: '2026-12-19T22:30:00+08:00',
							last_finish: '2026-12-19T16:00:00Z',
							next_run: '2026-12-20T04:00:00Z'
						}
					})
				);
			if (t === 'logs')
				ws.send(
					JSON.stringify({
						logs: JSON.stringify({
							timestamp: '2026-12-19T14:30:00Z',
							level: 'INFO',
							message: '测试日志'
						})
					})
				);
			if (t === 'sysInfo')
				for (let i = 0; i < 15; i++)
					ws.send(
						JSON.stringify({
							sysInfo: {
								timestamp: 1738912340000 + i * 2000,
								total_memory: 4e9,
								used_memory: 2e9 + (i % 4) * 1e8,
								process_memory: 5e8,
								used_cpu: 16 + (i % 6) * 3,
								process_cpu: 4 + (i % 4),
								total_disk: 5e11,
								available_disk: 2e11
							}
						})
					);
		})
	);
	return { requests, events, data };
}
export const test = base.extend<{ server: Awaited<ReturnType<typeof mock>> }>({
	server: [
		async ({ page }, use) => {
			const errors: string[] = [];
			page.on('pageerror', (e) => errors.push(e.message));
			await use(await mock(page));
			expect(errors).toEqual([]);
		},
		{ auto: true }
	]
});
