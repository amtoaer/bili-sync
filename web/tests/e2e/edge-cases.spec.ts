import { test, expect } from './mock';
import { config, source, video } from '../fixtures';

test('详情返回恢复滚动位置，登出后不再订阅', async ({ page, server }) => {
	server.data['/api/videos'] = {
		videos: Array.from({ length: 20 }, (_, i) => ({ ...video, id: i + 1, name: `视频 ${i + 1}` })),
		total_count: 20
	};
	server.data['/api/videos/14'] = server.data['/api/videos/1'];
	await page.goto('/videos?query=1');
	await page.getByText('视频 20', { exact: true }).waitFor();
	const main = page.locator('#main');
	const target = page.getByRole('button', { name: '详情', exact: true }).nth(13);
	await target.evaluate((el) => el.scrollIntoView({ block: 'center' }));
	const offset = await main.evaluate((el) => el.scrollTop);
	expect(offset).toBeGreaterThan(0);
	await target.click();
	await page.getByText('分页列表').waitFor();
	await page.goBack();
	await expect.poll(() => main.evaluate((el) => el.scrollTop)).toBe(offset);
	await page.getByRole('link', { name: '设置' }).click();
	await page.getByText('退出认证').click();
	await page.getByRole('link', { name: '日志' }).click();
	await page.getByText('前往设置认证').waitFor();
	expect(server.events).toHaveLength(0);
});
test('旧筛选请求晚到也不能覆盖新列表', async ({ page }) => {
	let release!: () => void;
	const gate = new Promise<void>((resolve) => {
		release = resolve;
	});
	await page.route('**/api/videos?**', async (r) => {
		const query = new URL(r.request().url()).searchParams.get('query');
		if (query === 'old') await gate;
		await r.fulfill({
			json: {
				status_code: 200,
				data: { total_count: 1, videos: [{ ...video, name: `名称:${query}` }] }
			}
		});
	});
	await page.goto('/videos?query=old');
	const search = page.getByPlaceholder('搜索视频标题或 BV 号..');
	await expect(search).toHaveValue('old');
	await search.fill('new');
	await search.press('Enter');
	await page.getByText('名称:new').waitFor();
	release();
	await page.getByText('编辑筛选').click();
	await expect(page.getByRole('dialog')).toContainText('搜索词："new"');
	await expect(page.getByText('名称:old')).not.toBeVisible();
});
test('快速订阅：服务端的默认路径晚到时不覆盖用户输入', async ({ page }) => {
	let release!: () => void;
	const gate = new Promise<void>((resolve) => {
		release = resolve;
	});
	await page.route('**/default-path?*', async (r) => {
		await gate;
		await r.fulfill({ json: { status_code: 200, data: '/late' } });
	});
	await page.goto('/me/favorites');
	await page.getByRole('button', { name: '订阅', exact: true }).click();
	const path = page.getByLabel(/本地保存路径/);
	await path.fill('/chosen');
	const received = page.waitForResponse((res) => res.url().includes('default-path'));
	release();
	await received;
	await expect(path).toHaveValue('/chosen');
	await page.keyboard.press('Escape');
	await expect(page.getByRole('button', { name: '订阅', exact: true })).toBeFocused();
});
test('手动新增列表，投稿覆盖选项与危险操作确认', async ({ page, server }) => {
	server.data['/api/video-sources/collections'] = true;
	server.data['/api/video-sources/submissions/1'] = { ruleDisplay: null };
	await page.goto('/video-sources');
	await page.getByRole('tab', { name: '合集 / 列表' }).click();
	await page.getByText('手动添加').first().click();
	await page.getByLabel('合集类型').selectOption('1');
	await page.getByLabel('列表ID (series_id)').fill('9');
	await page.getByLabel('用户ID (mid)').fill('88');
	await page.getByLabel('下载路径').fill('/media');
	await page.getByRole('button', { name: '添加', exact: true }).click();
	await expect
		.poll(() => server.requests.find((r) => r.method === 'POST')?.body)
		.toEqual({ sid: 9, mid: 88, path: '/media', collection_type: 1 });
	await page.getByRole('tab', { name: '用户投稿' }).click();
	await page.getByRole('button', { name: '编辑', exact: true }).click();
	await page.getByRole('switch', { name: '使用动态 API 获取视频' }).click();
	await page.getByRole('switch', { name: '归档图文动态' }).click();
	await page.getByRole('button', { name: '保存', exact: true }).click();
	await expect
		.poll(() => server.requests.find((r) => r.method === 'PUT')?.body)
		.toMatchObject({
			path: source.path,
			enabled: true,
			useDynamicApi: true,
			archiveGraphicDynamics: true,
			filterOption: null
		});
	await page.getByRole('tab', { name: '收藏夹', exact: true }).click();
	await page.getByRole('button', { name: '重新评估规则' }).click();
	await page.getByText('确认重新评估').click();
	await page.getByRole('button', { name: '删除', exact: true }).click();
	await page.getByText('取消').click();
	expect(server.requests.some((r) => r.method === 'DELETE')).toBe(false);
	await page.getByRole('button', { name: '删除', exact: true }).click();
	await page.getByRole('alertdialog').getByText('删除', { exact: true }).click();
	await expect
		.poll(() => server.requests.find((r) => r.method === 'DELETE')?.path)
		.toBe('/api/video-sources/favorites/1');
});
test('禁用限流、过期扫码和非空凭证校验', async ({ page, server }) => {
	const init = config();
	init.credential.sessdata = '';
	init.concurrent_limit.rate_limit = null;
	server.data['/api/config'] = init;
	server.data['/api/login/qrcode/poll'] = { status: 'expired', message: 'expired' };
	await page.goto('/settings');
	await page.getByText('保存配置').click();
	await expect(page.getByLabel('SESSDATA')).toBeFocused();
	await page.getByText('扫码登录', { exact: true }).click();
	await expect(page.getByText('二维码已过期')).toBeVisible();
	await page.getByText('重新获取二维码').click();
	await page.getByAltText('登录二维码').waitFor();
	await page.keyboard.press('Escape');
	await page.getByRole('tab', { name: '高级设置' }).click();
	await expect(page.getByRole('switch', { name: '启用请求频率限制' })).not.toBeChecked();
	expect(server.requests.some((r) => r.method === 'PUT')).toBe(false);
});
