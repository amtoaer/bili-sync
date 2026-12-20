import { onSettled, createMemo, createSignal, For, Show } from 'solid-js';
import { useLocation, useNavigate } from '@solidjs/router';
import * as Menu from '@ui-sdk/solid/menu';
import Info from '@lucide/solid/icons/info';
import Edit from '@lucide/solid/icons/square-pen';
import Ellipsis from '@lucide/solid/icons/ellipsis';
import Reset from '@lucide/solid/icons/rotate-ccw';
import Clean from '@lucide/solid/icons/brush-cleaning';
import External from '@lucide/solid/icons/external-link';
import { api } from '~/api';
import { ApiError } from '~/api/client';
import type { VideoInfo, VideoSourcesResponse, VideosResponse } from '~/api/types';
import type { NavigationState } from '~/app/Layout';
import { createRequest } from '~/lib/request';
import { sources } from '~/lib/sources';
import { cn } from '~/lib/utils';
import { Button, buttonVariants } from '~/components/ui/controls';
import { Pagination } from '~/components/shared/list';
import { LoadState } from '~/components/shared/LoadState';
import { Filters } from './Filters';
import { ResetDialog, StatusEditor } from './Operations';
import { VideoCard } from './VideoCard';
import {
	type Selection,
	pageSize,
	parseSearch,
	listUrl,
	describe,
	videoSource,
	sourceLabel,
	openBili
} from './model';

export default function Videos() {
	const location = useLocation<NavigationState>();
	const navigate = useNavigate();
	const selection = createMemo(() => parseSearch(location.search));
	const options = createRequest(
		() => null,
		(_, signal) => api.sources(signal)
	);
	const listing = createRequest(selection, async (selection, signal) => {
		if (selection.unsafe) throw new ApiError('筛选参数无效，请重新选择筛选条件', 400);
		const result = await api.videos(
			{ ...selection.filters, page: selection.page, page_size: pageSize },
			signal
		);
		return { selection, result };
	});
	return (
		<>
			<Filters
				filters={selection().filters}
				list={options.data()}
				change={(f) => navigate(listUrl(f))}
			/>
			<Show
				when={selection().unsafe}
				fallback={
					<LoadState request={options}>
						<LoadState request={listing}>
							<Show when={listing.data()} keyed>
								{(data) => (
									<Show when={data.selection === selection() && options.data()} keyed>
										{(list) => (
											<Results
												list={list}
												loaded={data.selection}
												result={data.result}
												refresh={listing.refresh}
											/>
										)}
									</Show>
								)}
							</Show>
						</LoadState>
					</LoadState>
				}
			>
				<div class="empty space-y-4">
					<p role="alert">筛选参数无效，请重新选择筛选条件</p>
					<a class="underline" href="/videos">
						清除筛选
					</a>
				</div>
			</Show>
		</>
	);
}

function Results(props: {
	list: VideoSourcesResponse;
	loaded: Selection;
	result: VideosResponse;
	refresh: () => void;
}) {
	const { list, loaded, result } = props;
	const location = useLocation<NavigationState>();
	const navigate = useNavigate();
	onSettled(() => {
		const main = document.getElementById('main')!;
		main.scrollTop = location.state?.scrollTop ?? 0;
	});
	function detail(v: VideoInfo) {
		// 浏览器后退恢复原历史项，面包屑则在新历史项中恢复同一位置。
		const scrollTop = document.getElementById('main')?.scrollTop;
		history.replaceState({ ...history.state, scrollTop }, '');
		navigate(`/video/${v.id}`, {
			state: {
				from: location.pathname + location.search,
				scrollTop
			}
		});
	}
	const { filters, page } = loaded;
	const total = Math.ceil(result.total_count / pageSize);
	const [action, setAction] = createSignal<
		'edit' | 'reset' | { video: VideoInfo; clear: boolean } | null
	>(null);
	const close = () => setAction(null);
	const missing = sources.some((s) => filters[s.type] != null) && !sourceLabel(filters, list);
	const batch = {
		filters,
		description: describe(filters, list),
		count: result.total_count,
		refresh: props.refresh
	};
	// 检查是否有活动的筛选条件
	const filtered = batch.description.length > 0;
	return (
		<>
			<div class="mb-6 flex flex-wrap items-center justify-between gap-3">
				<div class="flex gap-6 text-sm font-medium">
					<span>共 {result.total_count} 个视频</span>
					<span>
						当前第 {page + 1} / {total} 页
					</span>
				</div>
				<div class="flex gap-2">
					<Button
						variant="outline"
						size="sm"
						class="text-xs"
						onClick={() => setAction('edit')}
						disabled={missing || !result.total_count}
					>
						<Edit class="mr-1.5 size-3" />
						{filtered ? '编辑筛选' : '编辑全部'}
					</Button>
					<Button
						variant="outline"
						size="sm"
						class="text-xs"
						onClick={() => setAction('reset')}
						disabled={missing || !result.total_count}
					>
						<Reset class="mr-1.5 size-3" />
						{filtered ? '重置筛选' : '重置全部'}
					</Button>
				</div>
			</div>
			{missing && <p class="text-sm text-destructive">所选视频源不存在，请移除来源筛选。</p>}
			<Show
				when={result.videos.length}
				fallback={
					<div class="empty space-y-3 py-16">
						<p>暂无视频数据</p>
						<p class="hint">尝试搜索或检查视频来源配置</p>
					</div>
				}
			>
				<div class="mb-8 grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5">
					<For each={result.videos}>
						{(video) => (
							<VideoCard video={video} source={videoSource(video, list)} list>
								<div class="flex min-w-0 gap-2 pt-1">
									<Button
										size="sm"
										variant="outline"
										class="min-w-0 flex-1 px-3 text-xs"
										onClick={() => detail(video)}
									>
										<Info class="mr-1.5 size-3" />
										详情
									</Button>
									<Menu.Menu>
										<Menu.MenuTrigger
											aria-label={`${video.name} 更多操作`}
											class={cn(
												buttonVariants({ variant: 'outline', size: 'sm' }),
												'px-2 has-[>svg]:px-2'
											)}
										>
											<Ellipsis class="size-3" />
										</Menu.MenuTrigger>
										<Menu.MenuContent class="floating w-48" align="start">
											<Menu.MenuItem
												class="menu-item"
												onSelect={() => {
													setAction({ video, clear: false });
												}}
											>
												<Reset />
												重置
											</Menu.MenuItem>
											<Menu.MenuItem
												class="menu-item"
												onSelect={() => {
													setAction({ video, clear: true });
												}}
											>
												<Clean />
												清空重置
											</Menu.MenuItem>
											<Menu.MenuItem class="menu-item" onSelect={() => openBili(video.bvid)}>
												<External />在 B 站打开
											</Menu.MenuItem>
										</Menu.MenuContent>
									</Menu.Menu>
								</div>
							</VideoCard>
						)}
					</For>
				</div>
			</Show>
			{/* 翻页组件 */}
			<Pagination page={page} total={total} change={(n) => navigate(listUrl(filters, n))} />
			<Show when={action()} keyed>
				{(mode) =>
					typeof mode === 'object' ? (
						<ResetDialog
							target={{ ...mode, reset: props.refresh, cleared: props.refresh }}
							close={close}
						/>
					) : mode === 'edit' ? (
						<StatusEditor target={batch} close={close} />
					) : (
						<ResetDialog target={batch} close={close} />
					)
				}
			</Show>
		</>
	);
}
