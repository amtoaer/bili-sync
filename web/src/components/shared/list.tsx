import { createEffect, createSignal, For, Show } from 'solid-js';
import Search from '@lucide/solid/icons/search';
import First from '@lucide/solid/icons/chevrons-left';
import Last from '@lucide/solid/icons/chevrons-right';
import Left from '@lucide/solid/icons/chevron-left';
import Right from '@lucide/solid/icons/chevron-right';
import { Button, Input } from '../ui/controls';

export function SearchBar(props: {
	value: string;
	placeholder: string;
	search: (value: string) => void;
}) {
	const [text, setText] = createSignal('');
	createEffect(
		() => props.value,
		(v) => {
			setText(v);
		}
	);
	return (
		<div class="relative w-full max-w-48">
			<Search class="absolute top-1/2 left-2 size-4 -translate-y-1/2 text-muted-foreground" />
			<Input
				type="text"
				placeholder={props.placeholder}
				class="h-8 border-0 pr-3 pl-7 shadow-none focus-visible:ring-0"
				value={text()}
				onInput={(e) => setText(e.currentTarget.value)}
				onKeyDown={(e) => {
					if (e.key === 'Enter' && !e.isComposing) props.search(e.currentTarget.value);
				}}
			/>
		</div>
	);
}
function visiblePages(current: number, total: number) {
	const maxVisible = 7; // 显示最多7个页码按钮
	// 如果总页数少于最大显示数，显示所有页
	const count = Math.min(total, maxVisible);
	// 计算显示范围
	// 如果end达到边界，调整start
	const start = Math.max(0, Math.min(current - 3, total - count));
	return Array.from({ length: count }, (_, i) => start + i);
}
export function Pagination(props: { page: number; total: number; change: (page: number) => void }) {
	const size = 'h-8 size-8 p-0';
	return (
		<Show when={props.total > 1}>
			<nav aria-label="翻页" class="mt-8 flex flex-wrap items-center justify-center gap-1">
				{/* 第一页 */}
				<Button
					variant="outline"
					aria-label="第一页"
					class={size}
					disabled={!props.page}
					onClick={() => props.change(0)}
				>
					<First />
				</Button>
				{/* 上一页 */}
				<Button
					variant="outline"
					aria-label="上一页"
					class={size}
					disabled={!props.page}
					onClick={() => props.change(props.page - 1)}
				>
					<Left />
				</Button>
				{/* 页码按钮 */}
				<For each={visiblePages(props.page, props.total)}>
					{(n) => (
						<Button
							class="min-w-8 px-2 sm:px-3"
							size="sm"
							variant={n === props.page ? 'default' : 'outline'}
							aria-current={n === props.page ? 'page' : undefined}
							onClick={() => {
								if (n !== props.page) props.change(n);
							}}
						>
							{n + 1}
						</Button>
					)}
				</For>
				{/* 下一页 */}
				<Button
					variant="outline"
					aria-label="下一页"
					class={size}
					disabled={props.page >= props.total - 1}
					onClick={() => props.change(props.page + 1)}
				>
					<Right />
				</Button>
				{/* 最后一页 */}
				<Button
					variant="outline"
					aria-label="最后一页"
					class={size}
					disabled={props.page >= props.total - 1}
					onClick={() => props.change(props.total - 1)}
				>
					<Last />
				</Button>
			</nav>
		</Show>
	);
}
