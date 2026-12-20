import type { Locator } from '@playwright/test';
import { test, expect, fixtures } from './mock';

test.use({ viewport: { width: 1440, height: 1030 } });

async function markers(chart: Locator) {
	return chart.locator('circle').evaluateAll((nodes) =>
		nodes.map((node) => {
			const { x, y } = node.getBoundingClientRect();
			return { x, y };
		})
	);
}

for (const name of ['最近入库', 'CPU 使用情况', '内存使用情况']) {
	test(`${name}：提示框连续跟随指针，在边缘换边，数据与圆点吸附到真实采样`, async ({ page }) => {
		const bars = name === '最近入库';
		const start = new Date('2026-12-19T14:30:00Z');
		await page.clock.install({ time: start });
		await page.goto('/');
		const chart = page.getByRole('img', { name });
		await chart.waitFor();
		await page.clock.pauseAt(new Date(start.getTime() + 60000));
		const box = (await chart.boundingBox())!;
		const tip = chart.getByRole('tooltip');
		const left = box.x + (bars ? 60 : 2);
		await page.mouse.move(left, box.y + 10);
		await expect(tip).toContainText(bars ? '2026-11-01' : '03:12:20 PM');
		const before = (await tip.boundingBox())!;
		const first = await markers(chart);
		expect(first).toHaveLength(bars ? 0 : 2);

		// 同一个采样点内微移：提示框在两轴都跟随，圆点不动。
		await page.mouse.move(left + 12, box.y + 50);
		await page.clock.runFor(64);
		const moving = (await tip.boundingBox())!;
		await page.clock.runFor(900);
		const after = (await tip.boundingBox())!;
		for (const axis of ['x', 'y'] as const) {
			expect(moving[axis]).toBeGreaterThan(before[axis]);
			expect(moving[axis]).toBeLessThan(after[axis]);
		}
		expect(after.x).toBeCloseTo(left + 12 + 10, 0);
		expect(after.y).toBeCloseTo(box.y + 50 + 10, 0);
		expect(await markers(chart)).toEqual(first);

		const right = box.x + box.width - (bars ? 60 : 6);
		const bottom = box.y + box.height - 28;
		await page.mouse.move(right, bottom);
		await page.clock.runFor(64);
		const middle = await markers(chart);
		await page.clock.runFor(900);
		const last = await markers(chart);
		const flipped = (await tip.boundingBox())!;
		expect(flipped.x + flipped.width).toBeCloseTo(right - 10, 0);
		expect(flipped.y + flipped.height).toBeCloseTo(bottom - 10, 0);
		await expect(tip).toContainText(bars ? '2026-11-07' : '03:12:48 PM');
		expect(last).toHaveLength(first.length);
		for (const [i, end] of last.entries()) {
			expect(middle[i].x).toBeGreaterThan(first[i].x);
			expect(middle[i].x).toBeLessThan(end.x);
			if (first[i].y === end.y) expect(middle[i].y).toBe(end.y);
			else {
				expect(middle[i].y).toBeGreaterThan(Math.min(first[i].y, end.y));
				expect(middle[i].y).toBeLessThan(Math.max(first[i].y, end.y));
			}
		}
		await page.mouse.move(right, box.y + box.height - 5);
		await expect(tip).toBeHidden();
		await expect(chart.locator('circle')).toHaveCount(0);
	});
}

for (const [counts, split] of [
	[[0, 0, 0, 0, 0, 0, 0], false],
	[[3, 1, 2, 2, 4, 16, 0], false],
	[[3, 1, 2, 2, 4, 85, 0], true],
	[[3, 1, 2, 2, 4, 85, 120], true],
	[[3, 1, 2, 2, 4, 85, 8500], true],
	[[85, 1, 2, 2, 4, 85, 120], true]
] as const) {
	test(`最近入库：${split ? '断柱' : '线性'}显示（${counts.join(', ')}）`, async ({
		page,
		server
	}) => {
		const dashboard = fixtures()['/api/dashboard'];
		dashboard.videos_by_day.forEach((day, i) => (day.cnt = counts[i]));
		server.data['/api/dashboard'] = dashboard;
		await page.goto('/');
		const chart = page.getByRole('img', { name: '最近入库' });
		const bars = chart.locator(split ? 'path' : 'rect');
		await expect(bars).toHaveCount(7);
		await expect(chart.locator('text')).toHaveCount(0);
		if (!split) return;
		const heights = await bars.evaluateAll((nodes) =>
			nodes.map((n) => n.getBoundingClientRect().height)
		);
		const max = Math.max(...heights);
		expect(heights[4]).toBeCloseTo(max * 0.25);
		expect(heights[1] * 4).toBeCloseTo(heights[4]);
		if (counts[6] > counts[5]) expect(heights[6]).toBeGreaterThan(heights[5]);

		// 在断层中心上下取样，确保峰值柱有真正的缺口，且缺口对齐。
		for (const i of counts.keys()) {
			if (counts[i] <= 4) continue;
			const bar = bars.nth(i);
			const fill = await bar.evaluate((path: SVGPathElement, height) => {
				const box = path.getBBox();
				const y = box.y + box.height - height * 0.35;
				return [-8, 0, 8].map((dy) => path.isPointInFill(new DOMPoint(box.width / 2, y + dy)));
			}, max);
			expect(fill).toEqual([true, false, true]);
			await bar.hover();
			const tip = chart.getByRole('tooltip');
			await expect(tip).toContainText(dashboard.videos_by_day[i].day);
			await expect(tip.getByText(counts[i].toLocaleString('zh-CN'), { exact: true })).toBeVisible();
		}
	});
}

test('零高度柱仍可命中，左右留白不选中任何日期', async ({ page }) => {
	await page.goto('/');
	const chart = page.getByRole('img', { name: '最近入库' });
	const zero = chart.locator('rect').nth(5);
	await expect(zero).toHaveAttribute('height', '0');
	// 零高度的柱可能没有布局框，等图表测量完成后用 SVG 坐标计算柱心。
	await expect.poll(async () => Number(await zero.getAttribute('width'))).toBeGreaterThan(1);
	const center = await zero.evaluate(
		(rect: SVGRectElement) => rect.x.baseVal.value + rect.width.baseVal.value / 2
	);
	const box = (await chart.boundingBox())!;
	const tip = chart.getByRole('tooltip');
	await page.mouse.move(box.x + center, box.y + 20);
	await expect(tip).toContainText('2026-11-06');
	await expect(tip.getByText('0', { exact: true })).toBeVisible();
	for (const x of [box.x + 2, box.x + box.width - 6]) {
		await page.mouse.move(x, box.y + 20);
		await expect(tip).toBeHidden();
	}
});

test('点击不会选回第一个点，方向键和 Escape 仍能控制提示框', async ({ page }) => {
	await page.emulateMedia({ reducedMotion: 'reduce' });
	await page.goto('/');
	const chart = page.getByRole('img', { name: 'CPU 使用情况' });
	const tip = chart.getByRole('tooltip');
	await chart.click();
	await expect(tip).toContainText('03:12:34 PM');
	await page.keyboard.press('ArrowRight');
	await expect(tip).toContainText('03:12:36 PM');
	await page.keyboard.press('Escape');
	await expect(tip).toBeHidden();
});

test('实时采样间隔决定横坐标，窗口滚动不改变仍在图内的选中时间', async ({ page }) => {
	await page.emulateMedia({ reducedMotion: 'reduce' });
	let push: (seconds: number) => void;
	await page.routeWebSocket('**/api/ws', (socket) => {
		push = (seconds) =>
			socket.send(
				JSON.stringify({
					sysInfo: {
						timestamp: 1738912340000 + seconds * 1000,
						used_cpu: seconds + 10,
						process_cpu: 1,
						total_memory: 1000,
						used_memory: 200,
						process_memory: 20,
						total_disk: 200,
						available_disk: 100
					}
				})
			);
		socket.onMessage((message) => {
			if (JSON.parse(String(message)).subscribe === 'sysInfo') [0, 2, 8].forEach(push);
		});
	});
	await page.goto('/');
	const chart = page.getByRole('img', { name: 'CPU 使用情况' });
	await expect(page.getByText('18.0%', { exact: true })).toBeVisible();
	const box = (await chart.boundingBox())!;
	await page.mouse.move(box.x + (box.width - 4) * 0.25, box.y + 30);
	const tip = chart.getByRole('tooltip');
	await expect(tip).toContainText('03:12:22 PM');
	const dot = chart.locator('circle').first();
	const center = async () => (await dot.boundingBox())!.x + 4 - box.x;
	await expect.poll(center).toBeCloseTo((box.width - 4) * 0.25, 0);
	push!(10);
	await expect.poll(center).toBeCloseTo((box.width - 4) * 0.2, 0);
	await expect(tip).toContainText('03:12:22 PM');
	for (let seconds = 12; seconds <= 40; seconds += 2) push!(seconds);
	await expect(page.getByText('50.0%', { exact: true })).toBeVisible();
	await expect(tip).not.toContainText('03:12:22 PM');
	expect(await center()).toBeGreaterThanOrEqual(0);
});

test.describe('触屏图表', () => {
	test.use({ hasTouch: true, viewport: { width: 390, height: 844 } });
	test('拖动可跨过零值柱，松手、取消和轻触后不残留', async ({ page }) => {
		await page.emulateMedia({ reducedMotion: 'reduce' });
		await page.goto('/');
		const chart = page.getByRole('img', { name: '最近入库' });
		await chart.scrollIntoViewIfNeeded();
		const box = (await chart.boundingBox())!;
		const tip = chart.getByRole('tooltip');
		const pointer = { pointerType: 'touch', clientX: box.x + 30, clientY: box.y + 42 };
		for (const release of ['pointerup', 'pointercancel']) {
			await chart.dispatchEvent('pointerdown', pointer);
			await expect(tip).toContainText('2026-11-01');
			await chart.dispatchEvent('pointermove', { ...pointer, clientX: box.x + 205 });
			await expect(tip).toContainText('2026-11-06');
			await chart.dispatchEvent(release, pointer);
			await expect(tip).toBeHidden();
		}
		await page.touchscreen.tap(pointer.clientX, pointer.clientY);
		await expect(tip).toBeHidden();
	});
});
