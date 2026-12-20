import { SourceIcon } from '~/components/shared/SourceIcon';
import { createSignal, For, Show, onSettled } from 'solid-js';
import type { JSX } from '@solidjs/web';
import HardDrive from '@lucide/solid/icons/hard-drive';
import Database from '@lucide/solid/icons/database';
import Video from '@lucide/solid/icons/video';
import CloudDownload from '@lucide/solid/icons/cloud-download';
import Download from '@lucide/solid/icons/download';
import Play from '@lucide/solid/icons/play';
import Check from '@lucide/solid/icons/circle-check-big';
import Calendar from '@lucide/solid/icons/calendar';
import Cpu from '@lucide/solid/icons/cpu';
import Memory from '@lucide/solid/icons/memory-stick';
import { toast } from 'solid-sonner';
import { api } from '~/api';
import { authToken, report } from '~/api/client';
import { realtime } from '~/api/websocket';
import type { SysInfo, TaskStatus } from '~/api/types';
import { createRequest } from '~/lib/request';
import { sources } from '~/lib/sources';
import { formatDateTime } from '~/lib/utils';
import { Badge, Button, Card, CardContent, CardHeader } from '~/components/ui/controls';
import { LoadState } from '~/components/shared/LoadState';
import { RecentChart, UsageChart, formatBytes, formatCpu } from '~/components/charts/Chart';
function Panel(props: { title: string; icon: JSX.Element; children: JSX.Element; wide?: boolean }) {
	return (
		<Card class={props.wide ? 'overflow-hidden md:col-span-2' : 'overflow-hidden'}>
			<CardHeader class="flex flex-row items-center justify-between space-y-0 pb-2">
				<div class="text-sm font-medium">{props.title}</div>
				<div class="text-muted-foreground [&>svg]:size-4">{props.icon}</div>
			</CardHeader>
			<CardContent>{props.children}</CardContent>
		</Card>
	);
}
function Task(props: { status: TaskStatus }) {
	const [pending, setPending] = createSignal(false);
	async function trigger() {
		setPending(true);
		try {
			await api.trigger();
			toast.success('已触发下载任务', { description: '任务将立即开始执行' });
		} catch (e) {
			report('触发下载任务失败', e);
		} finally {
			setPending(false);
		}
	}
	const times = [
		['开始运行', Play, 'last_run'],
		['运行结束', Check, 'last_finish'],
		['下次运行', Calendar, 'next_run']
	] as const;
	return (
		<>
			<div class="grid gap-6">
				<div class="mb-4 flex items-center justify-between text-sm">
					<span>当前任务状态</span>
					<Badge variant={props.status.is_running ? 'default' : 'outline'}>
						{props.status.is_running ? '运行中' : '未运行'}
					</Badge>
				</div>
				<For each={times}>
					{([label, Icon, key]) => (
						<div class="flex flex-wrap items-center justify-between gap-x-2 text-sm">
							<span class="flex items-center gap-2">
								<Icon class="size-4 text-muted-foreground" />
								{label}
							</span>
							<span class="text-muted-foreground">{formatDateTime(props.status[key])}</span>
						</div>
					)}
				</For>
			</div>
			<div class="mt-6 border-t pt-4">
				<Button
					class="w-full"
					size="sm"
					disabled={pending() || props.status.is_running}
					onClick={trigger}
				>
					<Download />
					{pending() ? '触发中...' : props.status.is_running ? '任务运行中' : '立即执行下载任务'}
				</Button>
			</div>
		</>
	);
}
export default function Dashboard() {
	const stats = createRequest(
		() => null,
		(_, signal) => api.dashboard(signal)
	);
	const [history, setHistory] = createSignal<SysInfo[]>([]);
	const [task, setTask] = createSignal<TaskStatus>();
	const info = () => history().at(-1);
	onSettled(() => {
		const token = authToken()!;
		const stopInfo = realtime.subscribe(token, 'sysInfo', (data) =>
			setHistory((prev) => [...prev.slice(-14), data])
		);
		// 订阅任务状态
		const stopTask = realtime.subscribe(token, 'tasks', (data) => setTask(data));
		return () => {
			stopInfo();
			stopTask();
		};
	});
	const disk = () => {
		const v = info();
		return v?.total_disk ? (1 - v.available_disk / v.total_disk) * 100 : 0;
	};

	return (
		<LoadState request={stats}>
			<Show when={stats.data()} keyed>
				{(data) => (
					<div class="space-y-6">
						<div class="grid gap-4 md:grid-cols-3">
							<Panel title="存储空间" icon={<HardDrive />}>
								<Show
									when={info()}
									fallback={<div class="text-sm text-muted-foreground">加载中...</div>}
								>
									{(sys) => (
										<div class="space-y-2">
											<div class="flex flex-wrap items-center justify-between">
												<div class="text-2xl font-bold">
													{formatBytes(sys().available_disk)} 可用
												</div>
												<div class="text-sm text-muted-foreground">
													共 {formatBytes(sys().total_disk)}
												</div>
											</div>
											<div class="h-2 overflow-hidden rounded-full bg-primary/20">
												<div
													class="h-full bg-primary transition-all"
													style={{ width: `${disk()}%` }}
												/>
											</div>
											<div class="hint">已使用 {disk().toFixed(1)}% 的存储空间</div>
										</div>
									)}
								</Show>
							</Panel>
							<Panel wide title="当前监听" icon={<Database />}>
								<div class="grid grid-cols-2 gap-4">
									<For each={sources}>
										{(src, i) => (
											<div class="flex items-center justify-between gap-1 text-sm">
												<span class="flex items-center gap-2">
													<SourceIcon
														type={src.type}
														class="size-4 shrink-0 text-muted-foreground"
													/>
													{i() === 2 ? '投稿' : src.title}
												</span>
												<Badge variant="outline">
													{
														[
															data.enabled_favorites,
															data.enabled_collections,
															data.enabled_submissions,
															data.enable_watch_later ? '启用' : '禁用'
														][i()]
													}
												</Badge>
											</div>
										)}
									</For>
								</div>
							</Panel>
						</div>
						<div class="grid gap-4 md:grid-cols-3">
							<Panel title="最近入库" icon={<Video />} wide>
								<Show
									when={data.videos_by_day.length}
									fallback={<div class="empty h-[200px]">暂无视频统计数据</div>}
								>
									<div class="mb-4 flex justify-between text-sm">
										近七日新增视频
										<span class="font-medium">
											{data.videos_by_day.reduce((a, d) => a + d.cnt, 0)} 个
										</span>
									</div>
									<RecentChart days={data.videos_by_day} />
								</Show>
							</Panel>
							<Panel title="下载任务状态" icon={<CloudDownload />}>
								<Show
									when={task()}
									fallback={<div class="text-sm text-muted-foreground">加载中...</div>}
								>
									{(t) => <Task status={t()} />}
								</Show>
							</Panel>
						</div>
						{/* 第三行：系统监控 */}
						<div class="grid gap-4 md:grid-cols-2">
							{/* 内存使用情况 */}
							<For each={[true, false]}>
								{(memory) => (
									<Panel
										title={memory ? '内存使用情况' : 'CPU 使用情况'}
										icon={memory ? <Memory /> : <Cpu />}
									>
										<Show when={info()} fallback={<div class="empty h-[150px]">等待数据...</div>}>
											{(v) => (
												<>
													<div class="mb-4 flex justify-between gap-2 text-sm">
														{memory ? '当前内存使用' : '当前 CPU 使用率'}
														<span class="font-medium">
															{memory
																? `${formatBytes(v().used_memory)} / ${formatBytes(v().total_memory)}`
																: formatCpu(v().used_cpu)}
														</span>
													</div>
													<UsageChart memory={memory} history={history()} />
												</>
											)}
										</Show>
									</Panel>
								)}
							</For>
						</div>
					</div>
				)}
			</Show>
		</LoadState>
	);
}
