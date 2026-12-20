import { createEffect, createSignal } from 'solid-js';
import { messageOf } from '~/api/client';

// 只允许当前参数对应的请求发布结果，包括失败和 loading 状态。
export function createRequest<P, T>(
	params: () => P,
	load: (params: P, signal: AbortSignal) => Promise<T>
) {
	const [revision, reload] = createSignal(0);
	const [data, setData] = createSignal<T>();
	const [error, setError] = createSignal('');
	const [loading, setLoading] = createSignal(true);
	createEffect(
		() => [params(), revision()] as const,
		([key]) => {
			const ctl = new AbortController();
			setLoading(true);
			setError('');
			load(key, ctl.signal)
				.then(
					(result) => {
						if (!ctl.signal.aborted) setData(() => result);
					},
					(err) => {
						if (!ctl.signal.aborted) setError(messageOf(err));
					}
				)
				.finally(() => {
					if (!ctl.signal.aborted) setLoading(false);
				});
			return () => ctl.abort();
		}
	);
	return { data, loading, error, setData, refresh: () => reload((n) => n + 1) };
}
