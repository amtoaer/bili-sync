import { createSignal, onSettled } from 'solid-js';
import Loader from '@lucide/solid/icons/loader-circle';
import Refresh from '@lucide/solid/icons/refresh-cw';
import { api } from '~/api';
import { Modal } from '~/components/ui/overlays';
import { Button } from '~/components/ui/controls';
import type { Credential } from '~/api/types';

// 常量配置
const QR_EXPIRE_TIME = 180; // 二维码有效期（秒）
const POLL_INTERVAL = 2000; // 轮询间隔（毫秒）
const COUNTDOWN_INTERVAL = 1000; // 倒计时更新间隔（毫秒）
const QR_SIZE = 256; // 二维码图片尺寸（像素）
const QR_MARGIN = 2; // 二维码边距
/**
 * 扫码登录组件
 *
 * 状态流转:
 * loading -> showing -> (success | expired | error)
 * success 会调用 onSuccess 回调，由父组件关闭弹窗，不需要内部做处理
 *
 * @prop onSuccess - 登录成功回调，接收完整的凭证对象
 */
export function QrLogin(props: { close: () => void; onSuccess: (v: Credential) => void }) {
	const [status, setStatus] = createSignal<'loading' | 'showing' | 'expired' | 'error'>('loading');
	const [url, setUrl] = createSignal(''); // 生成的二维码图片 Data URL
	const [count, setCount] = createSignal(0);
	const [scanned, setScanned] = createSignal(false); // 是否已扫描
	let controller: AbortController | undefined;
	let pollTimer: ReturnType<typeof setTimeout>;
	let countdown: ReturnType<typeof setInterval>;
	function stop() {
		controller?.abort();
		// 停止倒计时
		clearInterval(countdown);
		// 停止轮询
		clearTimeout(pollTimer);
	}
	function expire() {
		stop();
		setStatus('expired');
	}
	/**
	 * 生成二维码
	 * 1. 停止之前的轮询和倒计时（确保排他性）
	 * 2. 调用后端 API 获取二维码信息
	 * 3. 将 URL 转换为二维码图片
	 * 4. 开始轮询登录状态
	 */
	async function generate() {
		// 先停止之前的轮询和倒计时（排他性）
		stop();
		controller = new AbortController();
		const { signal } = controller;
		setStatus('loading');
		setScanned(false);
		try {
			const [qr, code] = await Promise.all([api.qr(signal), import('qrcode')]);
			// 将 URL 转换为二维码图片
			const image = await code.toDataURL(qr.url, { width: QR_SIZE, margin: QR_MARGIN });
			if (signal.aborted) return;
			setUrl(image);
			setStatus('showing');
			setCount(QR_EXPIRE_TIME);
			// 开始轮询和倒计时
			const expires = Date.now() + QR_EXPIRE_TIME * 1000;
			// 每秒减少倒计时，到期后自动停止轮询并标记为过期
			countdown = setInterval(() => {
				const seconds = Math.ceil((expires - Date.now()) / 1000);
				setCount(seconds);
				if (seconds <= 0) expire();
			}, COUNTDOWN_INTERVAL);
			// 轮询登录状态
			async function poll() {
				// 如果已经停止轮询，直接返回
				if (signal.aborted) return;
				try {
					const result = await api.poll(qr.qrcode_key, signal); // 用于轮询的认证 token
					// 再次检查是否还在轮询（防止在请求过程中状态改变）
					if (signal.aborted) return;
					if (result.status === 'success') {
						stop();
						props.onSuccess(result.credential);
						return;
					}
					if (result.status === 'expired') {
						expire();
						return;
					}
					setScanned(!!result.scanned);
				} catch {
					if (signal.aborted) return;
				}
				pollTimer = setTimeout(poll, POLL_INTERVAL);
			}
			pollTimer = setTimeout(poll, POLL_INTERVAL);
		} catch {
			if (!signal.aborted) setStatus('error');
		}
	}
	onSettled(() => {
		void generate();
		return stop;
	});
	return (
		<Modal
			title="扫码登录"
			description="使用哔哩哔哩 APP 扫描二维码登录"
			class="sm:max-w-md"
			close={() => {
				stop();
				props.close();
			}}
		>
			<div class="flex flex-col items-center gap-4 p-4 py-10">
				{/* 二维码容器 - 始终显示边框 */}
				<div class="rounded-lg border-2 bg-white p-3">
					<div class="flex size-48 items-center justify-center text-muted-foreground">
						{status() === 'loading' ? (
							<Loader class="size-8 animate-spin" />
						) : status() === 'showing' ? (
							<img class="size-48" src={url()} alt="登录二维码" />
						) : (
							<Refresh class="size-12" />
						)}
					</div>
				</div>
				{/* 状态提示文本 */}
				<div class="space-y-2 text-center text-sm text-muted-foreground">
					<div>
						{status() === 'loading'
							? '正在生成二维码...'
							: status() === 'error'
								? '生成二维码失败'
								: status() === 'expired'
									? '二维码已过期'
									: scanned()
										? '已扫描，请在手机上确认登录'
										: '请使用哔哩哔哩 APP 扫描二维码'}
					</div>
					{/* 倒计时 - 始终显示 */}
					<span class="text-xs">有效时间: </span>
					<span class="font-mono font-bold text-primary">
						{status() === 'showing'
							? `${Math.floor(count() / 60)}:${String(count() % 60).padStart(2, '0')}`
							: '-:--'}
					</span>
				</div>
				{/* 操作按钮 - 根据状态变化 */}
				<Button
					class="w-full"
					variant="outline"
					size="sm"
					disabled={status() === 'loading'}
					onClick={generate}
				>
					{status() === 'loading' ? (
						<>
							<Loader class="animate-spin" />
							加载中...
						</>
					) : (
						<>
							<Refresh />
							{status() === 'showing' ? '刷新二维码' : '重新获取二维码'}
						</>
					)}
				</Button>
			</div>
		</Modal>
	);
}
