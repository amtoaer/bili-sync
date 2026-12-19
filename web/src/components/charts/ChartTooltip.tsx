import { createMemo, createSignal, For, onSettled, Show } from 'solid-js';
import { createSpring, type Position } from './motion';

interface TooltipData {
	label: string;
	values: number[];
}

function place(pointer: number, size: number, extent: number) {
	const offset = 10;
	const start = pointer + offset;
	return start + size <= extent ? start : Math.max(0, pointer - size - offset);
}

export function ChartTooltip(props: {
	point?: TooltipData;
	anchor?: Position;
	width: number;
	height: number;
	series: { label: string; color: string }[];
	format: (value: number) => string;
}) {
	let root!: HTMLDivElement;
	const [size, setSize] = createSignal<{ width: number; height: number }>();
	// 淡出期间保留最后一帧的内容，不再参与命中测试。
	const displayed = createMemo<TooltipData | undefined>((previous) => props.point ?? previous);
	const single = props.series.length === 1;
	onSettled(() => {
		const observer = new ResizeObserver(() => {
			if (root.clientHeight) setSize({ width: root.clientWidth, height: root.clientHeight });
		});
		observer.observe(root);
		return () => observer.disconnect();
	});
	const position = createSpring(() => {
		const box = size();
		const anchor = props.anchor;
		if (!box || !anchor) return;
		return {
			x: place(anchor.x, box.width, props.width),
			y: place(anchor.y, box.height, props.height)
		};
	});
	const visible = () => !!props.point && !!position();
	return (
		<div
			ref={(el) => {
				root = el;
			}}
			role={visible() ? 'tooltip' : undefined}
			aria-hidden={visible() ? 'false' : 'true'}
			class="pointer-events-none absolute top-0 left-0 z-10 w-max max-w-full select-none aria-hidden:invisible aria-hidden:opacity-0 motion-safe:transition-[opacity,visibility] motion-safe:duration-100 motion-safe:ease-linear"
			style={{ transform: `translate(${position()?.x ?? 0}px, ${position()?.y ?? 0}px)` }}
		>
			<Show when={displayed()}>
				{(point) => (
					<div class="grid min-w-36 items-start gap-1.5 rounded-lg border border-border/50 bg-background px-2.5 py-1.5 text-xs shadow-xl">
						{!single && <div class="font-medium">{point().label}</div>}
						<For each={props.series}>
							{(series, i) => (
								<div class="flex items-stretch gap-2">
									<span class="w-1 shrink-0 rounded-[2px]" style={{ background: series.color }} />
									<div
										class={`flex flex-1 justify-between leading-none ${single ? 'items-end' : 'items-center'}`}
									>
										<div class="grid gap-1.5">
											{single && <div class="font-medium">{point().label}</div>}
											<span class="text-muted-foreground">{series.label}</span>
										</div>
										<span class="font-mono font-medium tabular-nums">
											{props.format(point().values[i()])}
										</span>
									</div>
								</div>
							)}
						</For>
					</div>
				)}
			</Show>
		</div>
	);
}
