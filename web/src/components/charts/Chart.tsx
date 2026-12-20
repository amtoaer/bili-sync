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

function valueAxis(points: Point[], bottom: number, bars?: boolean) {
	const values = points.flatMap((p) => p.values);
	const max = Math.max(...values) || 1;
	if (bars) {
		// 从高值区的第一个明显断层切开，最多压缩三天。零值不能作为比例基准。
		const top = values.sort((a, b) => a - b).slice(-4);
		const limit = top.find((n, i) => n > 0 && i + 1 < top.length && top[i + 1] > 4 * n);
		if (limit) {
			// 绘图区高度按日常 25%、断层 20%、峰值 55% 分配。
			const daily = scaleLinear([0, limit], [bottom, bottom * 0.75]);
			const peaks = scaleLinear([limit, max], [bottom * 0.55, 0]);
			return {
				y: (n: number) => (n <= limit ? daily(n) : peaks(n)),
				ticks: daily.ticks(2),
				cut: (daily(limit) + peaks(limit)) / 2
			};
		}
	}
	const y = scaleLinear([0, max], [bottom, 0]).nice();
	return { y, ticks: y.ticks(4) };
}

// 断层两侧共用同一条基线，只有穿过断层的柱子才留斜切缺口。
function barPath(width: number, top: number, bottom: number, cut: number) {
	if (top >= bottom) return '';
	const r = Math.min(8, width / 2, (bottom - top) / 3);
	const head = `M0,${top + r}Q0,${top} ${r},${top}H${width - r}Q${width},${top} ${width},${top + r}`;
	// 缺口高 6px，从左到右抬升 8px。
	const gap = top < cut ? `V${cut - 7}L0,${cut + 1}Z M0,${cut + 7}L${width},${cut - 1}` : '';
	return `${head}${gap}V${bottom}H0Z`;
}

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
	const axis = createMemo(() => valueAxis(points(), bottom, props.bars));
	const y = (n: number) => axis().y(n);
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
		return active()?.pointer ?? { x: x(p), y: y(p.values[0]) };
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
	function renderBar(p: Point) {
		const top = () => y(p.values[0]);
		const left = () => bands()(p.key);
		const width = () => bands().bandwidth();
		return (
			<Show
				when={axis().cut}
				fallback={
					<rect
						x={left()}
						width={width()}
						y={top()}
						height={bottom - top()}
						rx={8}
						fill={primary}
					/>
				}
			>
				{(cut) => (
					<path
						transform={`translate(${left()} 0)`}
						d={barPath(width(), top(), bottom, cut())}
						fill={primary}
					/>
				)}
			</Show>
		);
	}
	const paths = createMemo(() =>
		props.bars
			? []
			: series.map(({ color }, id) => {
					const top = (p: Point) => y(p.values[id]);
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
				<For each={axis().ticks}>
					{(n) => <line y1={y(n)} y2={y(n)} x2={plotWidth()} class="stroke-border/50" />}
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
					<For each={points()}>{renderBar}</For>
				</Show>
				<Show when={!props.bars && point()}>
					{(selected) => (
						<>
							{/* 按序列复用圆点，切换采样值时从当前坐标继续过渡。 */}
							<For each={series}>
								{(item, i) => {
									const pos = createSpring(() => ({
										x: x(selected()),
										y: y(selected().values[i()])
									}));
									return (
										<circle
											cx={pos()?.x ?? x(selected())}
											cy={pos()?.y ?? y(selected().values[i()])}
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
