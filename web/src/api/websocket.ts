import type { SysInfo, TaskStatus } from './types';
import { toast } from 'solid-sonner';

// 支持的事件类型
// 服务器事件响应格式
interface Events {
	logs: string;
	tasks: TaskStatus;
	sysInfo: SysInfo;
}
type Topic = keyof Events;
// 客户端事件请求格式
type ClientEvent = { subscribe: Topic } | { unsubscribe: Topic };
// 回调函数类型定义
type Subscriptions = { [K in Topic]: Set<(message: Events[K]) => void> };

export class Realtime {
	private readonly listeners: Subscriptions = {
		logs: new Set(),
		tasks: new Set(),
		sysInfo: new Set()
	};
	private socket?: WebSocket;
	private retryTimer?: ReturnType<typeof setTimeout>;
	private attempts = 0;
	private credential = '';

	subscribe<K extends Topic>(token: string, topic: K, callback: (message: Events[K]) => void) {
		if (this.credential !== token) {
			this.disconnect();
			this.credential = token;
		}
		const list: Set<(message: Events[K]) => void> = this.listeners[topic];
		list.add(callback);
		if (list.size === 1) this.send({ subscribe: topic });
		if (!this.socket && !this.retryTimer) this.connect();
		return () => {
			if (!list.delete(callback) || list.size) return;
			// 取消订阅事件
			this.send({ unsubscribe: topic });
			if (!this.active().length) this.disconnect();
		};
	}
	private active() {
		return (Object.keys(this.listeners) as Topic[]).filter((k) => this.listeners[k].size);
	}
	// 连接 WebSocket
	private connect() {
		if (!this.credential || !this.active().length) return;
		try {
			const protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
			// 使用 base64URL no padding 编码 token 以避免特殊字符问题
			const encoded = btoa(this.credential)
				.replace(/\+/g, '-')
				.replace(/\//g, '_')
				.replace(/=+$/, '');
			const socket = new WebSocket(`${protocol}//${location.host}/api/ws`, encoded);
			this.socket = socket;
			socket.onopen = () => {
				if (this.socket !== socket) return;
				this.attempts = 0;
				for (const topic of this.active()) this.send({ subscribe: topic });
			};
			socket.onmessage = (event) => {
				if (this.socket !== socket) return;
				try {
					const { logs, tasks, sysInfo }: Partial<Events> = JSON.parse(event.data);
					if (typeof logs === 'string') this.listeners.logs.forEach((fn) => fn(logs));
					if (tasks) this.listeners.tasks.forEach((fn) => fn(tasks));
					if (sysInfo) this.listeners.sysInfo.forEach((fn) => fn(sysInfo));
				} catch {
					toast.error('解析 WebSocket 消息失败', { id: 'ws-message' });
				}
			};
			socket.onclose = () => {
				if (socket === this.socket) {
					this.socket = undefined;
					this.retry();
				}
			};
		} catch {
			this.retry();
		}
	}
	private send(message: ClientEvent) {
		if (this.socket?.readyState === WebSocket.OPEN) this.socket.send(JSON.stringify(message));
	}
	private retry() {
		if (this.attempts >= 5) {
			toast.error('WebSocket 连接失败，请刷新页面重试', { id: 'ws' });
			return;
		}
		this.retryTimer = setTimeout(
			() => {
				this.retryTimer = undefined;
				this.connect();
			},
			1000 * 2 ** this.attempts++
		);
	}
	disconnect() {
		const socket = this.socket;
		this.socket = undefined;
		socket?.close();
		clearTimeout(this.retryTimer);
		this.retryTimer = undefined;
		this.attempts = 0;
		this.credential = '';
		for (const topic of this.active()) this.listeners[topic].clear();
	}
}
export const realtime = new Realtime();
