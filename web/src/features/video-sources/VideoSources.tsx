import { SourceIcon } from '~/components/shared/SourceIcon';
import { For, Show, createSignal, lazy, Loading } from 'solid-js';
import Folder from '@lucide/solid/icons/folder';
import Check from '@lucide/solid/icons/circle-check-big';
import X from '@lucide/solid/icons/circle-x';
import Plus from '@lucide/solid/icons/plus';
import Edit from '@lucide/solid/icons/square-pen';
import Evaluate from '@lucide/solid/icons/list-restart';
import Refresh from '@lucide/solid/icons/refresh-cw';
import Trash from '@lucide/solid/icons/trash';
import { api } from '~/api';
import type { SourceGroup, VideoSourceDetail } from '~/api/types';
import { createRequest } from '~/lib/request';
import { VIDEO_SOURCES } from '~/lib/sources';
import { cn, formatDateTime } from '~/lib/utils';
import { LoadState } from '~/components/shared/LoadState';
import { Badge, Button, buttonVariants } from '~/components/ui/controls';
import { Tooltip } from '~/components/ui/overlays';
import { Sections, Section } from '~/components/ui/tabs';
import type { Operation } from './SourceDialogs';
const SourceDialogs = lazy(() => import('./SourceDialogs'));
const groups = [
	{ key: 'favorites', ...VIDEO_SOURCES.FAVORITE, empty: '任何收藏夹' },
	{ key: 'collections', ...VIDEO_SOURCES.COLLECTION, empty: '任何合集或列表' },
	{ key: 'submissions', ...VIDEO_SOURCES.SUBMISSION, empty: '任何用户投稿' },
	{ key: 'watch_later', ...VIDEO_SOURCES.WATCH_LATER, empty: '稍后再看' }
] as const;
const actions = [
	{ title: '编辑', type: 'edit', icon: Edit },
	{ title: '重新评估规则', type: 'evaluate', icon: Evaluate },
	{ title: '全量更新视频', type: 'sync', icon: Refresh },
	{ title: '删除', type: 'remove', icon: Trash }
] as const;
function SourceTable(props: {
	group: SourceGroup;
	rows: VideoSourceDetail[];
	choose: (operation: Operation) => void;
}) {
	return (
		<div class="overflow-x-auto">
			<table class="w-full caption-bottom text-sm whitespace-nowrap [&_td]:p-2 [&_th]:h-10 [&_th]:px-2 [&_th]:font-medium">
				<thead>
					<tr class="border-b text-left">
						<th class="w-1/5">名称</th>
						<th class="w-[30%]">下载路径</th>
						<th class="w-[15%]">最新视频时间</th>
						<th class="w-[15%]">过滤规则</th>
						<th class="w-[10%]">启用状态</th>
						<th class="w-[10%] text-right">操作</th>
					</tr>
				</thead>
				<tbody>
					<For each={props.rows}>
						{(src) => (
							<tr class="border-b transition-colors last:border-0 hover:bg-muted/50">
								<td class="font-medium">{src.name}</td>
								<td>
									<div class="flex w-fit cursor-text items-center gap-2 rounded-md bg-secondary px-2.5 py-1.5 text-foreground/70 transition-colors hover:bg-secondary/80">
										<Folder class="size-3.5" />
										<span class="font-mono text-xs font-medium select-text">
											{src.path || '未设置'}
										</span>
									</div>
								</td>
								<td>
									<Badge variant="secondary">{formatDateTime(src.latestRowAt, 'withYear')}</Badge>
								</td>
								<td>
									{src.rule?.length ? (
										<Tooltip label={src.ruleDisplay ?? '过滤规则'}>
											<Badge class="cursor-help" variant="secondary">
												{src.rule.length} 条规则
											</Badge>
										</Tooltip>
									) : (
										<Badge variant="secondary">-</Badge>
									)}
								</td>
								<td>
									{src.enabled ? (
										<Badge class="gap-1.5 bg-emerald-700 text-emerald-100">
											<Check />
											已启用
											{src.useDynamicApi && props.group === 'submissions' ? '（动态 API）' : ''}
										</Badge>
									) : (
										<Badge class="gap-1.5 bg-rose-700 text-rose-100">
											<X />
											已禁用
										</Badge>
									)}
								</td>
								<td class="text-right">
									<div class="flex justify-end gap-1">
										<For each={actions}>
											{(a) =>
												(a.type !== 'remove' || props.group !== 'watch_later') && (
													<Tooltip
														label={a.title}
														class={cn(
															buttonVariants({ variant: 'outline', size: 'icon' }),
															'size-8 p-0'
														)}
														onClick={() =>
															props.choose({ group: props.group, source: src, type: a.type })
														}
													>
														<a.icon class="size-3" />
													</Tooltip>
												)
											}
										</For>
									</div>
								</td>
							</tr>
						)}
					</For>
				</tbody>
			</table>
		</div>
	);
}
export default function VideoSources() {
	const [tab, setTab] = createSignal<SourceGroup>('favorites');
	// 数据加载
	const data = createRequest(
		() => null,
		async (_, signal) => {
			const [rows, config] = await Promise.all([api.sourceDetails(signal), api.config(signal)]);
			return { rows, defaults: config.filter_option };
		}
	);
	const [operation, setOperation] = createSignal<Operation>();
	function update(group: SourceGroup, id: number, value: VideoSourceDetail | null) {
		data.setData((prev) => {
			if (!prev) return prev;
			const rows = prev.rows[group].flatMap((row) =>
				row.id !== id ? [row] : value ? [value] : []
			);
			return { ...prev, rows: { ...prev.rows, [group]: rows } };
		});
	}
	const handlers = { close: () => setOperation(undefined), refresh: data.refresh, update };
	// 打开添加对话框
	const add = (group: SourceGroup) => {
		if (group !== 'watch_later') setOperation({ type: 'add', group });
	};
	return (
		<LoadState request={data}>
			<Show when={data.data()}>
				{(info) => (
					<>
						<Sections items={groups} current={tab()} change={setTab}>
							<For each={groups}>
								{(g) => (
									<Section value={g.key}>
										<div class="mb-4 flex justify-end">
											{g.key !== 'watch_later' && (
												<Button size="sm" onClick={() => add(g.key)}>
													<Plus />
													手动添加
												</Button>
											)}
										</div>
										<Show
											when={info().rows[g.key].length}
											fallback={
												<div class="flex flex-col items-center justify-center py-12 text-muted-foreground">
													<SourceIcon type={g.type} class="mb-4 size-12" />
													<div class="mb-2 text-lg font-medium">暂无{g.title}</div>
													<p class="mb-4 text-sm">还没有添加{g.empty}订阅</p>
													{g.key !== 'watch_later' && (
														<Button onClick={() => add(g.key)}>
															<Plus />
															手动添加
														</Button>
													)}
												</div>
											}
										>
											<SourceTable group={g.key} rows={info().rows[g.key]} choose={setOperation} />
										</Show>
									</Section>
								)}
							</For>
						</Sections>
						<Show when={operation()} keyed>
							{(op) => (
								<Loading>
									<SourceDialogs operation={op} defaults={info().defaults} {...handlers} />
								</Loading>
							)}
						</Show>
					</>
				)}
			</Show>
		</LoadState>
	);
}
