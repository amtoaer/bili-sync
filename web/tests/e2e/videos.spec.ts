import { test, expect } from './mock';
import { video } from '../fixtures';

test('视频筛选贯穿 URL、详情和批量编辑，不传页码', async ({ page, server }) => {
	await page.goto('/videos?favorite=1&created_from=2026-01-01T13%3A12');
	const search = page.getByPlaceholder('搜索视频标题或 BV 号..');
	await search.fill('测试');
	await search.press('Enter');
	await expect(page).toHaveURL(/query=/);
	await page.getByRole('button', { name: '视频状态' }).click();
	await page.getByText('仅失败').click();
	await expect(page).toHaveURL(/status_filter=failed/);
	await page.getByText('详情', { exact: true }).click();
	await page.waitForURL('**/video/1');
	await page.reload();
	await page.locator('header').getByText('视频').click();
	await expect(page).toHaveURL(/status_filter=failed/);
	await page.getByRole('button', { name: '编辑筛选' }).click();
	const dialog = page.getByRole('dialog');
	await expect(dialog.getByText('状态：仅失败')).toBeVisible();
	await dialog.getByRole('button', { name: '未开始' }).last().click();
	await dialog.getByText('提交更改').click();
	await expect(dialog).not.toBeVisible();
	expect(server.requests.find((r) => r.path === '/api/videos/update-status')?.body).toEqual({
		favorite: 1,
		query: '测试',
		status_filter: 'failed',
		created_from: '2026-01-01T13:12:00',
		page_updates: [{ status_index: 4, status_value: 0 }]
	});
});
test('非法条件阻止全量操作；时间范围可清空', async ({ page }) => {
	await page.goto('/videos?status_filter=unknown');
	await expect(page.getByText('清除筛选')).toBeVisible();
	await expect(page.getByText('重置全部')).not.toBeVisible();
	await page.getByText('清除筛选').click();
	await page.getByRole('button', { name: '创建时间' }).click();
	await page.getByLabel('开始时间').fill('2026-01-03T00:00');
	await page.getByLabel('结束时间').fill('2026-01-01T00:00');
	await expect(page.getByRole('button', { name: '应用', exact: true })).toBeDisabled();
	await page.getByText('清空选择').click();
	await page.getByRole('button', { name: '应用', exact: true }).click();
	await expect(page.getByText('重置全部')).toBeVisible();
});
test('详情普通重置保留未变化分页；仅提交修改项', async ({ page, server }) => {
	await page.goto('/video/1');
	await page.getByRole('button', { name: '重置', exact: true }).click();
	await page.getByRole('checkbox').check();
	await page.getByText('确认强制重置').click();
	await expect(page.getByRole('alertdialog')).not.toBeVisible();
	await expect(page.getByText('P2: 分P2')).toBeVisible();
	expect(server.requests.find((r) => r.path.endsWith('/reset-status'))?.body).toEqual({
		force: true
	});
	await page.getByRole('button', { name: '编辑状态' }).click();
	const dialog = page.getByRole('dialog');
	await dialog.getByRole('button', { name: '未开始' }).last().click();
	await dialog.getByText('提交更改').click();
	await expect(dialog).not.toBeVisible();
	expect(server.requests.find((r) => r.path.endsWith('/update-status'))?.body).toEqual({
		video_updates: [],
		page_updates: [{ page_id: 2, updates: [{ status_index: 4, status_value: 0 }] }]
	});
	await page.getByRole('button', { name: '清空重置' }).click();
	await expect(page.getByText('删除视频对应的文件夹')).toBeVisible();
	await page.getByText('确认清空重置').click();
	await expect(page.getByText('暂无分 P 数据')).toBeVisible();
});
test('单卡片操作只影响目标视频', async ({ page, server }) => {
	server.data['/api/videos'] = {
		videos: [video, { ...video, id: 2, name: '另一个视频' }],
		total_count: 2
	};
	await page.goto('/videos');
	await page.getByRole('button', { name: '视频测试 更多操作' }).click();
	await page.getByRole('menuitem', { name: '重置', exact: true }).click();
	await expect(page.getByRole('checkbox')).not.toBeChecked();
	await page.getByText('确认重置').click();
	await expect
		.poll(() => server.requests.filter((r) => r.method === 'POST').map((r) => r.path))
		.toEqual(['/api/videos/1/reset-status']);
});
test('视频源组、条件与取反；全量更新默认不删除本地', async ({ page, server }) => {
	await page.goto('/video-sources');
	await page.getByRole('button', { name: '编辑', exact: true }).click();
	await page.getByRole('button', { name: '添加第一个规则组' }).click();
	await page.getByText('添加条件').click();
	await page.getByRole('checkbox', { name: '取反（NOT）' }).check();
	await page.getByPlaceholder('输入文本').fill('测试');
	await page.getByRole('button', { name: '保存', exact: true }).click();
	await expect
		.poll(() => server.requests.find((r) => r.method === 'PUT')?.body)
		.toMatchObject({
			rule: [
				[{ field: 'not', rule: { field: 'title', rule: { operator: 'contains', value: '测试' } } }]
			],
			filterOption: null,
			enabled: true
		});
	await page.getByRole('button', { name: '全量更新视频' }).click();
	await expect(page.getByRole('checkbox')).not.toBeChecked();
	await page.getByText('确认全量更新').click();
	await expect(page.getByText('部分本地文件夹删除失败')).toBeVisible();
	expect(server.requests.find((r) => r.path.endsWith('full-sync'))?.body).toEqual({
		delete_local: false
	});
	await page.getByRole('tab', { name: '稍后再看' }).click();
	await expect(page.getByRole('button', { name: '删除' })).not.toBeVisible();
});
const source = { title: '同名', mid: 99, media_count: 1, invalid: false, subscribed: false };
const favorite = { ...source, type: 'favorite', fid: 12 };
const collection = { ...source, type: 'collection', sid: 34 };
const upper = {
	type: 'upper',
	uname: '同名',
	mid: 5000000001,
	sign: '',
	face: '',
	invalid: false,
	subscribed: false
};
for (const [list, item, group, id] of [
	['favorites', favorite, 'favorites', 12],
	['collections', favorite, 'favorites', 12],
	['collections', collection, 'collections', 34],
	['uppers', upper, 'submissions', 5000000001]
] as const) {
	test(`快捷订阅预填传入名称和来源 ID（${list}/${item.type}）`, async ({ page, server }) => {
		server.data[`/api/me/${list}`] =
			list === 'favorites' ? { favorites: [item] } : { [list]: [item], total: 1 };
		const path = `/api/video-sources/${group}/default-path`;
		server.data[path] = '/test';
		await page.goto(`/me/${list}`);
		await page.getByRole('button', { name: '订阅', exact: true }).click();
		await expect(page.getByLabel(/本地保存路径/)).toHaveValue('/test');
		const query = new URLSearchParams(server.requests.find((r) => r.path === path)?.search);
		expect(Object.fromEntries(query)).toEqual({ name: '同名', id: String(id) });
	});
}
test('快捷订阅采用返回的默认路径并允许编辑', async ({ page, server }) => {
	await page.goto('/me/favorites');
	await page.getByRole('button', { name: '订阅', exact: true }).click();
	const path = page.getByPlaceholder('请输入保存路径', { exact: false });
	await expect(path).toHaveValue('/test');
	await path.fill('/new');
	await page.getByText('确认订阅').click();
	await expect
		.poll(() => server.requests.find((r) => r.method === 'POST')?.body)
		.toEqual({ fid: 1, path: '/new' });
});
