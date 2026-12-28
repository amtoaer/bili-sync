import { createSignal, onSettled } from 'solid-js';
import { toast } from 'solid-sonner';
import { api } from '~/api';
import { report } from '~/api/client';
import type { Followed, SourceGroup } from '~/api/types';
import { absolutePath } from '~/lib/path';
import { Button, Input } from '~/components/ui/controls';
import { Modal } from '~/components/ui/overlays';

export default function Subscribe(props: {
	item: Followed;
	title: string;
	type: { title: string; group: Exclude<SourceGroup, 'watch_later'> };
	close: () => void;
	refresh: () => void;
}) {
	const item = props.item;
	const title = props.title;
	const type = props.type;
	const [path, setPath] = createSignal('');
	const [pending, setPending] = createSignal(false);
	const [error, setError] = createSignal('');
	// 根据类型和 item 生成默认路径
	let edited = false;
	onSettled(() => {
		const controller = new AbortController();
		const id =
			item.type === 'favorite' ? item.fid : item.type === 'collection' ? item.sid : item.mid;
		api.defaultPath(type.group, title, id, controller.signal).then(
			(value) => {
				if (!controller.signal.aborted && !edited) setPath(value);
			},
			(err) => {
				if (!controller.signal.aborted) report('获取默认路径失败', err);
			}
		);
		return () => controller.abort();
	});
	async function subscribe() {
		const value = path().trim();
		if (!absolutePath(value)) {
			setError('请填写服务器上的绝对路径');
			return;
		}
		setPending(true);
		try {
			if (item.type === 'favorite') await api.addFavorite({ fid: item.fid, path: value });
			else if (item.type === 'collection')
				await api.addCollection({ sid: item.sid, mid: item.mid, path: value });
			else await api.addSubmission({ upper_id: item.mid, path: value });
			toast.success('订阅成功', {
				description: `已订阅${type.title}「${title}」到路径「${value}」`
			});
			props.close();
			// 重新加载数据以获取最新状态
			props.refresh();
		} catch (e) {
			report(`订阅${type.title}失败`, e);
		} finally {
			setPending(false);
		}
	}
	return (
		<Modal
			title={`订阅${type.title}`}
			sheet="right"
			class="sm:max-w-md"
			busy={pending()}
			close={props.close}
			description={
				<>
					<div>
						即将订阅{type.title}「{title}」
					</div>
					<div>请手动编辑本地保存路径：</div>
				</>
			}
		>
			<div class="flex-1 space-y-4 overflow-y-auto px-6">
				{/* 项目信息 */}
				<div class="space-y-2 rounded-lg bg-muted/30 p-4 text-sm">
					<div>
						{type.title}名称：{title}
					</div>
					{item.type === 'upper' ? (
						item.sign && <p>个人简介：{item.sign}</p>
					) : (
						<p>视频数量：{item.media_count} 条</p>
					)}
				</div>
				{/* 路径输入 */}
				<div class="space-y-3">
					<label class="label" for="custom-path">
						本地保存路径 <span class="text-destructive">*</span>
					</label>
					<Input
						id="custom-path"
						placeholder="请输入保存路径，例如：/home/我的收藏"
						value={path()}
						onInput={(e) => {
							edited = true;
							setPath(e.currentTarget.value);
							setError('');
						}}
						disabled={pending()}
					/>
					{error() && (
						<p role="alert" class="text-xs text-destructive">
							{error()}
						</p>
					)}
					<div class="hint space-y-3">
						<p>路径将作为文件夹名称，用于存放下载的视频文件。</p>
						<div>
							<p class="mb-2 font-medium">路径示例：</p>
							<div class="space-y-1 pl-4 font-mono">
								<p>Mac/Linux: /home/downloads/我的收藏</p>
								<p>Windows: C:\Downloads\我的收藏</p>
							</div>
						</div>
					</div>
				</div>
			</div>
			<div class="sheet-footer">
				<Button class="flex-1" variant="outline" disabled={pending()} onClick={props.close}>
					取消
				</Button>
				<Button class="flex-1" disabled={pending() || !path().trim()} onClick={subscribe}>
					{pending() ? '订阅中...' : '确认订阅'}
				</Button>
			</div>
		</Modal>
	);
}
