import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { Realtime } from '~/api/websocket';
vi.mock('solid-sonner', () => ({ toast: { error: vi.fn() } }));
class Socket {
	static OPEN = 1;
	static connections: Socket[] = [];
	readyState = 0;
	onopen?: () => void;
	onmessage?: (e: { data: string }) => void;
	onclose?: () => void;
	send = vi.fn();
	constructor(
		readonly url: string,
		readonly protocol: string
	) {
		Socket.connections.push(this);
	}
	open() {
		this.readyState = 1;
		this.onopen?.();
	}
	close() {
		this.readyState = 3;
		this.onclose?.();
	}
}
beforeEach(() => {
	Socket.connections = [];
	vi.useFakeTimers();
	vi.stubGlobal('WebSocket', Socket);
	vi.stubGlobal('location', { host: 'localhost', protocol: 'https:' });
});
afterEach(() => {
	vi.unstubAllGlobals();
	vi.useRealTimers();
});
it('连接期间取消、共享订阅、重连和主动退出', () => {
	const manager = new Realtime();
	const receive = vi.fn();
	const stop = manager.subscribe('example', 'logs', receive);
	const second = manager.subscribe('example', 'logs', vi.fn());
	const stopTask = manager.subscribe('example', 'tasks', vi.fn());
	stopTask();
	const socket = Socket.connections[0];
	expect(socket.url).toBe('wss://localhost/api/ws');
	expect(socket.protocol).toBe('ZXhhbXBsZQ');
	socket.open();
	expect(socket.send.mock.calls).toEqual([['{"subscribe":"logs"}']]);
	socket.onmessage?.({ data: '{"logs":"example"}' });
	expect(receive).toHaveBeenCalledWith('example');
	stop();
	expect(socket.send).toHaveBeenCalledTimes(1);
	socket.close();
	vi.advanceTimersByTime(1000);
	const next = Socket.connections[1];
	next.open();
	expect(next.send).toHaveBeenCalledWith('{"subscribe":"logs"}');
	second();
	expect(next.send).toHaveBeenCalledWith('{"unsubscribe":"logs"}');
	vi.runAllTimers();
	expect(Socket.connections).toHaveLength(2);
});
it('旧连接关闭不能重启，重连不超过五次', () => {
	const manager = new Realtime();
	manager.subscribe('example', 'logs', vi.fn());
	manager.disconnect();
	Socket.connections[0].onclose?.();
	vi.runAllTimers();
	expect(Socket.connections).toHaveLength(1);
	manager.subscribe('sample', 'tasks', vi.fn());
	for (let i = 0; i < 7; i++) {
		Socket.connections.at(-1)?.close();
		vi.runAllTimers();
	}
	expect(Socket.connections).toHaveLength(7);
	manager.disconnect();
});
