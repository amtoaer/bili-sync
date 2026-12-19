import CircleX from '@lucide/solid/icons/circle-x';
import Check from '@lucide/solid/icons/circle-check-big';
import Clock from '@lucide/solid/icons/clock';
import Skip from '@lucide/solid/icons/skip-forward';
import Warning from '@lucide/solid/icons/triangle-exclamation-point';
import { SourceIcon } from '~/components/shared/SourceIcon';
import { createSignal, For, Show } from 'solid-js';
import * as Menu from '@ui-sdk/solid/menu';
import * as Pop from '@ui-sdk/solid/popover';
import Ellipsis from '@lucide/solid/icons/ellipsis';
import Chevron from '@lucide/solid/icons/chevron-down';
import Right from '@lucide/solid/icons/chevron-right';
import Trash from '@lucide/solid/icons/trash';
import Eraser from '@lucide/solid/icons/eraser';
import { type VideoFilters, type VideoSourcesResponse } from '~/api/types';
import { Button, Input, buttonVariants } from '~/components/ui/controls';
import { SearchBar } from '~/components/shared/list';
import { cn } from '~/lib/utils';
import { sources, type Source } from '~/lib/sources';
import { dateTime, sourceLabel, statusLabels, validationLabels, withSource } from './model';
const trigger = cn(buttonVariants({ variant: 'ghost', size: 'sm' }), 'size-6 p-0 has-[>svg]:px-0');
const pill =
	'max-w-52 truncate rounded-lg bg-secondary px-2 py-1 text-xs font-medium whitespace-nowrap text-secondary-foreground';
function Remove(props: { clear: () => void }) {
	return (
		<>
			<Menu.MenuSeparator class="my-1 h-px bg-border" />
			<Menu.MenuItem class="menu-item text-xs font-medium" onSelect={props.clear}>
				<Trash />
				移除筛选
			</Menu.MenuItem>
		</>
	);
}
const filterIcons = {
	failed: CircleX,
	succeeded: Check,
	waiting: Clock,
	normal: Check,
	skipped: Skip,
	invalid: Warning
};
function Filter<K extends keyof typeof filterIcons>(props: {
	title: string;
	label: string;
	options: Record<K, string>;
	value?: K;
	select: (v?: K) => void;
}) {
	return (
		<div class="flex items-center gap-1">
			<span class="hint">{props.label}:</span>
			<span class={pill}>{props.value ? props.options[props.value] : '未应用'}</span>
			<Menu.Menu>
				<Menu.MenuTrigger class={trigger} aria-label={props.title}>
					<Chevron class="size-3" />
				</Menu.MenuTrigger>
				<Menu.MenuContent class="floating w-50" align="end">
					<div class="px-2 py-1.5 text-xs font-medium">{props.title}</div>
					<For each={Object.keys(props.options) as K[]}>
						{(v) => {
							const Icon = filterIcons[v];
							return (
								<Menu.MenuItem class="menu-item text-xs" onSelect={() => props.select(v)}>
									<Icon class="mr-2 size-3" />
									<span class={props.value === v ? 'font-semibold' : ''}>{props.options[v]}</span>
									{props.value === v && <Check class="ml-auto size-3" />}
								</Menu.MenuItem>
							);
						}}
					</For>
					<Remove clear={() => props.select()} />
				</Menu.MenuContent>
			</Menu.Menu>
		</div>
	);
}
function DateFilter(props: { filters: VideoFilters; apply: (from?: string, to?: string) => void }) {
	const [open, setOpen] = createSignal(false);
	const [start, setStart] = createSignal('');
	const [end, setEnd] = createSignal('');
	const invalid = () => !!(start() && end() && dateTime(start()) > dateTime(end()));
	const label = () => {
		const from = props.filters.created_from?.slice(0, 10),
			to = props.filters.created_to?.slice(0, 10);
		return from && to ? `${from} – ${to}` : from ? `${from} 起` : to ? `截至 ${to}` : '未应用';
	};
	return (
		<div class="flex min-w-0 items-center gap-1">
			<span class="hint shrink-0">创建时间:</span>
			<span class={pill} title={label()}>
				{label()}
			</span>
			<Pop.Popover
				open={open()}
				onOpenChange={(v) => {
					if (v) {
						setStart(props.filters.created_from || '');
						setEnd(props.filters.created_to || '');
					}
					setOpen(v);
				}}
			>
				<Pop.PopoverTrigger class={trigger} aria-label="创建时间">
					<Chevron class="size-3" />
				</Pop.PopoverTrigger>
				<Pop.PopoverContent align="end" class="floating w-88 space-y-4 p-4">
					<div>
						<Pop.PopoverTitle class="leading-none font-medium">创建时间</Pop.PopoverTitle>
						<p class="hint mt-1.5">可只设置一侧，时间按服务器时区解释</p>
					</div>
					<label class="block space-y-1.5 text-xs font-medium">
						开始时间
						<Input
							type="datetime-local"
							max={end() || undefined}
							value={start()}
							onInput={(e) => setStart(e.currentTarget.value)}
						/>
					</label>
					<label class="block space-y-1.5 text-xs font-medium">
						结束时间
						<Input
							type="datetime-local"
							min={start() || undefined}
							value={end()}
							onInput={(e) => setEnd(e.currentTarget.value)}
						/>
					</label>
					{invalid() && <p class="text-xs text-destructive">结束时间不能早于开始时间</p>}
					<div class="flex items-center justify-between">
						<Button
							size="sm"
							variant="ghost"
							class="text-xs text-muted-foreground"
							disabled={!start() && !end()}
							onClick={() => {
								setStart('');
								setEnd('');
							}}
						>
							<Eraser class="size-3" />
							清空选择
						</Button>
						<div class="flex gap-2">
							<Button size="sm" variant="outline" onClick={() => setOpen(false)}>
								取消
							</Button>
							<Button
								size="sm"
								disabled={invalid()}
								onClick={() => {
									props.apply(dateTime(start()) || undefined, dateTime(end()) || undefined);
									setOpen(false);
								}}
							>
								应用
							</Button>
						</div>
					</div>
				</Pop.PopoverContent>
			</Pop.Popover>
		</div>
	);
}
function SourceMenu(props: {
	source: Source;
	list: VideoSourcesResponse;
	choose: (id: number) => void;
}) {
	const [term, setTerm] = createSignal('');
	const src = props.source;
	const options = () =>
		props.list[src.type].filter((item) => item.name.toLowerCase().includes(term().toLowerCase()));
	return (
		<Menu.MenuSub onOpenChange={() => setTerm('')}>
			<Menu.MenuSubTrigger class="menu-item text-xs">
				<SourceIcon type={src.type} />
				{src.title}
				<Right class="ml-auto" />
			</Menu.MenuSubTrigger>
			<Menu.MenuContent class="floating w-56" side="right">
				<Input
					type="search"
					aria-label={`查找${src.title}`}
					placeholder={`查找${src.title}...`}
					value={term()}
					class="mb-1 border-0 text-xs shadow-none"
					onInput={(e) => setTerm(e.currentTarget.value)}
					onKeyDown={(e) => {
						if (!['ArrowDown', 'ArrowUp', 'Escape', 'Tab'].includes(e.key)) e.stopPropagation();
						if (!e.isComposing && e.key === 'Enter' && options().length)
							props.choose(options()[0].id);
					}}
				/>
				<div class="max-h-64 overflow-y-auto">
					<For each={options()} fallback={<p class="p-2 text-xs">未找到"{src.title}"</p>}>
						{(item) => (
							<Menu.MenuItem class="menu-item text-xs" onSelect={() => props.choose(item.id)}>
								{item.name}
							</Menu.MenuItem>
						)}
					</For>
				</div>
			</Menu.MenuContent>
		</Menu.MenuSub>
	);
}
export function Filters(props: {
	filters: VideoFilters;
	list?: VideoSourcesResponse;
	change: (v: VideoFilters) => void;
}) {
	const [open, setOpen] = createSignal(false);
	const f = () => props.filters;
	const label = () => props.list && sourceLabel(f(), props.list);
	// We want to refocus the trigger button when the user selects
	// an item from the list so users can continue navigating the
	// rest of the form with the keyboard.
	function choose(source?: Source, id?: number) {
		setOpen(false);
		props.change(withSource(f(), source?.type, id));
	}
	return (
		<div class="mb-4 flex flex-wrap items-center justify-between gap-3">
			<SearchBar
				value={f().query ?? ''}
				placeholder="搜索视频标题或 BV 号.."
				search={(query) => props.change({ ...f(), query })}
			/>
			<div class="flex min-w-0 flex-wrap items-center gap-3">
				<DateFilter
					filters={f()}
					apply={(created_from, created_to) => props.change({ ...f(), created_from, created_to })}
				/>
				<Filter
					label="有效性"
					title="有效性"
					options={validationLabels}
					value={f().validation_filter}
					select={(validation_filter) => props.change({ ...f(), validation_filter })}
				/>
				{/* 状态筛选 */}
				<Filter
					label="状态"
					title="视频状态"
					options={statusLabels}
					value={f().status_filter}
					select={(status_filter) => props.change({ ...f(), status_filter })}
				/>
				{/* 视频源筛选 */}
				<div class="flex min-w-0 items-center gap-1">
					<span class="hint shrink-0">来源:</span>
					<span class={pill}>
						{label() ? `「${label()?.title} : ${label()?.name}」` : '未应用'}
					</span>
					<Menu.Menu open={open()} onOpenChange={setOpen}>
						<Menu.MenuTrigger aria-label="视频源筛选" class={trigger}>
							<Ellipsis class="size-3" />
						</Menu.MenuTrigger>
						<Menu.MenuContent class="floating w-50" align="end">
							<Show when={props.list} keyed>
								{(list) => (
									<For each={sources}>
										{(src) => (
											<SourceMenu source={src} list={list} choose={(id) => choose(src, id)} />
										)}
									</For>
								)}
							</Show>
							<Remove clear={() => choose()} />
						</Menu.MenuContent>
					</Menu.Menu>
				</div>
			</div>
		</div>
	);
}
