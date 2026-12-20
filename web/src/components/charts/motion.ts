import { createEffect, createSignal, onCleanup } from 'solid-js';

export interface Position {
	x: number;
	y: number;
}

// 复用 LayerChart 的弹簧参数。指针连续移动时只改变目标，保留当前速度。
export function createSpring(target: () => Position | undefined) {
	const [position, setPosition] = createSignal<Position>();
	const reduced = matchMedia('(prefers-reduced-motion: reduce)');
	let current: Position | undefined;
	let goal: Position | undefined;
	let dx = 0;
	let dy = 0;
	let last = 0;
	let frame: number | undefined;

	function stop() {
		if (frame !== undefined) cancelAnimationFrame(frame);
		frame = undefined;
		dx = dy = 0;
	}

	function tick(now: number) {
		if (!goal || !current) return;
		const dt = Math.min(2, Math.max(0, ((now - last) * 60) / 1000));
		last = now;
		const x = goal.x - current.x;
		const y = goal.y - current.y;
		dx = 0.2 * dx + 0.15 * dt * x;
		dy = 0.2 * dy + 0.15 * dt * y;
		if (reduced.matches || Math.max(Math.abs(x), Math.abs(y), Math.abs(dx), Math.abs(dy)) < 0.01) {
			stop();
			current = goal;
		} else {
			current = { x: current.x + dx, y: current.y + dy };
			frame = requestAnimationFrame(tick);
		}
		setPosition(current);
	}

	createEffect(target, (next) => {
		goal = next;
		if (!next) {
			stop();
		} else if (!current || reduced.matches) {
			stop();
			current = next;
			setPosition(next);
		} else if (frame === undefined && (current.x !== next.x || current.y !== next.y)) {
			last = performance.now();
			frame = requestAnimationFrame(tick);
		}
	});
	onCleanup(stop);
	return position;
}
