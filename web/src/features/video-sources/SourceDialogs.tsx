import { createSignal, Show } from 'solid-js';
import { toast } from 'solid-sonner';
import type { FilterOption, SourceGroup, VideoSourceDetail } from '~/api/types';
import { api } from '~/api';
import { report } from '~/api/client';
import { absolutePath, positiveId } from '~/lib/path';
import { Confirm, Modal, Help } from '~/components/ui/overlays';
import { Button, Input, Toggle } from '~/components/ui/controls';
import { StreamOptions } from '~/components/shared/StreamOptions';
import { RuleEditor } from './RuleEditor';
import { conditionError, draftRule, serializeRule } from './rules';

export type Operation =
	| {
			group: SourceGroup;
			source: VideoSourceDetail;
			type:
				| 'edit' // 编辑对话框状态
				| 'evaluate' // 规则评估对话框状态
				| 'remove' // 删除对话框状态
				| 'sync'; // 全量更新对话框状态
	  }
	// 添加对话框状态
	| { type: 'add'; group: Exclude<SourceGroup, 'watch_later'> };
interface DialogProps {
	close: () => void;
	refresh: () => void;
	update: (group: SourceGroup, id: number, value: VideoSourceDetail | null) => void;
}
function PathInput(props: { value: string; set: (v: string) => void }) {
	return (
		<div>
			<label for="source-path" class="label">
				下载路径
			</label>
			<Input
				class="mt-2"
				id="source-path"
				placeholder="请输入下载路径，例如：/path/to/download"
				value={props.value}
				onInput={(e) => props.set(e.currentTarget.value)}
			/>
		</div>
	);
}
// 添加对话框
function AddSource(props: DialogProps & { group: Exclude<SourceGroup, 'watch_later'> }) {
	// 重置表单
	const [id, setId] = createSignal('');
	const [mid, setMid] = createSignal('');
	const [path, setPath] = createSignal('');
	const [pending, setPending] = createSignal(false);
	const [type, setType] = createSignal<1 | 2>(2); // 默认为合集
	const group = props.group;
	const title = group === 'favorites' ? '收藏夹' : group === 'collections' ? '合集' : '用户投稿';
	// 处理添加
	async function add() {
		if (!positiveId(id()) || (group === 'collections' && !positiveId(mid())))
			return toast.error('请填写有效的 ID');
		if (!absolutePath(path())) return toast.error('下载路径必须为绝对路径');
		setPending(true);
		try {
			if (group === 'favorites') await api.addFavorite({ fid: Number(id()), path: path() });
			else if (group === 'collections')
				await api.addCollection({
					sid: Number(id()),
					mid: Number(mid()),
					collection_type: type(),
					path: path()
				});
			else await api.addSubmission({ upper_id: Number(id()), path: path() });
			toast.success('添加成功');
			props.close();
			props.refresh(); // 重新加载数据
		} catch (e) {
			report('添加失败', e);
		} finally {
			setPending(false);
		}
	}
	const label = () =>
		group === 'favorites'
			? '收藏夹ID (fid)'
			: group === 'submissions'
				? 'UP主ID (mid)'
				: type() === 1
					? '列表ID (series_id)'
					: '合集ID (season_id)';
	return (
		<Modal title={`添加${title}`} close={props.close} busy={pending()}>
			<div class="mt-4 space-y-4">
				{group === 'collections' && (
					<label class="block text-sm font-medium">
						合集类型
						<select
							class="form-control mt-1"
							value={String(type())}
							onChange={(e) => setType(e.currentTarget.value === '1' ? 1 : 2)}
						>
							<option value="1">列表 (Series)</option>
							<option value="2">合集 (Season)</option>
						</select>
					</label>
				)}
				<div class={group === 'collections' ? 'grid grid-cols-2 gap-4' : ''}>
					<label class="block text-sm font-medium">
						{label()}
						<Input
							type="number"
							placeholder={`请输入${label().split(' ')[0]}`}
							class="mt-1"
							value={id()}
							onInput={(e) => setId(e.currentTarget.value)}
						/>
					</label>
					{group === 'collections' && (
						<label class="block text-sm font-medium">
							用户ID (mid)
							<Input
								type="number"
								class="mt-1"
								placeholder="请输入用户ID"
								value={mid()}
								onInput={(e) => setMid(e.currentTarget.value)}
							/>
						</label>
					)}
				</div>
				{group === 'collections' && <p class="hint">可从合集/列表页面URL中获取相应ID</p>}
				<PathInput value={path()} set={setPath} />
			</div>
			<div class="panel-footer mt-6">
				<Button variant="outline" disabled={pending()} onClick={props.close}>
					取消
				</Button>
				<Button disabled={pending()} onClick={add}>
					{pending() ? '添加中...' : '添加'}
				</Button>
			</div>
		</Modal>
	);
}
// 编辑对话框
function EditSource(
	props: DialogProps & { source: VideoSourceDetail; group: SourceGroup; defaults: FilterOption }
) {
	// 编辑表单数据
	const src = props.source;
	const [path, setPath] = createSignal(src.path);
	const [enabled, setEnabled] = createSignal(src.enabled);
	const [dynamic, setDynamic] = createSignal(src.useDynamicApi);
	const [archiveGraphic, setArchiveGraphic] = createSignal(src.archiveGraphicDynamics ?? false);
	const [custom, setCustom] = createSignal(src.filterOption !== null);
	const [filter, setFilter] = createSignal(src.filterOption ?? props.defaults);
	const [rules, setRules] = createSignal(draftRule(src.rule));
	let changed = false;
	const [busy, setBusy] = createSignal(false);
	// 保存编辑
	async function save() {
		if (!absolutePath(path())) return toast.error('下载路径必须为绝对路径');
		if (
			changed &&
			rules().some((group) => !group.length || group.some((row) => conditionError(row)))
		)
			return toast.error('请补全规则条件或删除空规则组');
		setBusy(true);
		try {
			const changedSource = {
				path: path(),
				enabled: enabled(),
				useDynamicApi: dynamic(),
				archiveGraphicDynamics: props.group === 'submissions' ? archiveGraphic() : null,
				rule: changed ? serializeRule(rules()) : src.rule,
				filterOption: custom() ? filter() : null
			};
			const response = await api.editSource(props.group, src.id, changedSource);
			toast.success('保存成功');
			props.close();
			// 更新本地数据
			props.update(props.group, src.id, {
				...src,
				...changedSource,
				ruleDisplay: response.ruleDisplay
			});
		} catch (e) {
			report('保存失败', e);
		} finally {
			setBusy(false);
		}
	}
	return (
		<Modal
			title={`编辑视频源: ${src.name}`}
			class="no-scrollbar max-h-[85vh] max-w-[90vw] sm:max-w-[90vw] lg:max-w-[70vw]"
			close={props.close}
			busy={busy()}
		>
			<div class="mt-6 space-y-6">
				{/* 下载路径 */}
				<PathInput value={path()} set={setPath} />
				{/* 启用状态 */}
				<div class="flex items-center gap-2">
					<Toggle id="enabled" checked={enabled()} onChange={setEnabled} />
					<label class="label" for="enabled">
						启用此视频源
					</label>
				</div>
				<Show when={props.group === 'submissions' && dynamic() !== null}>
					<div class="flex items-center gap-2">
						<Toggle id="dynamic" checked={dynamic() ?? false} onChange={setDynamic} />
						<label class="label" for="dynamic">
							使用动态 API 获取视频
						</label>
						<Help>
							只有使用动态 API 才能拉取到动态视频，但该接口不提供分页参数，每次请求只能拉取 12
							条视频。
							<br />
							这会一定程度上增加请求次数，用户可根据实际情况酌情选择，推荐仅在 UP
							主有较多动态视频时开启。
						</Help>
					</div>
				</Show>
				{/* 规则编辑器 */}
				<Show when={props.group === 'submissions'}>
					<div class="flex items-center gap-2">
						<Toggle id="archive-graphic" checked={archiveGraphic()} onChange={setArchiveGraphic} />
						<label class="label" for="archive-graphic">
							归档图文动态
						</label>
						<Help>
							独立保存该 UP 主的纯文字和图文动态及原图（不影响视频同步），首次将扫描历史动态。
						</Help>
					</div>
				</Show>
				<RuleEditor
					groups={rules()}
					change={(v) => {
						changed = true;
						setRules(v);
					}}
				/>
				<div class="space-y-4">
					<div class="flex items-center gap-2">
						<Toggle id="custom" checked={custom()} onChange={setCustom} />
						<label class="label" for="custom">
							覆盖全局流设置
						</label>
					</div>
					<div class="ml-3 border-l-2 border-muted pl-6">
						<StreamOptions disabled={!custom()} value={filter()} change={setFilter} />
					</div>
				</div>
			</div>
			<div class="panel-footer">
				<Button variant="outline" disabled={busy()} onClick={props.close}>
					取消
				</Button>
				<Button disabled={busy()} onClick={save}>
					{busy() ? '保存中...' : '保存'}
				</Button>
			</div>
		</Modal>
	);
}
function SourceAction(props: DialogProps & { operation: Exclude<Operation, { type: 'add' }> }) {
	const { source, group, type } = props.operation;
	const [busy, setBusy] = createSignal(false);
	const [local, setLocal] = createSignal(false);
	const title =
		type === 'remove' ? '删除视频源' : type === 'sync' ? '全量更新视频' : '重新评估规则';
	async function run() {
		setBusy(true);
		try {
			if (type === 'remove') {
				await api.remove(group, source.id);
				toast.success('删除视频源成功');
				props.update(group, source.id, null);
			}
			if (type === 'evaluate') {
				await api.evaluate(group, source.id);
				toast.success('重新评估规则成功');
			}
			if (type === 'sync') {
				const data = await api.sync(group, source.id, local());
				toast.success('全量更新成功', {
					description: `已移除 ${data.removed_count} 个不存在的视频`
				});
				if (data.warnings?.length)
					toast.warning('部分本地文件夹删除失败', {
						description: data.warnings.join('\n'),
						duration: 10000,
						descriptionClass: 'whitespace-pre-line'
					});
			}
			props.close();
		} catch (e) {
			report(`${title}失败`, e);
		} finally {
			setBusy(false);
		}
	}
	return (
		<Confirm
			title={title}
			close={props.close}
			busy={busy()}
			actionClass={type === 'sync' ? 'bg-amber-600 hover:bg-amber-700' : ''}
			action={
				type === 'remove'
					? busy()
						? '删除中'
						: '删除'
					: type === 'sync'
						? busy()
							? '全量更新中'
							: '确认全量更新'
						: busy()
							? '重新评估中'
							: '确认重新评估'
			}
			onConfirm={run}
		>
			确定要{type === 'evaluate' ? '重新评估' : type === 'remove' ? '删除' : '全量更新'}视频源{' '}
			<strong>"{source.name}"</strong> {type === 'evaluate' ? '的过滤规则' : ''}吗？
			<br />
			{type === 'remove'
				? '删除后该视频源相关的所有条目将从数据库中移除（不影响磁盘文件），该操作'
				: type === 'evaluate'
					? '规则修改后默认仅对新视频生效，该操作可使用当前规则对数据库中已存在的历史视频进行重新评估，'
					: '该操作会获取该视频源下所有当前存在的视频，移除数据库中已不存在于该源的视频及其分页数据，'}
			<strong class="text-destructive">无法撤销</strong>。
			{type === 'sync' && (
				<>
					<br />
					<br />
					请谨慎对“稍后再看”执行全量更新操作，因为其视频源本身就具有较强的时效性，执行全量更新可能导致大量视频被移除。
					<div class="mt-4 rounded-lg border border-orange-200 bg-orange-50 p-3 text-orange-700">
						<label class="label mb-2">
							<input
								type="checkbox"
								checked={local()}
								onChange={(e) => setLocal(e.currentTarget.checked)}
							/>
							⚠️ 同时删除本地视频文件夹
						</label>
						<p class="text-xs leading-relaxed">
							删除多余视频时同时删除视频对应的本地文件夹，请谨慎勾选
						</p>
					</div>
				</>
			)}
		</Confirm>
	);
}

export default function SourceDialogs(
	props: DialogProps & { operation: Operation; defaults: FilterOption }
) {
	const op = props.operation;
	const handlers = { close: props.close, refresh: props.refresh, update: props.update };
	if (op.type === 'add') return <AddSource group={op.group} {...handlers} />;
	// 打开编辑对话框
	if (op.type === 'edit')
		return (
			<EditSource group={op.group} source={op.source} defaults={props.defaults} {...handlers} />
		);
	return <SourceAction operation={op} {...handlers} />;
}
