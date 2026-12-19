import { For, Show } from 'solid-js';
import * as Select from '@ui-sdk/solid/select';
import Plus from '@lucide/solid/icons/plus';
import Minus from '@lucide/solid/icons/minus';
import X from '@lucide/solid/icons/x';
import Down from '@lucide/solid/icons/chevron-down';
import Check from '@lucide/solid/icons/check';
import { Badge, Button, Card, CardHeader, CardContent, Input } from '~/components/ui/controls';
import {
	conditionError,
	fields,
	operators,
	kind,
	type DraftCondition,
	type DraftRule
} from './rules';

function PickValue<K extends string>(props: {
	label: string;
	value: K;
	options: Record<K, string>;
	change: (key: K) => void;
}) {
	return (
		<Select.Select
			value={props.value}
			onValueChange={(key) => {
				if (key) props.change(key as K);
			}}
		>
			<Select.SelectTrigger
				class="form-control items-center justify-between"
				aria-label={props.label}
			>
				{props.options[props.value] ?? props.value}
				<Down class="size-4 opacity-50" />
			</Select.SelectTrigger>
			<Select.SelectContent class="floating z-[60] min-w-36">
				<Select.SelectList>
					<For each={Object.keys(props.options) as K[]}>
						{(key) => (
							<Select.SelectItem value={key} class="menu-item justify-between">
								<Select.SelectItemText>{props.options[key]}</Select.SelectItemText>
								<Select.SelectItemIndicator>
									<Check />
								</Select.SelectItemIndicator>
							</Select.SelectItem>
						)}
					</For>
				</Select.SelectList>
			</Select.SelectContent>
		</Select.Select>
	);
}
function Condition(props: {
	row: DraftCondition;
	index: number;
	change: (v: DraftCondition) => void;
	remove: () => void;
}) {
	const row = () => props.row;
	function patch(part: Partial<DraftCondition>) {
		props.change({ ...row(), ...part, original: undefined });
	}
	const type = () => kind(row().field);
	const between = () => row().operator === 'between';
	function Value(p: { last?: boolean }) {
		const placeholder = () => {
			const bound = p.last ? '最大值' : '最小值';
			if (type() === 'number')
				return (
					(between() ? bound : '输入数值') + (row().field === 'sumVideoLength' ? '（秒）' : '')
				);
			if (type() === 'datetime-local')
				return between() ? (p.last ? '结束时间' : '开始时间') : '选择时间';
			return '输入文本';
		};
		return (
			<Input
				type={type()}
				aria-label={placeholder()}
				placeholder={placeholder()}
				value={p.last ? row().last : row().first}
				onInput={(e) =>
					patch(p.last ? { last: e.currentTarget.value } : { first: e.currentTarget.value })
				}
			/>
		);
	}
	return (
		<div class="space-y-3 rounded-lg border p-4">
			<div class="flex items-center justify-between">
				<Badge variant="secondary">条件 {props.index + 1}</Badge>
				<Button class="size-7 p-0" variant="ghost" aria-label="删除条件" onClick={props.remove}>
					<Minus class="size-3" />
				</Button>
			</div>
			{/* 取反选项 */}
			<label class="label">
				<input
					type="checkbox"
					class="size-4 accent-primary"
					checked={row().not}
					onChange={(e) => patch({ not: e.currentTarget.checked })}
				/>
				取反（NOT）
			</label>
			{/* 字段和操作符 */}
			<div class="grid gap-3 sm:grid-cols-2">
				{/* 字段选择 */}
				<PickValue
					label="字段"
					options={fields}
					value={row().field}
					change={(field) =>
						patch({
							field,
							operator: Object.keys(operators(field))[0],
							first: field === 'multiUpper' ? 'false' : '',
							last: ''
						})
					}
				/>
				{/* 操作符选择 */}
				<PickValue
					label="操作符"
					options={operators(row().field)}
					value={row().operator}
					change={(operator) => {
						// 如果切换到/从 between 操作符，重置值
						patch({ operator, last: operator === 'between' ? row().last : '' });
					}}
				/>
			</div>
			{/* 值输入 */}
			<Show
				when={type() === 'boolean'}
				fallback={
					<div class={between() ? 'grid gap-3 sm:grid-cols-2' : ''}>
						<Value />
						{between() && <Value last />}
					</div>
				}
			>
				<PickValue
					label="联合投稿"
					options={{ true: 'true', false: 'false' }}
					value={row().first}
					change={(first) => patch({ first })}
				/>
			</Show>
			{conditionError(row()) && <p class="text-xs text-destructive">{conditionError(row())}</p>}
		</div>
	);
}
export function RuleEditor(props: { groups: DraftRule; change: (v: DraftRule) => void }) {
	const addGroup = () => props.change([...props.groups, []]);
	function replace(index: number, group: DraftCondition[]) {
		props.change(props.groups.map((old, i) => (i === index ? group : old)));
	}
	return (
		<div class="space-y-4">
			<div class="flex flex-wrap items-center justify-between gap-2">
				<div class="label">过滤规则</div>
				<div class="flex gap-2">
					{props.groups.length > 0 && (
						<Button size="sm" variant="outline" onClick={() => props.change([])}>
							清空规则
						</Button>
					)}
					<Button size="sm" onClick={addGroup}>
						<Plus class="size-3" />
						添加规则组
					</Button>
				</div>
			</div>
			<For
				keyed={false}
				each={props.groups}
				fallback={
					<div class="rounded-lg border-2 border-dashed border-muted-foreground/25 p-8 text-center">
						<p class="mb-4 text-sm text-muted-foreground">暂无过滤规则，将下载所有视频</p>
						<Button size="sm" onClick={addGroup}>
							<Plus class="size-3" />
							添加第一个规则组
						</Button>
					</div>
				}
			>
				{(group, i) => (
					<Card>
						<CardHeader>
							<div class="flex items-center justify-between">
								<Badge variant="secondary">规则组 {i + 1}</Badge>
								<Button
									variant="ghost"
									class="size-7 p-0"
									aria-label="删除规则组"
									onClick={() => props.change(props.groups.filter((_, n) => n !== i))}
								>
									<X class="size-3" />
								</Button>
							</div>
						</CardHeader>
						<CardContent class="space-y-3">
							<For each={group()} keyed={false}>
								{(row, j) => (
									<Condition
										index={j}
										row={row()}
										change={(r) =>
											replace(
												i,
												group().map((old, n) => (n === j ? r : old))
											)
										}
										remove={() =>
											replace(
												i,
												group().filter((_, n) => n !== j)
											)
										}
									/>
								)}
							</For>
							<Button
								size="sm"
								variant="outline"
								class="w-full"
								onClick={() =>
									replace(i, [
										...group(),
										{ field: 'title', operator: 'contains', first: '', last: '', not: false }
									])
								}
							>
								<Plus class="size-3" />
								添加条件
							</Button>
						</CardContent>
					</Card>
				)}
			</For>
			{props.groups.length > 0 && (
				<div class="rounded bg-muted/50 p-3 text-xs text-muted-foreground">
					<p class="mb-1 font-medium">规则说明：</p>
					<ul class="space-y-1">
						<li>• 多个规则组之间是"或"的关系，同一规则组内的条件是"且"的关系</li>
						<li>
							• 规则内配置的时间不包含时区，在处理时会默认应用<strong>服务器时区</strong>
							，不受浏览器影响
						</li>
					</ul>
				</div>
			)}
		</div>
	);
}
