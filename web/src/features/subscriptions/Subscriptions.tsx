import { useLocation } from '@solidjs/router';
import { For, Show, createSignal, lazy, Loading } from 'solid-js';
import Heart from '@lucide/solid/icons/heart';
import Folder from '@lucide/solid/icons/folder';
import User from '@lucide/solid/icons/user';
import X from '@lucide/solid/icons/x';
import Video from '@lucide/solid/icons/video';
import Check from '@lucide/solid/icons/check';
import Plus from '@lucide/solid/icons/plus';
import { api } from '~/api';
import type { Followed } from '~/api/types';
import { createRequest } from '~/lib/request';
import { cn } from '~/lib/utils';
import { Card, CardHeader, CardContent, Badge, Button } from '~/components/ui/controls';
import { LoadState } from '~/components/shared/LoadState';
import { Pagination, SearchBar } from '~/components/shared/list';

const Subscribe = lazy(() => import('./Subscribe'));
const types = {
	favorite: { title: '收藏夹', group: 'favorites', icon: Heart },
	collection: { title: '合集', group: 'collections', icon: Folder },
	upper: { title: 'UP 主', group: 'submissions', icon: User }
} as const;
function name(item: Followed) {
	return item.type === 'upper' ? item.uname : item.title;
}
function FollowedCard(props: { item: Followed; select: () => void }) {
	const item = props.item;
	const type = types[item.type];
	const title = name(item);
	return (
		<Card
			class={cn(
				'h-full w-full max-w-[450px] border-border/50 transition-all hover:shadow-lg hover:shadow-primary/5',
				item.invalid && 'opacity-60'
			)}
		>
			<CardHeader class="shrink-0">
				<div class="flex items-start gap-3">
					{/* 头像或图标 - 简化设计 */}
					<div
						class={cn(
							'flex size-10 shrink-0 items-center justify-center rounded-full bg-accent/50',
							item.invalid && 'opacity-50'
						)}
					>
						{item.type === 'upper' && item.face ? (
							<img
								src={item.face}
								alt={title}
								class={cn('size-full rounded-full object-cover', item.invalid && 'grayscale')}
								loading="lazy"
							/>
						) : (
							<type.icon class="size-5 text-muted-foreground" />
						)}
					</div>
					{/* 内容区域 */}
					<div class="min-w-0 flex-1 space-y-2">
						<div class="flex items-start justify-between gap-2">
							<div
								class={cn(
									'line-clamp-2 text-sm leading-relaxed font-medium',
									item.invalid && 'text-muted-foreground line-through'
								)}
								title={title}
							>
								{title}
							</div>
							{/* 状态标记 */}
							<Badge variant={item.invalid ? 'destructive' : 'secondary'}>
								{item.invalid ? '不可用' : item.subscribed ? '已订阅' : type.title}
							</Badge>
						</div>
						{/* 副标题和描述 */}
						{!item.invalid &&
							(item.type !== 'upper' ? (
								<>
									<div class="flex items-center gap-1 text-sm text-muted-foreground">
										<User class="size-3" />
										UID：{item.mid}
									</div>
									{/* 计数信息 */}
									<div class="flex items-center gap-1 text-sm text-muted-foreground">
										<Video class="size-3" />
										视频数：{item.media_count}
									</div>
								</>
							) : (
								item.sign && (
									<p class="line-clamp-1 text-sm text-muted-foreground" title={item.sign}>
										{item.sign}
									</p>
								)
							))}
					</div>
				</div>
			</CardHeader>
			{/* 底部按钮区域 */}
			<CardContent class="flex flex-1 items-end justify-end">
				<Button
					size="sm"
					variant="outline"
					class="text-xs"
					disabled={item.invalid || item.subscribed}
					onClick={props.select}
				>
					{item.invalid ? (
						<>
							<X class="size-3" />
							{item.type === 'upper' ? '账号已注销' : '已失效'}
						</>
					) : item.subscribed ? (
						<>
							<Check class="size-3" />
							已订阅
						</>
					) : (
						<>
							<Plus class="size-3" />
							订阅
						</>
					)}
				</Button>
			</CardContent>
		</Card>
	);
}
function List(props: { kind: string }) {
	const [page, setPage] = createSignal(0);
	const [query, setQuery] = createSignal('');
	const [selected, setSelected] = createSignal<Followed>();
	const favorite = props.kind === '/me/favorites';
	const upper = props.kind === '/me/uppers';
	const title = upper ? 'UP 主' : favorite ? '收藏夹' : '合集 / 收藏夹';
	const list = createRequest(
		() => ({ page: page() + 1, name: query() }),
		async ({ page, name }, signal) => {
			if (favorite) {
				const { favorites } = await api.favorites(signal);
				return { items: favorites, total: favorites.length };
			}
			// API 使用 1 基索引
			if (upper) {
				const { uppers, total } = await api.uppers(page, name, signal);
				return { items: uppers, total };
			}
			const { collections, total } = await api.collections(page, signal);
			return { items: collections, total };
		}
	);
	return (
		<>
			{upper && (
				<div class="mb-4">
					<SearchBar
						value={query()}
						placeholder="搜索 UP 主.."
						search={(v) => {
							setPage(0);
							setQuery(v);
						}}
					/>
				</div>
			)}
			<LoadState request={list}>
				<Show when={list.data()} keyed>
					{(data) => (
						<>
							<div class="mb-6 flex gap-6 text-sm font-medium">
								<span>
									共 {data.total} 个{upper ? ' ' : ''}
									{title}
								</span>
								{!favorite && (
									<span>
										当前第 {page() + 1} / {Math.ceil(data.total / 50)} 页
									</span>
								)}
							</div>
							<Show
								when={data.items.length}
								fallback={
									<div class="space-y-2 py-12 text-center text-muted-foreground">
										<p>暂无{upper ? ' UP 主' : title}数据</p>
										<p class="text-sm">
											请先在 B 站{favorite ? '创建' : upper ? '关注一些 ' : '关注一些'}
											{title}，或检查账号配置
										</p>
									</div>
								}
							>
								<div class="grid grid-cols-[repeat(auto-fill,minmax(min(100%,320px),1fr))] justify-items-start gap-4">
									<For each={data.items}>
										{(item) => <FollowedCard item={item} select={() => setSelected(item)} />}
									</For>
								</div>
							</Show>
							{/* 分页组件 */}
							{!favorite && (
								<Pagination page={page()} total={Math.ceil(data.total / 50)} change={setPage} />
							)}
						</>
					)}
				</Show>
			</LoadState>
			{/* 订阅对话框 */}
			<Show when={selected()} keyed>
				{(item) => (
					<Loading>
						<Subscribe
							title={name(item)}
							type={types[item.type]}
							item={item}
							close={() => setSelected(undefined)}
							refresh={list.refresh}
						/>
					</Loading>
				)}
			</Show>
		</>
	);
}
export default function Subscriptions() {
	const route = useLocation();
	return (
		<Show when={route.pathname} keyed>
			{(kind) => <List kind={kind} />}
		</Show>
	);
}
