import { createSignal, For } from 'solid-js';
import { toast } from 'solid-sonner';
import { api } from '~/api';
import { report } from '~/api/client';
import type { VideoInfo, VideoResponse, VideoFilters, ResetVideoResponse } from '~/api/types';
import { Confirm, Modal } from '~/components/ui/overlays';
import { Button } from '~/components/ui/controls';
import { cn } from '~/lib/utils';
import { changes, videoTasks, pageTasks, statusText, type Change } from './model';

export interface Batch {
	filters: VideoFilters;
	description: string[];
	count: number;
	refresh: () => void;
}
type Single = {
	video: VideoInfo;
	clear: boolean;
	reset: (result: ResetVideoResponse) => void;
	cleared: (video: VideoInfo) => void;
};
function Scope(props: { batch: Batch }) {
	return (
		<div class="my-2 rounded-md bg-muted p-2 text-left">
			<strong>
				{props.batch.description.length ? '符合以下筛选条件' : '全部视频'}（共 {props.batch.count}{' '}
				个视频，含所有页）
			</strong>
			<For each={props.batch.description}>{(text) => <div>{text}</div>}</For>
		</div>
	);
}
export function ResetDialog(props: { close: () => void; target: Single | Batch }) {
	const target = props.target;
	const [force, setForce] = createSignal(false);
	const [busy, setBusy] = createSignal(false);
	async function reset() {
		setBusy(true);
		try {
			if ('filters' in target) {
				// 获取筛选参数
				const result = await api.resetMany({ ...target.filters, force: force() });
				if (result.resetted) {
					toast.success('重置成功', {
						description: `已重置 ${result.resetted_videos_count} 个视频和 ${result.resetted_pages_count} 个分页`
					});
					target.refresh();
				} else toast.info('没有需要重置的视频');
			} else if (target.clear) {
				const result = await api.clear(target.video.id);
				target.cleared(result.video);
				if (result.warning) toast.warning('清空重置成功', { description: result.warning });
				else
					toast.success('清空重置成功', { description: `视频「${result.video.name}」已清空重置` });
			} else {
				const result = await api.reset(target.video.id, force());
				if (result.resetted) {
					target.reset(result);
					toast.success('重置成功', { description: `视频「${result.video.name}」已重置` });
				} else
					toast.info('重置无效', {
						description: `视频「${result.video.name}」没有失败的状态，无需重置`
					});
			}
			props.close();
		} catch (e) {
			report('重置失败', e);
		} finally {
			setBusy(false);
		}
	}
	// 清空重置确认对话框
	if ('video' in target && target.clear)
		return (
			<Confirm
				title="清空重置视频"
				close={props.close}
				busy={busy()}
				danger
				action={busy() ? '清空重置中...' : '确认清空重置'}
				onConfirm={reset}
			>
				确定要清空重置视频 <strong>"{target.video.name}"</strong> 吗？
				<br />
				<br />
				此操作会：
				<ul class="mt-2 ml-4 list-disc space-y-1">
					<li>将视频状态重置为未开始</li>
					<li>删除所有分页信息</li>
					<li class="font-medium text-destructive">删除视频对应的文件夹</li>
				</ul>
				<br />
				该功能可在多页视频变更后手动触发全量更新，执行后
				<strong class="text-destructive">无法撤销</strong>。
			</Confirm>
		);
	// 重置确认对话框
	return (
		<Confirm
			title={
				'video' in target ? '重置视频' : target.description.length ? '重置筛选视频' : '重置全部视频'
			}
			close={props.close}
			action={busy() ? '重置中...' : force() ? '确认强制重置' : '确认重置'}
			actionClass={force() ? 'bg-orange-600 hover:bg-orange-700' : ''}
			busy={busy()}
			onConfirm={reset}
		>
			{'video' in target ? (
				<>
					确定要重置视频 <strong>"{target.video.name}"</strong> 的下载状态吗？
				</>
			) : (
				<>
					确定要重置以下视频的下载状态吗？
					<Scope batch={target} />
				</>
			)}
			<br />
			此操作会将所有的失败状态重置为未开始，<strong class="text-destructive">无法撤销</strong>。
			<div class="mt-4 rounded-lg border border-orange-200 bg-orange-50 p-3">
				<label class="label text-orange-700">
					<input
						class="size-4 accent-orange-600"
						type="checkbox"
						checked={force()}
						onChange={(e) => setForce(e.currentTarget.checked)}
					/>
					⚠️ 强制重置
				</label>
				<p class="mt-2 text-xs text-orange-700">
					除重置失败状态外还会检查修复任务状态的标识位 <br />
					版本升级引入新任务时勾选该选项进行重置，可以允许旧视频执行新任务
				</p>
			</div>
		</Confirm>
	);
}

// 可复用的状态任务卡片组件
function Task(props: {
	name: string;
	original: number | null;
	change: Change;
	set: (v: Change) => void;
	disabled: boolean;
}) {
	const value = () => props.change ?? props.original;
	const modified = () => props.change !== null;
	const color = () =>
		value() === 7
			? 'text-emerald-600'
			: value() === 0
				? 'text-yellow-600'
				: value() === null
					? 'text-muted-foreground'
					: 'text-rose-600';
	return (
		<div
			class={cn(
				'flex flex-wrap items-center justify-between gap-2 rounded-md border bg-background p-3 transition-colors hover:bg-muted/30',
				modified() && 'border-blue-200 ring-2 ring-blue-500/20'
			)}
		>
			<div>
				<span class="text-sm font-medium">{props.name}</span>
				{modified() && <span class="ml-2 text-xs font-medium text-blue-600">已修改</span>}
				<div class={cn('mt-0.5 flex items-center gap-1.5 text-xs', color())}>
					<span class="size-1.5 rounded-full bg-current" />
					{statusText(value())}
				</div>
			</div>
			<div class="flex gap-1.5">
				{modified() && (
					<Button
						variant="ghost"
						size="sm"
						class="h-7 min-w-15 text-xs text-gray-600 hover:bg-gray-100"
						title="恢复到原始状态"
						disabled={props.disabled}
						onClick={() => props.set(null)}
					>
						重置
					</Button>
				)}
				<For each={[0, 7] as const}>
					{(v) => (
						<Button
							size="sm"
							variant={value() === v ? 'default' : 'outline'}
							disabled={props.disabled}
							class={cn(
								'h-7 min-w-15 text-xs',
								v === 0
									? value() === 0
										? 'border-yellow-600 bg-yellow-600 text-white hover:bg-yellow-700'
										: 'hover:border-yellow-400 hover:bg-yellow-50 hover:text-yellow-700'
									: value() === 7
										? 'border-emerald-600 bg-emerald-600 text-white hover:bg-emerald-700'
										: 'hover:border-emerald-400 hover:bg-emerald-50 hover:text-emerald-700'
							)}
							onClick={() => props.set(v === props.original ? null : v)}
						>
							{statusText(v)}
						</Button>
					)}
				</For>
			</div>
		</div>
	);
}
export function StatusEditor(props: {
	close: () => void;
	target: Batch | { data: VideoResponse; update: (v: VideoResponse) => void };
}) {
	const single = 'data' in props.target ? props.target : null;
	const batch = 'filters' in props.target ? props.target : null;
	const [busy, setBusy] = createSignal(false);
	// 当 Sheet 关闭时重置状态
	// 视频任务状态，默认都是 null（未选择）
	// 分页任务状态，默认都是 null（未选择）
	const [edits, setEdits] = createSignal<Record<string, Change[]>>({});
	const dirty = () => Object.values(edits()).some((list) => list.some((v) => v != null));
	function Tasks(p: { id: string; original?: number[]; names: string[] }) {
		function change(index: number, value: Change) {
			setEdits((prev) => {
				const list = [...(prev[p.id] ?? Array<Change>(5).fill(null))];
				list[index] = value;
				return { ...prev, [p.id]: list };
			});
		}
		return (
			<div class="space-y-3 p-4">
				<For each={p.names}>
					{(name, i) => (
						<Task
							name={name}
							original={p.original?.[i()] ?? null}
							change={edits()[p.id]?.[i()] ?? null}
							disabled={busy()}
							set={(v) => change(i(), v)}
						/>
					)}
				</For>
			</div>
		);
	}
	async function submit() {
		if (!dirty() || busy()) return;
		setBusy(true);
		// 添加视频更新
		const video_updates = changes(edits().video ?? []);
		try {
			if (single) {
				// 添加分页更新
				const page_updates = single.data.pages.flatMap((p) => {
					const updates = changes(edits()[p.id] ?? []);
					return updates.length ? [{ page_id: p.id, updates }] : [];
				});
				const result = await api.update(single.data.video.id, { video_updates, page_updates });
				if (!result.success) {
					toast.error('状态更新失败');
					return;
				}
				single.update({ video: result.video, pages: result.pages });
				toast.success('状态更新成功');
			} else if (batch) {
				// 获取筛选参数并合并
				const page_updates = changes(edits().pages ?? []);
				const result = await api.updateMany({
					...batch.filters,
					...(video_updates.length ? { video_updates } : {}),
					...(page_updates.length ? { page_updates } : {})
				});
				if (result.success) {
					toast.success('更新成功', {
						description: `已更新 ${result.updated_videos_count} 个视频和 ${result.updated_pages_count} 个分页`
					});
					batch.refresh();
				} else toast.info('没有视频被更新');
			}
			props.close();
		} catch (e) {
			report('更新失败', e);
		} finally {
			setBusy(false);
		}
	}
	return (
		<Modal
			title={single ? '编辑状态' : batch?.description.length ? '编辑筛选视频' : '编辑全部视频'}
			sheet="right"
			class="sm:max-w-3xl"
			close={props.close}
			busy={busy()}
			description={
				<>
					{single ? '自行' : '批量'}
					编辑视频和分页的下载状态。可将任意子任务状态修改为“未开始”或“已完成”。
					{batch && <Scope batch={batch} />}
					<div class="leading-relaxed text-orange-600">
						⚠️ 仅当分页下载状态不是“已完成”时，程序才会尝试执行分页下载。
					</div>
				</>
			}
		>
			<div class="min-h-0 flex-1 space-y-6 overflow-y-auto px-6 py-2">
				{/* 视频状态编辑 */}
				<section>
					<h3 class="mb-4 font-medium">视频状态</h3>
					<div class="rounded-lg border bg-card">
						<Tasks names={videoTasks} id="video" original={single?.data.video.download_status} />
					</div>
				</section>
				{/* 分页状态编辑 */}
				{(batch || !!single?.data.pages.length) && (
					<section>
						<h3 class="mb-4 font-medium">分页状态</h3>
						{batch ? (
							<div class="rounded-lg border bg-card">
								<Tasks names={pageTasks} id="pages" />
							</div>
						) : (
							<div class="space-y-4">
								<For each={single?.data.pages}>
									{(p) => (
										<div class="rounded-lg border bg-card">
											<h4 class="border-b bg-muted/30 px-4 py-3 text-sm font-medium">
												P{p.pid}: {p.name}
											</h4>
											<Tasks names={pageTasks} id={String(p.id)} original={p.download_status} />
										</div>
									)}
								</For>
							</div>
						)}
					</section>
				)}
			</div>
			<div class="sheet-footer">
				<Button
					class="flex-1"
					variant="outline"
					disabled={!dirty() || busy()}
					onClick={() => setEdits({})}
				>
					重置所有状态
				</Button>
				<Button class="flex-1" disabled={busy() || !dirty()} onClick={submit}>
					{busy() ? '提交中...' : '提交更改'}
				</Button>
			</div>
		</Modal>
	);
}
