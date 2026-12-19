import { createMemo, createSignal, For, onSettled, Show } from 'solid-js';
import { scaleBand, scaleLinear } from 'd3-scale';
import { area, curveNatural, line } from 'd3-shape';
import type { DayCountPair, SysInfo } from '~/api/types';
import { formatTime } from '~/lib/utils';
import { ChartTooltip } from './ChartTooltip';
import { createSpring, type Position } from './motion';

export function formatBytes(bytes: number) {
	if (!bytes) return '0 B';
	const units = ['B', 'KB', 'MB', 'GB', 'TB', 'PB'];
	const index = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
	return `${Number((bytes / 1024 ** index).toFixed(2))} ${units[index]}`;
}
export function formatCpu(value: number) {
	return value.toFixed(1) + '%';
}
const primary = 'var(--primary)';
const usageSeries = [
	{ label: '整体占用', color: primary },
	{ label: '程序占用', color: 'oklch(from var(--primary) calc(l * 0.6) c h)' }
];
const recentSeries = [{ label: '新增视频', color: primary }];
interface Point {
	key: number;
	label: string;
	values: number[];
}
type ChartProps = { title: string; points: Point[]; bars?: boolean; format: (n: number) => string };

function Chart(props: ChartProps) {
	let root!: HTMLDivElement;
	const [width, setWidth] = createSignal(1);
	const [active, setActive] = createSignal<{ key: number; pointer?: Position }>();
	const height = props.bars ? 200 : 150;
	const series = props.bars ? recentSeries : usageSeries;
	const points = createMemo(() => props.points);
	onSettled(() => {
		const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
		observer.observe(root);
		return () => observer.disconnect();
	});
	// 坐标轴留白不参与悬停，提示框则可使用整个容器。
	const plotWidth = () => Math.max(1, width() - 4);
	const bottom = height - 20;
	const bands = createMemo(() =>
		scaleBand(
			points().map((p) => p.key),
			[0, plotWidth()]
		).padding(0.4)
	);
	const time = createMemo(() => {
		const keys = points().map((p) => p.key);
		const first = Math.min(...keys),
			last = Math.max(...keys);
		return scaleLinear([first, last === first ? first + 1 : last], [0, plotWidth()]);
	});
	const x = (p: Point) =>
		props.bars ? (bands()(p.key) ?? 0) + bands().bandwidth() / 2 : time()(p.key);
	const y = createMemo(() =>
		scaleLinear([0, Math.max(...points().flatMap((p) => p.values)) || 1], [bottom, 0]).nice()
	);
	function nearest(px: number) {
		if (props.bars) {
			const step = bands().step();
			const start = (plotWidth() - step * points().length) / 2;
			return points()[Math.floor((px - start) / step)];
		}
		return points().reduce((best, p) => (Math.abs(x(p) - px) < Math.abs(x(best) - px) ? p : best));
	}
	// 实时窗口滚动时跟踪同一条采样，而非同一数组下标。
	const point = createMemo(() => {
		const selected = active();
		if (!selected || !points().length) return;
		return points().find((p) => p.key === selected.key) ?? nearest(selected.pointer?.x ?? 0);
	});
	const anchor = () => {
		const p = point();
		if (!p) return;
		return active()?.pointer ?? { x: x(p), y: y()(p.values[0]) };
	};
	const hide = () => setActive(undefined);
	function hover(event: PointerEvent) {
		const rect = root.getBoundingClientRect();
		const pointer = { x: event.clientX - rect.left, y: event.clientY - rect.top };
		if (
			!points().length ||
			pointer.x < 0 ||
			pointer.x > plotWidth() ||
			pointer.y < 0 ||
			pointer.y > bottom
		) {
			hide();
			return;
		}
		const sample = nearest(pointer.x);
		setActive(sample ? { key: sample.key, pointer } : undefined);
	}
	function focusIndex(index: number) {
		const p = points()[Math.max(0, Math.min(points().length - 1, index))];
		if (p) setActive({ key: p.key });
	}
	const paths = createMemo(() =>
		props.bars
			? []
			: series.map(({ color }, id) => {
					const top = (p: Point) => y()(p.values[id]);
					return {
						color,
						fill: area<Point>().curve(curveNatural).x(x).y0(bottom).y1(top)(points()),
						stroke: line<Point>().curve(curveNatural).x(x).y(top)(points())
					};
				})
	);
	return (
		<div
			role="img"
			aria-label={props.title}
			tabindex={0}
			ref={(el) => {
				root = el;
			}}
			class="relative w-full touch-pan-y"
			style={{ height: `${height}px` }}
			onPointerEnter={hover}
			onPointerMove={hover}
			onPointerDown={hover}
			onPointerLeave={hide}
			onPointerCancel={hide}
			onPointerUp={(e) => {
				if (e.pointerType === 'touch') hide();
			}}
			onBlur={hide}
			onFocus={(e) => {
				if (e.currentTarget.matches(':focus-visible') && !active()) focusIndex(0);
			}}
			onKeyDown={(e) => {
				if (e.key === 'Escape') hide();
				if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
					e.preventDefault();
					const selected = point();
					const index = selected ? points().indexOf(selected) : 0;
					focusIndex(index + (e.key === 'ArrowRight' ? 1 : -1));
				}
			}}
		>
			<svg width="100%" height={height} class="overflow-visible">
				<For each={y().ticks(4)}>
					{(n) => <line y1={y()(n)} y2={y()(n)} x2={plotWidth()} class="stroke-border/50" />}
				</For>
				<Show
					when={props.bars}
					fallback={
						<For each={paths()} keyed={false}>
							{(path) => (
								<g>
									<path d={path().fill ?? ''} fill={path().color} fill-opacity="0.3" />
									<path d={path().stroke ?? ''} fill="none" stroke={path().color} />
								</g>
							)}
						</For>
					}
				>
					<For each={points()}>
						{(p) => (
							<rect
								x={bands()(p.key)}
								width={bands().bandwidth()}
								y={y()(p.values[0])}
								height={bottom - y()(p.values[0])}
								rx={8}
								fill={primary}
							/>
						)}
					</For>
				</Show>
				<Show when={!props.bars && point()}>
					{(selected) => (
						<>
							{/* 按序列复用圆点，切换采样值时从当前坐标继续过渡。 */}
							<For each={series}>
								{(item, i) => {
									const pos = createSpring(() => ({
										x: x(selected()),
										y: y()(selected().values[i()])
									}));
									return (
										<circle
											cx={pos()?.x ?? x(selected())}
											cy={pos()?.y ?? y()(selected().values[i()])}
											r="4"
											fill={item.color}
											class="pointer-events-none"
										/>
									);
								}}
							</For>
						</>
					)}
				</Show>
			</svg>
			<ChartTooltip
				point={point()}
				anchor={anchor()}
				width={width()}
				height={height}
				series={series}
				format={props.format}
			/>
		</div>
	);
}
export function RecentChart(props: { days: DayCountPair[] }) {
	return (
		<Chart
			title="最近入库"
			bars
			points={props.days.map((d, key) => ({ key, label: d.day, values: [d.cnt] }))}
			format={(n) => n.toLocaleString()}
		/>
	);
}
export function UsageChart(props: { history: SysInfo[]; memory?: boolean }) {
	return (
		<Chart
			title={props.memory ? '内存使用情况' : 'CPU 使用情况'}
			points={props.history.map((h) => ({
				key: h.timestamp,
				label: formatTime(h.timestamp),
				values: props.memory ? [h.used_memory, h.process_memory] : [h.used_cpu, h.process_cpu]
			}))}
			format={props.memory ? formatBytes : formatCpu}
		/>
	);
}
