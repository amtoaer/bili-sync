import { test, expect } from './mock';
import { config, source } from '../fixtures';

test('任务、日志、监控图表和视频源统一使用本地十二小时制', async ({ page, server }) => {
	await page.goto('/');
	await expect(page.getByText('12/19, 10:30:00 PM', { exact: true })).toBeVisible();
	await expect(page.getByText('12/20, 12:00:00 AM', { exact: true })).toBeVisible();
	await expect(page.getByText('12/20, 12:00:00 PM', { exact: true })).toBeVisible();
	await page.getByRole('img', { name: 'CPU 使用情况' }).focus();
	await expect(page.getByRole('tooltip')).toContainText('03:12:20 PM');
	await page.goto('/logs');
	await expect(page.getByText('12/19, 10:30:00 PM', { exact: true })).toBeVisible();
	server.data['/api/video-sources/details'] = {
		favorites: [{ ...source, latestRowAt: '2026-12-19T22:30:00' }],
		collections: [],
		submissions: [],
		watch_later: []
	};
	await page.goto('/video-sources');
	await expect(page.getByText('2026/12/19, 10:30:00 PM', { exact: true })).toBeVisible();
});

test('仪表盘、实时订阅、任务触发和主题', async ({ page, server }) => {
	await page.goto('/');
	await expect(page.getByText('22 个')).toBeVisible();
	await expect(page.locator('rect[rx="8"]')).toHaveCount(7);
	await page.getByRole('img', { name: 'CPU 使用情况' }).hover();
	await expect(page.getByRole('tooltip').getByText('程序占用')).toBeVisible();
	await page.getByRole('button', { name: '立即执行下载任务' }).click();
	await expect.poll(() => server.requests.some((r) => r.path === '/api/task/download')).toBe(true);
	await page.getByRole('button', { name: '亮色' }).click();
	await expect(page.locator('html')).toHaveClass(/dark/);
	await page.getByRole('link', { name: '日志' }).click();
	await expect(page.getByText('测试日志')).toBeVisible();
	expect(server.events).toContain('{"subscribe":"logs"}');
	await page.reload();
	await expect(page.locator('html')).toHaveClass(/dark/);
});
test('无 Token 保留原地址，错误 Token 不持久化，成功后返回', async ({ page, server }) => {
	await page.goto('/settings');
	await page.getByRole('button', { name: '退出认证' }).click();
	await page.getByRole('link', { name: '视频', exact: true }).click();
	await expect(page).toHaveURL(/\/videos$/);
	await page.getByText('前往设置认证').click();
	const input = page.getByPlaceholder('输入认证Token');
	await input.fill('bad');
	await input.press('Enter');
	await expect(page.getByRole('alert')).toContainText('认证失败');
	expect(await page.evaluate(() => localStorage.getItem('authToken'))).toBeNull();
	await input.fill('example');
	await input.press('Enter');
	await expect(page.getByText('视频测试')).toBeVisible();
	expect(server.requests.filter((r) => r.path === '/api/videos')).toHaveLength(1);
});
test('跨标签定位、校验、修正、提交与重新认证', async ({ page, server }) => {
	await page.goto('/settings');
	const interval = page.getByLabel('任务触发条件');
	const save = page.getByRole('button', { name: '保存配置' });
	await interval.fill('60');
	await interval.blur();
	await expect(page.getByText('下载任务执行间隔时间必须大于 60 秒')).toBeVisible();
	await page.getByRole('tab', { name: '高级设置' }).click();
	await page.getByLabel('下载分块大小（MiB）').fill('257');
	await save.click();
	await expect(interval).toBeFocused();
	expect(server.requests.filter((r) => r.method === 'PUT')).toHaveLength(0);
	await interval.fill('61');
	await save.click();
	await expect(page.getByLabel('下载分块大小（MiB）')).toBeFocused();
	await page.getByLabel('下载分块大小（MiB）').fill('48');
	await page.getByRole('switch', { name: '启用请求频率限制' }).click();
	await save.click();
	await expect(page.getByText('配置已保存', { exact: true })).toBeVisible();
	expect(server.data['/api/config']).toMatchObject({
		interval: 61,
		version: 1,
		download_chunk_size: 48,
		concurrent_limit: { rate_limit: null }
	});
	await page.getByRole('tab', { name: '基本设置' }).click();
	await page.getByLabel('后端 API 认证Token').fill('changed');
	await save.click();
	await expect(page.getByPlaceholder('输入认证Token')).toBeVisible();
	expect(await page.evaluate(() => localStorage.getItem('authToken'))).toBeNull();
});
test('扫码自动填充保留其他修改；离开时提醒', async ({ page, server }) => {
	await page.goto('/settings');
	await page.getByLabel('视频名称模板').fill('未保存');
	await page.getByRole('tab', { name: 'B站认证' }).click();
	await page.getByRole('button', { name: '扫码登录' }).click();
	await expect(page.getByAltText('登录二维码')).toBeVisible();
	await expect(page.getByLabel('SESSDATA')).toHaveValue('new');
	expect(server.requests.some((r) => r.method === 'PUT')).toBe(false);
	await page.getByRole('link', { name: '仪表盘' }).click();
	await page.getByRole('button', { name: '取消' }).click();
	await expect(page).toHaveURL(/settings/);
	await page.getByRole('button', { name: '保存配置' }).click();
	await expect
		.poll(() => server.data['/api/config'])
		.toMatchObject({ video_name: '未保存', credential: { sessdata: 'new' } });
});
test('配置冲突不覆盖后台刷新的凭证', async ({ page, server }) => {
	await page.goto('/settings');
	await page.getByLabel('视频名称模板').fill('draft');
	const latest = config();
	latest.version++;
	latest.credential.sessdata = 'new';
	server.data['/api/config'] = latest;
	await page.getByText('保存配置').click();
	await page.getByRole('button', { name: '保留无冲突修改' }).click();
	await expect(page.getByLabel('视频名称模板')).toHaveValue('draft');
	await page.getByText('保存配置').click();
	await expect
		.poll(() => server.data['/api/config'])
		.toMatchObject({ version: 2, video_name: 'draft', credential: { sessdata: 'new' } });
});
test('通知器独立草稿、里程碑和编码顺序', async ({ page, server }) => {
	await page.goto('/settings');
	await page.getByRole('tab', { name: '通知设置' }).click();
	await page.getByText('添加第一个通知器').click();
	await page.getByLabel('通知器类型').selectOption('webhook');
	await page.getByLabel('Webhook URL').fill('https://example.invalid/');
	await page.getByText('+ 添加请求头').click();
	await page.getByPlaceholder('Header 名称', { exact: false }).fill('X-Fixture');
	await page.getByPlaceholder('Header 值').fill('yes');
	await page.getByRole('button', { name: '确认', exact: true }).click();
	await page.getByRole('button', { name: '测试', exact: true }).click();
	await expect.poll(() => server.requests.some((r) => r.path.endsWith('/ping'))).toBe(true);
	await page.getByRole('tab', { name: '视频处理' }).click();
	await page.getByRole('button', { name: '上移 HEV' }).click();
	await page.getByRole('switch', { name: '弹幕自动更新' }).click();
	await page.getByText('添加里程碑').click();
	await page.getByText('添加里程碑').click();
	await page.getByLabel('类型', { exact: true }).last().selectOption('periodic');
	await page.getByLabel('刷新间隔（小时）').fill('48');
	await page.getByText('保存配置').click();
	await expect
		.poll(() => server.data['/api/config'])
		.toMatchObject({
			notifiers: [{ type: 'webhook', headers: { 'X-Fixture': 'yes' } }],
			danmaku_update_policy: {
				milestones: [{ at_days: 3 }, { interval_hours: 48, until_days: 33 }]
			},
			filter_option: { codecs: ['HEV', 'AVC', 'AV1'] }
		});
});
