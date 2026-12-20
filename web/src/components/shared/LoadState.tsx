import type { JSX } from '@solidjs/web';
import { Show } from 'solid-js';
import { Button } from '../ui/controls';
export function LoadState(props: {
	request: { loading: () => boolean; error: () => string; refresh: () => void };
	children: JSX.Element;
}) {
	return (
		<Show when={!props.request.loading()} fallback={<div class="empty">加载中...</div>}>
			<Show
				when={!props.request.error()}
				fallback={
					<div class="empty space-y-4">
						<p role="alert">{props.request.error()}</p>
						<Button variant="outline" onClick={props.request.refresh}>
							重新加载
						</Button>
					</div>
				}
			>
				{props.children}
			</Show>
		</Show>
	);
}
