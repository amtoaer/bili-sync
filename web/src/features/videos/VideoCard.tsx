import { SourceIcon } from '~/components/shared/SourceIcon';
import { For, Show } from 'solid-js';
import type { JSX } from '@solidjs/web';
import User from '@lucide/solid/icons/user';
import { Card, CardContent, CardHeader, Badge } from '~/components/ui/controls';
import { Tooltip } from '~/components/ui/overlays';
import type { PageInfo, VideoInfo } from '~/api/types';
import { cn } from '~/lib/utils';
import { overall, pageTasks, videoTasks, statusText, type sourceLabel } from './model';

export function VideoCard(props: {
	video: VideoInfo;
	page?: PageInfo;
	source?: ReturnType<typeof sourceLabel>;
	list?: boolean;
	children?: JSX.Element;
}) {
	// 根据模式确定显示的标题和副标题
	const title = () => (props.page ? `P${props.page.pid}: ${props.page.name}` : props.video.name);
	const status = () => props.page?.download_status ?? props.video.download_status;
	const summary = () => overall(props.video, status());
	return (
		<Card
			class={cn(
				'border-border/50 transition-all hover:shadow-lg',
				props.list && 'group h-full hover:shadow-primary/5'
			)}
		>
			<CardHeader class="shrink-0 pb-1">
				<div class="flex min-w-0 items-start justify-between gap-3">
					<div
						class="line-clamp-2 min-w-0 flex-1 cursor-default text-sm leading-relaxed font-medium"
						title={title()}
					>
						{title()}
					</div>
					<Badge variant="secondary" class={cn('py-1', summary().style)}>
						{summary().text}
					</Badge>
				</div>
				<Show when={!props.page && props.video.upper_name}>
					<div class="mt-1.5 flex min-w-0 items-center gap-1 text-sm text-muted-foreground">
						<User class="size-3.5 shrink-0" />
						<span class="truncate" title={props.video.upper_name}>
							{props.video.upper_name}
						</span>
					</div>
				</Show>
				<Show when={props.source} keyed>
					{(source) => (
						<div class="mt-2 flex min-w-0 justify-end">
							<Badge variant="outline" class="max-w-full shrink px-1.5">
								<SourceIcon type={source.type} class="size-3.5 shrink-0" />
								<span class="truncate" title={source.name}>
									{source.name}
								</span>
							</Badge>
						</div>
					)}
				</Show>
			</CardHeader>
			<CardContent class={props.list ? 'flex min-w-0 flex-1 flex-col justify-end pb-3' : 'pb-4'}>
				<div class="space-y-3">
					{/* 进度条区域 */}
					<div class="space-y-2">
						{/* 进度信息 */}
						<div class="flex justify-between text-xs font-medium text-muted-foreground">
							<span>下载进度</span>
							<span>
								{status().filter((v) => v === 7).length}/{status().length}
							</span>
						</div>
						{/* 进度条 */}
						<div class="flex gap-0.5">
							<For each={status()} keyed={false}>
								{(value, i) => (
									<Tooltip
										label={`${(props.page ? pageTasks : videoTasks)[i]}: ${statusText(value())}`}
										class="flex-1 cursor-help"
									>
										<div
											class={cn(
												'h-1.5 w-full rounded-full transition-all',
												value() === 7
													? 'bg-emerald-500'
													: value() === 0
														? 'bg-yellow-500'
														: 'bg-rose-500'
											)}
										/>
									</Tooltip>
								)}
							</For>
						</div>
					</div>
					{props.children}
				</div>
			</CardContent>
		</Card>
	);
}
