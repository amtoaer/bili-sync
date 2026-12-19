import { createSignal, For } from 'solid-js';
import * as v from 'valibot';
import type { Notifier, SmtpNotifier } from '~/api/types';
import { Button, Input, Password } from '~/components/ui/controls';
import { Modal } from '~/components/ui/overlays';
import { notifierSchema, headerError } from './schema';
export function NotifierDialog(props: {
	value?: Notifier;
	close: () => void;
	save: (v: Notifier) => void;
}) {
	// 初始化表单
	const old = props.value;
	const [type, setType] = createSignal<Notifier['type']>(old?.type ?? 'telegram');
	const [telegram, bot] = createSignal(
		old?.type === 'telegram'
			? old
			: { type: 'telegram' as const, bot_token: '', chat_id: '', skip_image: false }
	);
	const [webhook, web] = createSignal(
		old?.type === 'webhook'
			? old
			: { type: 'webhook' as const, url: '', template: '', headers: null }
	);
	const [headers, update] = createSignal(
		Object.entries(old?.type === 'webhook' ? (old.headers ?? {}) : {}).map(([key, value]) => ({
			key,
			value
		}))
	);
	const [smtp, email] = createSignal<SmtpNotifier>(
		old?.type === 'smtp'
			? old
			: {
					type: 'smtp',
					host: '',
					port: 465,
					encryption: 'tls',
					username: '',
					password: '',
					from: '',
					to: ''
				}
	);
	const [error, setError] = createSignal('');
	function submit() {
		let item: Notifier;
		if (type() === 'webhook') {
			const problem = headerError(headers());
			if (problem) {
				setError(problem);
				return;
			}
			const entries = headers()
				.filter((h) => h.key.trim())
				.map((h) => [h.key.trim(), h.value.trim()]);
			item = {
				type: 'webhook',
				url: webhook().url.trim(),
				template: webhook().template?.trim() || null,
				headers: entries.length ? Object.fromEntries(entries) : null
			};
		} else if (type() === 'telegram')
			item = {
				...telegram(),
				bot_token: telegram().bot_token.trim(),
				chat_id: telegram().chat_id.trim()
			};
		else
			item = {
				...smtp(),
				host: smtp().host.trim(),
				username: smtp().username.trim(),
				from: smtp().from.trim(),
				to: smtp().to.trim()
			};
		const result = v.safeParse(notifierSchema, item);
		if (!result.success) {
			setError(result.issues[0].message);
			return;
		}
		props.save(item);
	}
	const smtpFields = [
		['username', '用户名（可选）', 'SMTP 登录用户名'],
		['password', '密码／授权码（可选）', '密码或邮箱授权码'],
		['from', '发件人', 'sender@example.com'],
		['to', '收件人', 'recipient@example.com']
	] as const;
	return (
		<Modal
			title={old ? '编辑通知器' : '添加通知器'}
			description="配置通知器类型和参数"
			close={props.close}
		>
			<div class="space-y-4 py-4">
				<div class="space-y-2">
					<label class="label" for="notifier-type">
						通知器类型
					</label>
					<select
						id="notifier-type"
						class="form-control"
						value={type()}
						onChange={(e) => {
							setError('');
							setType(e.currentTarget.value as Notifier['type']);
						}}
					>
						<option value="telegram">Telegram Bot</option>
						<option value="webhook">Webhook</option>
						<option value="smtp">SMTP 邮件</option>
					</select>
				</div>
				{type() === 'telegram' && (
					<>
						<div class="space-y-2">
							<label class="label" for="bot-token">
								Bot Token
							</label>
							<Password
								id="bot-token"
								value={telegram().bot_token}
								onInput={(e) => bot({ ...telegram(), bot_token: e.currentTarget.value })}
							/>
							<p class="hint">从 @BotFather 获取的 Bot Token</p>
						</div>
						<div class="space-y-2">
							<label class="label" for="chat-id">
								Chat ID
							</label>
							<Input
								id="chat-id"
								placeholder="-1001234567890"
								value={telegram().chat_id}
								onInput={(e) => bot({ ...telegram(), chat_id: e.currentTarget.value })}
							/>
							<p class="hint">目标聊天室的 ID（个人用户、群组或频道）</p>
						</div>
						<label class="label font-normal">
							<input
								type="checkbox"
								checked={telegram().skip_image}
								onChange={(e) => bot({ ...telegram(), skip_image: e.currentTarget.checked })}
							/>
							仅发送文字
						</label>
					</>
				)}
				{type() === 'webhook' && (
					<>
						<div class="space-y-2">
							<label class="label" for="webhook-url">
								Webhook URL
							</label>
							<Input
								id="webhook-url"
								placeholder="请输入 Webhook 地址"
								value={webhook().url}
								onInput={(e) => web({ ...webhook(), url: e.currentTarget.value })}
							/>
						</div>
						<div class="space-y-2">
							<label class="label" for="webhook-template">
								模板（可选）
							</label>
							<textarea
								id="webhook-template"
								class="form-control min-h-30 font-normal"
								value={webhook().template ?? ''}
								placeholder={'{"text": "{{{message}}}"}'}
								onInput={(e) => web({ ...webhook(), template: e.currentTarget.value })}
							/>
							<p class="hint">
								用于渲染 Webhook 的 Handlebars 模板。如果不填写，将使用默认模板。
								<br />
								可用变量：<code>message</code>（通知内容）、<code>image_url</code>
								（封面图片地址，无图时为 null）
							</p>
						</div>
						<div class="space-y-2">
							<div class="flex items-center justify-between">
								<span class="label">自定义请求头（可选）</span>
								<Button
									variant="ghost"
									size="sm"
									onClick={() => update((prev) => [...prev, { key: '', value: '' }])}
								>
									+ 添加请求头
								</Button>
							</div>
							<For each={headers()} keyed={false}>
								{(row, i) => (
									<div class="flex items-center gap-2">
										<For each={['key', 'value'] as const}>
											{(key) => (
												<Input
													placeholder={
														key === 'key' ? 'Header 名称（例如 Authorization）' : 'Header 值'
													}
													type={
														key === 'value' && row().key.toLowerCase() === 'authorization'
															? 'password'
															: 'text'
													}
													value={row()[key]}
													onInput={(e) => {
														const text = e.currentTarget.value;
														update((prev) =>
															prev.map((r, j) => (i === j ? { ...r, [key]: text } : r))
														);
													}}
												/>
											)}
										</For>
										<Button
											aria-label="删除请求头"
											variant="ghost"
											size="sm"
											onClick={() => update((prev) => prev.filter((_, j) => i !== j))}
										>
											×
										</Button>
									</div>
								)}
							</For>
							<p class="hint">添加自定义请求头，例如：Authorization: Bearer your_token</p>
						</div>
					</>
				)}
				{type() === 'smtp' && (
					<>
						<div class="space-y-2">
							<label class="label" for="smtp-host">
								SMTP 服务器
							</label>
							<Input
								id="smtp-host"
								placeholder="smtp.example.com"
								value={smtp().host}
								onInput={(e) => email({ ...smtp(), host: e.currentTarget.value })}
							/>
						</div>
						<div class="grid grid-cols-2 gap-4">
							<div class="space-y-2">
								<label class="label" for="encryption">
									加密方式
								</label>
								<select
									class="form-control"
									id="encryption"
									value={smtp().encryption}
									onChange={(e) =>
										email({
											...smtp(),
											encryption: e.currentTarget.value as SmtpNotifier['encryption']
										})
									}
								>
									<option value="tls">TLS</option>
									<option value="starttls">STARTTLS</option>
									<option value="none">无加密</option>
								</select>
							</div>
							<div class="space-y-2">
								<label class="label" for="smtp-port">
									端口
								</label>
								<Input
									type="number"
									id="smtp-port"
									value={smtp().port}
									onInput={(e) => email({ ...smtp(), port: e.currentTarget.valueAsNumber })}
								/>
							</div>
						</div>
						<For each={smtpFields}>
							{([key, title, placeholder]) => (
								<div class="space-y-2">
									<label class="label" for={'smtp-' + key}>
										{title}
									</label>
									{key === 'password' ? (
										<>
											<Password
												id="smtp-password"
												placeholder={placeholder}
												value={smtp().password}
												onInput={(e) => email({ ...smtp(), password: e.currentTarget.value })}
											/>
											<p class="hint">无需认证时，用户名和密码都留空。</p>
										</>
									) : (
										<Input
											id={'smtp-' + key}
											placeholder={placeholder}
											value={smtp()[key]}
											onInput={(e) => email({ ...smtp(), [key]: e.currentTarget.value })}
										/>
									)}
								</div>
							)}
						</For>
					</>
				)}
				{error() && (
					<p role="alert" class="text-sm text-destructive">
						{error()}
					</p>
				)}
			</div>
			<div class="panel-footer">
				<Button variant="outline" onClick={props.close}>
					取消
				</Button>
				<Button onClick={submit}>确认</Button>
			</div>
		</Modal>
	);
}
