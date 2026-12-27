import { For, Show } from 'solid-js';
import { Toggle } from '~/components/ui/controls';
import type { SettingsForm } from './form';
import { Flag, Field } from './Fields';
const basic = [
	['bind_address', '绑定地址', '127.0.0.1:9999'],
	['interval', '任务触发条件', '1200 或 0 0 2 * * *'],
	['video_name', '视频名称模板'],
	['page_name', '分页名称模板'],
	['upper_path', 'UP主头像保存路径', '/path/to/upper/faces'],
	['time_format', '时间格式', '%Y-%m-%d %H:%M:%S']
] as const;
const paths = [
	['favorite_default_path', '收藏夹快捷订阅路径模板', '收藏夹 ID（fid）'],
	['collection_default_path', '合集快捷订阅路径模板', '合集 ID（sid）'],
	['submission_default_path', 'UP 主投稿快捷订阅路径模板', 'UP 主 UID（mid）']
] as const;
const grid = 'grid gap-6 lg:grid-cols-2';
export function Basic(props: { form: SettingsForm }) {
	const f = props.form;
	return (
		<>
			<div class={grid}>
				<For each={basic}>
					{([key, title, placeholder]) => (
						<Field
							form={f}
							path={key}
							label={title}
							value={f.values()[key]}
							placeholder={placeholder}
							set={(v) => f.api.setFieldValue(key, v)}
							help={
								key === 'interval' ? (
									<>
										视频下载任务的触发条件，支持两种格式：
										<br />
										1. 输入数字表示间隔秒数，例如 1200 表示每隔 20 分钟触发一次；
										<br />
										2. 输入 Cron 表达式，格式为“秒 分 时 日 月 周”，例如“0 0 2 * *
										*”表示每天凌晨2点触发一次。
									</>
								) : undefined
							}
						/>
					)}
				</For>
			</div>
			<Field
				form={f}
				path="auth_token"
				label="后端 API 认证Token"
				value={f.values().auth_token}
				set={(v) => f.api.setFieldValue('auth_token', v)}
				secret
				placeholder="设置后端 API 认证Token"
				hint="修改此Token后，前端需要使用新Token重新认证才能访问API"
			/>
			<hr />
			<div class={grid}>
				<For each={paths}>
					{([key, title, idLabel]) => (
						<Field
							form={f}
							path={key}
							label={title}
							help={`{{name}} 表示当前名称，{{id}} 表示${idLabel}。改名后若想预填相同的路径，可用 {{id}} 代替 {{name}}。`}
							value={f.values()[key]}
							set={(v) => f.api.setFieldValue(key, v)}
						/>
					)}
				</For>
			</div>
			<hr />
			<div class="space-y-4">
				<Flag
					id="cdn-sorting"
					label="启用CDN排序"
					checked={f.values().cdn_sorting}
					set={(v) => f.api.setFieldValue('cdn_sorting', v)}
				/>
				<Flag
					id="try-upower-anyway"
					label="尝试下载未充电视频"
					checked={f.values().try_upower_anyway}
					set={(v) => f.api.setFieldValue('try_upower_anyway', v)}
					help={
						<>
							当关闭该开关时，程序仅会下载已充电的视频，未充电的视频直接跳过；开启后不再检查充电状态，一律尝试下载。
							<br />
							这可以帮助下载未充电视频的封面等元数据，也应该可以下载未充电视频的试看部分（如果存在的话）。
						</>
					}
				/>
			</div>
		</>
	);
}
const options = [
	['duration', '弹幕持续时间（秒）', 0.1, 1],
	['font_size', '字体大小', 1, 8, 72],
	['width_ratio', '宽度比例', 0.1, 0.1, 3],
	['horizontal_gap', '水平间距', 1, 0],
	['lane_size', '轨道大小', 1, 8, 128],
	['float_percentage', '滚动弹幕高度百分比', 0.01, 0, 1],
	['bottom_percentage', '底部弹幕高度百分比', 0.01, 0, 1],
	['opacity', '透明度 (0-255)', 1, 0, 255],
	['outline', '描边宽度', 0.1, 0, 5],
	['time_offset', '时间偏移（秒）', 0.1]
] as const;
export function Danmaku(props: { form: SettingsForm }) {
	const f = props.form;
	const data = () => f.values().danmaku_option;
	return (
		<>
			<div class={grid}>
				<For each={options}>
					{([key, title, step, min, max]) => (
						<>
							<Field
								form={f}
								numeric
								path={`danmaku_option.${key}`}
								label={title}
								step={step}
								value={data()[key]}
								set={(v) => f.api.setFieldValue(`danmaku_option.${key}`, v)}
								warning={
									(min != null && data()[key] < min) || (max != null && data()[key] > max)
										? `建议范围：${min} 至 ${max ?? '不限'}`
										: undefined
								}
							/>
							{key === 'duration' && (
								<Field
									form={f}
									path="danmaku_option.font"
									label="字体"
									placeholder="黑体"
									value={data().font}
									set={(v) => f.api.setFieldValue('danmaku_option.font', v)}
								/>
							)}
						</>
					)}
				</For>
			</div>
			<hr />
			<Flag
				id="danmaku-bold"
				label="粗体显示"
				checked={data().bold}
				set={(v) => f.api.setFieldValue('danmaku_option.bold', v)}
			/>
		</>
	);
}
export function Advanced(props: { form: SettingsForm }) {
	const f = props.form;
	const limit = () => f.values().concurrent_limit;
	const rate = () => limit().rate_limit;
	return (
		<>
			<div class={grid}>
				<For each={['video', 'page'] as const}>
					{(key) => (
						<Field
							form={f}
							numeric
							path={`concurrent_limit.${key}`}
							label={key === 'video' ? '视频并发数' : '分页并发数'}
							value={limit()[key]}
							set={(v) => f.api.setFieldValue(`concurrent_limit.${key}`, v)}
							warning={limit()[key] > 20 ? '并发数较高，可能触发风控' : undefined}
						/>
					)}
				</For>
				<div class="space-y-2">
					<label class="label" for="nfo">
						NFO时间类型
					</label>
					<select
						class="form-control"
						id="nfo"
						value={f.values().nfo_time_type}
						onChange={(e) =>
							f.api.setFieldValue(
								'nfo_time_type',
								e.currentTarget.value === 'pubtime' ? 'pubtime' : 'favtime'
							)
						}
					>
						<option value="favtime">收藏时间</option>
						<option value="pubtime">发布时间</option>
					</select>
				</div>
				<Field
					form={f}
					numeric
					path="download_chunk_size"
					label="下载分块大小（MiB）"
					value={f.values().download_chunk_size}
					set={(v) => f.api.setFieldValue('download_chunk_size', v)}
					hint="单次音视频下载请求的最大数据量。较大的分块可以减少请求次数，但部分 CDN 可能限制单次请求大小"
				/>
			</div>
			<hr />
			<div class="space-y-4">
				<div class="flex items-center gap-2">
					<Toggle
						id="rate-limit"
						checked={!!rate()}
						onChange={(v) =>
							f.api.setFieldValue(
								'concurrent_limit.rate_limit',
								v ? { limit: 4, duration: 250 } : null
							)
						}
					/>
					<label for="rate-limit" class="label">
						启用请求频率限制
					</label>
				</div>
				<Show when={rate()}>
					{(r) => (
						<div class={grid}>
							<For each={['duration', 'limit'] as const}>
								{(key) => (
									<Field
										form={f}
										numeric
										path={`concurrent_limit.rate_limit.${key}`}
										label={key === 'duration' ? '时间间隔（毫秒）' : '限制请求数'}
										value={r()[key]}
										set={(v) => f.api.setFieldValue(`concurrent_limit.rate_limit.${key}`, v)}
										warning={
											key === 'duration' && r().duration < 100
												? '建议请求间隔不小于 100 毫秒'
												: undefined
										}
									/>
								)}
							</For>
						</div>
					)}
				</Show>
			</div>
		</>
	);
}
