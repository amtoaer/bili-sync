import { createSignal, For, onSettled } from 'solid-js';
import { realtime } from '~/api/websocket';
import { authToken } from '~/api/client';
import { formatDateTime } from '~/lib/utils';
import { Badge } from '~/components/ui/controls';
interface LogEntry {
	timestamp: string;
	level: string;
	message: string;
}
export default function Logs() {
	const [logs, setLogs] = createSignal<LogEntry[]>([]);
	onSettled(() => {
		const main = document.getElementById('main')!;
		let frame = 0;
		let scrollFrame = 0;
		let follow = true;
		const pending: LogEntry[] = [];
		function checkScrollPosition() {
			follow = main.scrollTop + main.clientHeight >= main.scrollHeight - 50;
		}
		function flush() {
			frame = 0;
			const added = pending.splice(0);
			setLogs((prev) => [...prev, ...added].slice(-500));
			cancelAnimationFrame(scrollFrame);
			scrollFrame = requestAnimationFrame(() => {
				if (follow) main.scrollTop = main.scrollHeight;
			});
		}
		main.addEventListener('scroll', checkScrollPosition);
		const unsubscribe = realtime.subscribe(authToken()!, 'logs', (data) => {
			const entry: LogEntry = JSON.parse(data);
			entry.timestamp = formatDateTime(entry.timestamp);
			pending.push(entry);
			if (!frame) frame = requestAnimationFrame(flush);
		});
		return () => {
			cancelAnimationFrame(frame);
			cancelAnimationFrame(scrollFrame);
			main.removeEventListener('scroll', checkScrollPosition);
			unsubscribe();
		};
	});
	return (
		<div class="space-y-1">
			<For
				each={logs()}
				fallback={<div class="py-8 text-center text-muted-foreground">暂无日志记录</div>}
			>
				{(log) => (
					<div class="flex items-center gap-3 rounded-md p-1 font-mono text-xs odd:bg-muted/50 even:bg-background">
						<span class="shrink-0 whitespace-nowrap text-muted-foreground">{log.timestamp}</span>
						<Badge
							class={`w-16 shrink-0 justify-center bg-primary/90 font-semibold ${log.level === 'ERROR' ? 'text-rose-600' : log.level === 'WARN' ? 'text-yellow-600' : 'text-emerald-600'}`}
						>
							{log.level}
						</Badge>
						<span class="flex-1 break-all">{log.message}</span>
					</div>
				)}
			</For>
		</div>
	);
}
