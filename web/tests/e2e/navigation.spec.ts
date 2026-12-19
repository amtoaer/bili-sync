import { test, expect } from './mock';
import { source, video, config } from '../fixtures';

test('窄屏保留侧栏导航和全部操作', async ({ page }) => {
	await page.setViewportSize({ width: 390, height: 844 });
	await page.goto('/videos');
	await expect(page.getByText('视频测试')).toBeVisible();
	const main = page.locator('#main');
	expect(await main.evaluate((m) => m.scrollWidth - m.clientWidth)).toBe(0);
	await page.getByText('详情', { exact: true }).click();
	await expect(page.getByText('分页列表')).toBeVisible();
	expect(await main.evaluate((m) => m.scrollWidth - m.clientWidth)).toBe(0);
	await page.getByRole('button', { name: '切换侧栏' }).click();
	await page.getByRole('dialog').getByRole('link', { name: '设置' }).click();
	await expect(page.getByText('前端认证状态')).toBeVisible();
	await page.getByRole('tab', { name: '高级设置' }).click();
	await expect(page.getByLabel('视频并发数')).toBeVisible();
	expect(await main.evaluate((m) => m.scrollWidth - m.clientWidth)).toBe(0);
});
test('规则切换数字范围；编辑后保留原始配置', async ({ page, server }) => {
	await page.goto('/video-sources');
	await page.getByRole('button', { name: '编辑', exact: true }).click();
	await page.getByText('添加规则组', { exact: true }).click();
	await page.getByText('添加条件').click();
	await page.getByRole('combobox', { name: '字段' }).click();
	await page.getByRole('option', { name: '视频分页数量' }).click();
	await page.getByRole('combobox', { name: '操作符' }).click();
	await page.getByRole('option', { name: '范围' }).click();
	await page.getByPlaceholder('最小值').fill('0');
	await page.getByPlaceholder('最大值').fill('8');
	await page.getByRole('switch', { name: '覆盖全局流设置' }).click();
	await page.getByRole('button', { name: '保存', exact: true }).click();
	await expect
		.poll(() => server.requests.find((r) => r.method === 'PUT')?.body)
		.toMatchObject({
			rule: [[{ field: 'pageCount', rule: { operator: 'between', value: [0, 8] } }]],
			filterOption: config().filter_option
		});
});
test('切换来源清空搜索词，批量重置锁定来源', async ({ page, server }) => {
	await page.goto('/videos?query=foo');
	await page.getByText('视频测试').waitFor();
	await page.getByRole('button', { name: '视频源筛选' }).click();
	await page.getByRole('menuitem', { name: '收藏夹', exact: true }).click();
	await page.getByPlaceholder('查找收藏夹...').fill('1');
	await page.getByRole('menuitem', { name: source.name }).click();
	await expect(page).toHaveURL(/\/videos\?favorite=1$/);
	await expect(page.getByPlaceholder('搜索视频标题或 BV 号..')).toHaveValue('');
	await page.getByText('重置筛选', { exact: true }).click();
	await page.getByText('确认重置').click();
	await expect
		.poll(() => server.requests.find((r) => r.method === 'POST')?.body)
		.toEqual({ favorite: 1, force: false });
});
test('多页返回和历史前进后退；来源未加载时不允许写入', async ({ page, server }) => {
	server.data['/api/videos'] = { videos: [video], total_count: 120 };
	await page.goto('/videos?favorite=42');
	await expect(page.getByText('所选视频源不存在，请移除来源筛选。')).toBeVisible();
	await expect(page.getByText('重置全部')).toBeDisabled();
	await page.getByRole('button', { name: '下一页' }).click();
	await expect(page).toHaveURL(/page=1/);
	await page.goBack();
	await expect(page).toHaveURL(/videos\?favorite=42$/);
	await page.goForward();
	await expect(page).toHaveURL(/page=1/);
});
test('首次扫码自动保存，关闭弹窗禁止继续轮询', async ({ page, server }) => {
	const init = config();
	for (const key of Object.keys(init.credential) as (keyof typeof init.credential)[])
		init.credential[key] = '';
	server.data['/api/config'] = init;
	await page.goto('/settings');
	await page.getByRole('tab', { name: 'B站认证' }).click();
	const start = page.getByRole('button', { name: '扫码登录' });
	await start.click();
	await page.getByAltText('登录二维码').waitFor();
	await page.keyboard.press('Escape');
	await expect(page.getByRole('dialog')).toHaveCount(0);
	await start.click();
	await expect.poll(() => server.requests.filter((r) => r.method === 'PUT').length).toBe(1);
	expect(server.requests.filter((r) => r.path.endsWith('/poll'))).toHaveLength(1);
});
test('订阅分页与 UP 主搜索使用一基页码', async ({ page, server }) => {
	server.data['/api/me/uppers'] = {
		uppers: [
			{
				type: 'upper',
				mid: 45,
				uname: '测试UP',
				face: '',
				sign: '简介',
				invalid: false,
				subscribed: true
			}
		],
		total: 90
	};
	await page.goto('/me/collections');
	await page.getByRole('link', { name: '我关注的 UP 主' }).click();
	await page.getByText('测试UP').waitFor();
	await page.getByRole('button', { name: '下一页' }).click();
	await expect.poll(() => server.requests.at(-1)?.search).toContain('page_num=2');
	const search = page.getByPlaceholder('搜索 UP 主..');
	await search.fill('UP');
	await search.press('Enter');
	await expect.poll(() => server.requests.at(-1)?.search).toBe('?page_num=1&page_size=50&name=UP');
});
