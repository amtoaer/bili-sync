import type { DanmakuUpdateMilestone } from '~/api/types';
import { toast } from 'solid-sonner';
import { For } from 'solid-js';
import { Button, Toggle } from '~/components/ui/controls';
import { StreamOptions } from '~/components/shared/StreamOptions';
import { Flag, Field } from './Fields';
import type { SettingsForm } from './form';
import { endDay } from './schema';
const flags = [
	['no_poster', '跳过视频封面'],
	['no_video_nfo', '跳过视频 NFO'],
	['no_upper', '跳过 Up 主头像、信息'],
	['no_danmaku', '跳过弹幕'],
	['no_subtitle', '跳过字幕']
] as const;
const list = 'danmaku_update_policy.milestones';
export function Processing(props: { form: SettingsForm }) {
	const f = props.form;
	const policy = () => f.values().danmaku_update_policy;
	const milestones = () => policy().milestones;
	function add() {
		const last = milestones().at(-1);
		f.api.pushFieldValue(list, { type: 'once', at_days: last ? endDay(last) + 30 : 3 });
	}
	function switchType(i: number, once: boolean) {
		const days = endDay(milestones()[i]);
		f.api.setFieldValue(
			`${list}[${i}]`,
			once
				? { type: 'once', at_days: days }
				: { type: 'periodic', until_days: days, interval_hours: 24 }
		);
	}
	function toggle(enabled: boolean) {
		// 禁用只跳过更新策略的业务校验，后端反序列化仍要求所有数字为 u32。
		if (
			!enabled &&
			milestones().some((item) =>
				Object.values(item).some(
					(value) =>
						typeof value === 'number' &&
						(!Number.isInteger(value) || value < 0 || value > 4294967295)
				)
			)
		) {
			toast.error('请先修正里程碑中的无效数字或删除该项');
			return;
		}
		f.api.setFieldValue('danmaku_update_policy.enabled', enabled);
	}
	return (
		<>
			<StreamOptions
				value={f.values().filter_option}
				change={(value) => f.api.setFieldValue('filter_option', value)}
			/>
			<hr />
			<div class="space-y-4">
				<div class="flex items-center justify-between gap-2">
					<div class="space-y-1">
						<label class="label" for="milestones">
							弹幕自动更新
						</label>
						<p class="text-sm text-muted-foreground">
							例如：希望第 3 天更新一次，之后每 7 天更新一次直到第 30 天，可添加“单次：3
							天”和“周期：截止 30 天，间隔 168 小时”。所有时间均从视频发布时间起算
						</p>
					</div>
					<Toggle id="milestones" checked={policy().enabled} onChange={toggle} />
				</div>
				<div class="space-y-3">
					<For each={milestones()} keyed={false}>
						{(m, i) => {
							const once = () => m().type === 'once';
							const endKey = () => (once() ? 'at_days' : 'until_days');
							return (
								<div class="grid items-end gap-3 md:grid-cols-[9rem_1fr_1fr_auto]">
									<div class="space-y-2">
										<label class="label" for={`kind-${i}`}>
											类型
										</label>
										<select
											id={`kind-${i}`}
											disabled={!policy().enabled}
											class="form-control"
											value={m().type}
											onChange={(e) => switchType(i, e.currentTarget.value === 'once')}
										>
											<option value="once">单次</option>
											<option value="periodic">周期</option>
										</select>
									</div>
									<Field
										form={f}
										class={once() ? 'md:col-span-2' : ''}
										numeric
										label={once() ? '发布时间后第几天' : '截止天数'}
										path={`${list}.${i}.${endKey()}`}
										value={endDay(m())}
										disabled={!policy().enabled}
										set={(v) => f.api.setFieldValue(`${list}[${i}].${endKey()}`, v)}
									/>
									{!once() && (
										<Field
											form={f}
											numeric
											label="刷新间隔（小时）"
											path={`${list}.${i}.interval_hours`}
											value={intervalHours(m())}
											disabled={!policy().enabled}
											set={(v) => f.api.setFieldValue(`${list}[${i}].interval_hours`, v)}
										/>
									)}
									<Button
										variant="outline"
										disabled={!policy().enabled}
										onClick={() => void f.api.removeFieldValue(list, i)}
									>
										删除
									</Button>
								</div>
							);
						}}
					</For>
					<Button variant="outline" disabled={!policy().enabled} onClick={add}>
						添加里程碑
					</Button>
				</div>
			</div>
			<hr />
			<div class="space-y-4">
				<div class="label">处理跳过选项</div>
				<For each={flags}>
					{([key, label]) => (
						<Flag
							id={key}
							label={label}
							checked={f.values().skip_option[key]}
							set={(v) => f.api.setFieldValue(`skip_option.${key}`, v)}
						/>
					)}
				</For>
			</div>
		</>
	);
}
function intervalHours(item: DanmakuUpdateMilestone) {
	return item.type === 'periodic' ? item.interval_hours : 0;
}
