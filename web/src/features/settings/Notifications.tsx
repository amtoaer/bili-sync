import { createSignal, For } from 'solid-js';
import { toast } from 'solid-sonner';
import { api } from '~/api';
import type { Notifier } from '~/api/types';
import { Badge, Button, Toggle } from '~/components/ui/controls';
import type { SettingsForm } from './form';

export function Notifications(props: { form: SettingsForm; edit: (index?: number) => void }) {
	// Notifier 管理相关
	const f = props.form;
	const items = () => f.values().notifiers;

	const [testing, test] = createSignal(false);
	async function ping(item: Notifier) {
		test(true);
		try {
			await api.testNotifier(item);
			toast.success('测试通知发送成功');
		} catch {
			toast.error('测试通知失败，请检查通知器配置和连接');
		} finally {
			test(false);
		}
	}
	return (
		<>
			<div class="space-y-4">
				<div class="flex flex-wrap items-center justify-between gap-2">
					<div>
						<h3 class="text-lg font-semibold">通知器管理</h3>
						<p class="text-sm text-muted-foreground">配置通知器，在下载任务出现错误时发送通知</p>
					</div>
					<Button onClick={() => props.edit()}>+ 添加通知器</Button>
				</div>
				<div class="space-y-3">
					<For
						each={items()}
						fallback={
							<div class="rounded-lg border-2 border-dashed py-12 text-center">
								<p class="text-muted-foreground">暂无通知器配置</p>
								<Button class="mt-4" variant="outline" onClick={() => props.edit()}>
									添加第一个通知器
								</Button>
							</div>
						}
					>
						{(item, i) => (
							<div class="flex flex-wrap items-center justify-between gap-3 rounded-lg border p-4">
								<div class="min-w-0 flex-1">
									<div class="flex flex-wrap items-center gap-2">
										<Badge variant="secondary">
											{{ telegram: 'Telegram', webhook: 'Webhook', smtp: 'SMTP' }[item.type]}
										</Badge>
										<span class="text-sm break-all text-muted-foreground">
											{item.type === 'telegram'
												? `Chat ID: ${item.chat_id}`
												: item.type === 'webhook'
													? item.url
													: `${item.host}:${item.port} → ${item.to}`}
										</span>
									</div>
									<For
										each={Object.entries(f.errors()).filter(([name]) =>
											name.startsWith(`notifiers.${i()}.`)
										)}
									>
										{([, err]) => <p class="text-xs text-destructive">{err}</p>}
									</For>
								</div>
								<div class="flex gap-2">
									<Button
										id={`notifier-${i()}`}
										size="sm"
										variant="outline"
										onClick={() => props.edit(i())}
									>
										编辑
									</Button>
									<Button
										size="sm"
										variant="secondary"
										disabled={testing()}
										onClick={() => ping(item)}
									>
										测试
									</Button>
									<Button
										size="sm"
										variant="destructive"
										onClick={() => void f.api.removeFieldValue('notifiers', i())}
									>
										删除
									</Button>
								</div>
							</div>
						)}
					</For>
				</div>
			</div>
			<hr />
			<div class="flex items-center justify-between gap-2 rounded-lg border p-4">
				<div class="space-y-1">
					<label class="label" for="ignore-common-errors">
						忽略常见错误
					</label>
					<p class="text-sm text-muted-foreground">
						接口偶发 -503 服务暂不可用或 -504
						服务调用超时，在通知器内容易刷屏，开启该选项以忽略此类错误通知
					</p>
				</div>
				<Toggle
					id="ignore-common-errors"
					checked={f.values().ignore_common_errors}
					onChange={(v) => f.api.setFieldValue('ignore_common_errors', v)}
				/>
			</div>
		</>
	);
}
