import { createSignal, For, onCleanup, onSettled, Show, untrack } from 'solid-js';
import { useBeforeLeave, useLocation, useNavigate } from '@solidjs/router';
import { toast } from 'solid-sonner';
import Qr from '@lucide/solid/icons/qr-code';
import { api } from '~/api';
import { ApiError, authToken, rememberToken, logout } from '~/api/client';
import type { Config, Credential, Notifier } from '~/api/types';
import { Button, Password } from '~/components/ui/controls';
import { Confirm } from '~/components/ui/overlays';
import { Sections, Section } from '~/components/ui/tabs';
import type { NavigationState } from '~/app/Layout';
import { Basic, Advanced, Danmaku } from './General';
import { Processing } from './Processing';
import { Field } from './Fields';
import { NotifierDialog } from './NotifierDialog';
import { Notifications } from './Notifications';
import { createSettingsForm } from './form';
import { QrLogin } from './QrLogin';
import { draft, sections, serialize, tokenValid, type Draft } from './schema';
import { mergeDraft } from './merge';

const credentials = [
	['sessdata', 'SESSDATA'],
	['bili_jct', 'bili_jct'],
	['buvid3', 'buvid3'],
	['dedeuserid', 'dedeuserid'],
	['ac_time_value', 'ac_time_value']
] as const;
function Editor(props: { config: Config; exit: () => void }) {
	const [base, setBase] = createSignal(props.config);
	const [edit, setEdit] = createSignal<{ index?: number; value?: Notifier }>();
	// QR 登录 Dialog 相关
	const [qr, openQr] = createSignal(false);
	const [conflict, setConflict] = createSignal<{
		latest: Config;
		merged: Draft;
		fields: string[];
	}>();
	const [saveError, setSaveError] = createSignal('');
	const [confirmLeave, ask] = createSignal<{ leave: () => void }>();
	const form = createSettingsForm(props.config, save);
	let alive = true;
	onCleanup(() => {
		alive = false;
	});
	function protect(leave: () => void) {
		if (form.busy()) return;
		if (form.dirty()) ask({ leave });
		else leave();
	}
	useBeforeLeave((e) => {
		if (!form.dirty() && !form.busy()) return;
		e.preventDefault();
		protect(() => e.retry(true));
	});
	onSettled(() => {
		const warn = (e: BeforeUnloadEvent) => {
			if (form.dirty() || form.busy()) e.preventDefault();
		};
		window.addEventListener('beforeunload', warn);
		return () => window.removeEventListener('beforeunload', warn);
	});
	function accept(config: Config, edited?: Draft) {
		// 更新输入框显示
		setBase(config);
		form.reset(draft(config), edited);
		setSaveError('');
		setConflict(undefined);
	}
	async function save(value: Draft) {
		setSaveError('');
		try {
			const saved = await api.save(serialize(value, base()));
			if (!alive) return;
			if (saved.auth_token !== base().auth_token) {
				props.exit();
				toast.success('配置已保存，请使用新 Token 重新认证');
				return;
			}
			accept(saved);
			toast.success('配置已保存');
		} catch (e) {
			if (!alive) return;
			if (e instanceof ApiError && e.message.includes('配置版本不匹配')) {
				try {
					const latest = await api.config();
					const merged = mergeDraft(form.initial(), value, draft(latest));
					setConflict({ latest, merged: merged.value, fields: merged.conflicts });
					return;
				} catch {
					setSaveError('配置版本不匹配，无法获取最新配置，请稍后重试');
					return;
				}
			}
			const description =
				e instanceof ApiError && e.message.startsWith('- ')
					? e.message
					: '请检查配置或网络连接后重试';
			setSaveError(description);
			toast.error('保存配置失败', { description });
		}
	}
	function handleQrLoginSuccess(credential: Credential) {
		const dirty = form.dirty();
		// 自动填充凭证到 formData
		form.api.setFieldValue('credential', credential);
		// 关闭弹窗
		openQr(false);
		if (dirty) {
			toast.info('扫码登录成功，已填充凭据。另有未保存修改，请手动保存配置');
			return;
		}
		toast.success('扫码登录成功，已填充凭据');
		// 自动保存配置
		form.submit();
	}
	return (
		<>
			{/* 前端认证状态栏 */}
			<AuthStatus authenticated exit={() => protect(props.exit)} busy={form.busy()} />
			{/* 应用配置 */}
			<form
				novalidate
				onSubmit={(e) => {
					e.preventDefault();
					form.submit();
				}}
			>
				<fieldset class="min-w-0" disabled={form.busy()}>
					<Sections items={sections} current={form.tab()} change={form.select} errors={form.count}>
						{/* 基本设置 */}
						<Section value="basic">
							<Basic form={form} />
						</Section>
						{/* B站认证 */}
						<Section value="auth">
							<div class="flex flex-wrap items-center justify-between gap-2">
								<div class="space-y-1">
									<div class="font-semibold">快速登录</div>
									<p class="text-sm text-muted-foreground">
										使用哔哩哔哩 APP 扫码登录，自动填充凭据
									</p>
								</div>
								<Button onClick={() => openQr(true)}>
									<Qr class="mr-2" />
									扫码登录
								</Button>
							</div>
							<hr />
							{/* 原有的手动输入 Cookie 表单 */}
							<div class="space-y-4">
								<For each={credentials}>
									{([key, label]) => (
										<Field
											form={form}
											path={`credential.${key}`}
											label={label}
											secret
											placeholder={'请输入' + label}
											value={form.values().credential[key]}
											set={(v) => form.api.setFieldValue(`credential.${key}`, v)}
										/>
									)}
								</For>
							</div>
						</Section>
						{/* 过滤规则 */}
						<Section value="filter">
							<Processing form={form} />
						</Section>
						{/* 弹幕设置 */}
						<Section value="danmaku">
							<Danmaku form={form} />
						</Section>
						{/* 通知设置 */}
						<Section value="notifiers">
							<Notifications
								form={form}
								edit={(index) =>
									setEdit({
										index,
										value: index === undefined ? undefined : form.values().notifiers[index]
									})
								}
							/>
						</Section>
						{/* 高级设置 */}
						<Section value="advanced">
							<Advanced form={form} />
						</Section>
					</Sections>
					<div class="mt-6 flex flex-wrap items-center justify-end gap-3 pt-6">
						<Show when={saveError()}>
							<p role="alert" class="text-sm whitespace-pre-line text-destructive">
								{saveError()}
							</p>
						</Show>
						<Button type="submit" size="lg" disabled={form.busy()}>
							{form.busy() ? '保存中...' : '保存配置'}
						</Button>
					</div>
				</fieldset>
			</form>
			<Show when={edit()} keyed>
				{(draft) => (
					<NotifierDialog
						value={draft.value}
						close={() => setEdit(undefined)}
						save={(item) => {
							if (draft.index === undefined) form.api.pushFieldValue('notifiers', item);
							else form.api.setFieldValue(`notifiers[${draft.index}]`, item);
							setEdit(undefined);
						}}
					/>
				)}
			</Show>
			{/* QR 登录弹窗 */}
			{qr() && <QrLogin close={() => openQr(false)} onSuccess={handleQrLoginSuccess} />}
			<Show when={confirmLeave()} keyed>
				{(pending) => (
					<Confirm
						title="放弃未保存的修改？"
						action="放弃修改"
						close={() => ask(undefined)}
						onConfirm={() => {
							ask(undefined);
							pending.leave();
						}}
					>
						当前修改尚未保存，离开后将丢失。
					</Confirm>
				)}
			</Show>
			<Show when={conflict()} keyed>
				{(c) => (
					<Confirm
						title="配置版本不匹配"
						close={() => setConflict(undefined)}
						action="保留无冲突修改"
						onConfirm={() => accept(c.latest, c.merged)}
					>
						服务器上的配置已更新。合并后请核对并重新保存，取消可保留当前草稿。
						{c.fields.length > 0 && (
							<p class="my-2 text-destructive">冲突字段会使用服务器的值：{c.fields.join('、')}</p>
						)}
						<Button class="mt-3" variant="outline" onClick={() => accept(c.latest)}>
							放弃草稿，加载最新配置
						</Button>
					</Confirm>
				)}
			</Show>
		</>
	);
}
function AuthStatus(
	props:
		| { authenticated: true; exit: () => void; busy: boolean }
		| { authenticated: false; login: (v: string) => void; busy: boolean }
) {
	const [frontendToken, setFrontendToken] = createSignal(''); // 前端认证token
	return (
		<div class="rounded-lg border bg-card p-4">
			<div class="flex flex-wrap items-center justify-between gap-3">
				<div class="space-y-1">
					<h2 class="font-semibold">前端认证状态</h2>
					<p class="text-sm text-muted-foreground">
						{props.authenticated ? '已认证 - 可以正常加载数据' : '未认证 - 请输入 Token 进行鉴权'}
					</p>
				</div>
				{props.authenticated ? (
					<div class="flex items-center gap-3">
						<div class="flex items-center gap-2 text-sm text-emerald-600">
							<div class="size-2 rounded-full bg-emerald-500" />
							已认证
						</div>
						<Button variant="outline" size="sm" disabled={props.busy} onClick={props.exit}>
							退出认证
						</Button>
					</div>
				) : (
					<form
						class="flex min-w-0 gap-3"
						onSubmit={(e) => {
							e.preventDefault();
							if (!props.authenticated) props.login(frontendToken().trim());
						}}
					>
						<Password
							placeholder="输入认证Token"
							aria-label="输入认证Token"
							value={frontendToken()}
							onInput={(e) => setFrontendToken(e.currentTarget.value)}
						/>
						<Button type="submit" disabled={!frontendToken().trim() || props.busy}>
							认证
						</Button>
					</form>
				)}
			</div>
		</div>
	);
}
export default function Settings() {
	const [config, setConfig] = createSignal<Config>();
	const [pending, setPending] = createSignal(!!untrack(authToken));
	const [error, setError] = createSignal('');
	const navigate = useNavigate();
	const location = useLocation<NavigationState>();
	const controller = new AbortController();
	onCleanup(() => controller.abort());
	function exit() {
		setConfig(undefined);
		logout();
		setError('');
	}
	async function login(candidate?: string) {
		if (candidate !== undefined && !tokenValid(candidate)) {
			setError('请输入有效的前端认证Token');
			return;
		}
		setError('');
		setPending(true);
		try {
			const data = await api.config(controller.signal, candidate);
			if (controller.signal.aborted) return;
			if (candidate) {
				rememberToken(candidate);
				toast.success('前端认证成功');
			}
			setConfig(data);
			const back = location.state?.returnTo;
			if (
				candidate &&
				back &&
				/^\/(?:videos|video\/\d+|video-sources|me\/(?:favorites|uppers|collections)|logs)?(?:\?.*)?$/.test(
					back
				)
			)
				navigate(back, { replace: true });
		} catch (e) {
			if (!controller.signal.aborted)
				setError(
					e instanceof ApiError && e.status === 401
						? '认证失败，请检查Token是否正确'
						: '加载配置失败，请检查网络后重试'
				);
		} finally {
			setPending(false);
		}
	}
	onSettled(() => {
		if (authToken()) void login();
	});
	return (
		<div class="space-y-6">
			<Show
				when={authToken() ? config() : undefined}
				keyed
				fallback={
					<>
						<AuthStatus authenticated={false} login={login} busy={pending()} />
						<div class="empty">
							{pending() ? (
								'加载中...'
							) : error() ? (
								<p role="alert" class="text-destructive">
									{error()}
								</p>
							) : (
								'请先进行前端认证以加载配置'
							)}
						</div>
					</>
				}
			>
				{(initial) => <Editor config={initial} exit={exit} />}
			</Show>
		</div>
	);
}
