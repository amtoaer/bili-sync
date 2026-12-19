import { createSignal, untrack } from 'solid-js';
import { toast } from 'solid-sonner';
import type { ApiResponse } from './types';
import { realtime } from './websocket';

// API 基础配置
const API_BASE_URL = '/api';
const [token, setToken] = createSignal(localStorage.getItem('authToken'));
export const authToken = token;

// 设置认证 token
export function rememberToken(value: string) {
	if (token() !== value) realtime.disconnect();
	localStorage.setItem('authToken', value);
	setToken(value);
}
// 清除认证 token
export function logout() {
	localStorage.removeItem('authToken');
	setToken(null);
	// 断开 WebSocket 连接，因为 token 已经无效
	realtime.disconnect();
}
export class ApiError extends Error {
	constructor(
		message: string,
		readonly status: number
	) {
		super(message);
	}
}
export function messageOf(error: unknown) {
	return error instanceof ApiError ? error.message : '请求失败，请检查网络或稍后重试';
}
export function report(title: string, error: unknown) {
	if (error instanceof ApiError && error.status === 401) return;
	toast.error(title, { description: messageOf(error) });
}
interface Options {
	method?: 'GET' | 'POST' | 'PUT' | 'DELETE';
	body?: unknown;
	params?: object;
	signal?: AbortSignal;
	candidate?: string;
}
// 通用请求方法
export async function request<T>(url: string, options: Options = {}): Promise<T> {
	const credential = options.candidate ?? untrack(token);
	if (!credential) throw new ApiError('请先进行前端认证', 401);
	// 构建完整的 URL
	const path = new URL(API_BASE_URL + url, location.origin);
	for (const [key, value] of Object.entries(options.params ?? {})) {
		if (value != null) path.searchParams.set(key, String(value));
	}
	const response = await fetch(path, {
		method: options.method,
		headers: { 'Content-Type': 'application/json', Authorization: credential },
		body: JSON.stringify(options.body),
		signal: options.signal
	});
	if (!response.ok) {
		if (response.status === 401 && !options.candidate && token() === credential) {
			logout();
			toast.error('认证已失效，请重新认证', { id: 'unauthorized' });
		}
		const error: unknown = await response.json().catch(() => null);
		const message =
			error && typeof error === 'object' && 'message' in error && typeof error.message === 'string'
				? error.message
				: `请求失败（HTTP ${response.status}）`;
		throw new ApiError(message, response.status);
	}
	const result: ApiResponse<T> = await response.json();
	return result.data;
}
