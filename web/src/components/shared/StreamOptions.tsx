import { For, Show } from 'solid-js';
import type { FilterOption } from '~/api/types';
import { Badge, Button, Toggle } from '../ui/controls';
const video = {
	Quality360p: '360p',
	Quality480p: '480p',
	Quality720p: '720p',
	Quality1080p: '1080p',
	Quality1080pPLUS: '1080p+',
	Quality1080p60: '1080p60',
	Quality4k: '4K',
	QualityHdr: 'HDR',
	QualityDolby: '杜比视界',
	Quality8k: '8K'
};
const audio = {
	Quality64k: '64k',
	Quality132k: '132k',
	Quality192k: '192k',
	QualityDolby: '杜比全景声',
	QualityHiRES: 'Hi-RES'
};
const limits = [
	['video_max_quality', '最高视频质量', video],
	['video_min_quality', '最低视频质量', video],
	['audio_max_quality', '最高音频质量', audio],
	['audio_min_quality', '最低音频质量', audio]
] as const;
const flags = [
	['no_dolby_video', '排除杜比视界视频'],
	['no_dolby_audio', '排除杜比全景声音频'],
	['no_hdr', '排除HDR视频'],
	['no_hires', '排除Hi-RES音频']
] as const;
export function StreamOptions(props: {
	value: FilterOption;
	change: (v: FilterOption) => void;
	disabled?: boolean;
}) {
	const value = () => props.value;
	const codecs = () => value().codecs;
	function patch(edit: Partial<FilterOption>) {
		props.change({ ...value(), ...edit });
	}
	function move(index: number, offset: number) {
		const copy = codecs().slice();
		const next = index + offset;
		[copy[index], copy[next]] = [copy[next], copy[index]];
		patch({ codecs: copy });
	}
	function warning() {
		const v = value();
		const bad =
			Object.keys(video).indexOf(v.video_min_quality) >
				Object.keys(video).indexOf(v.video_max_quality) ||
			Object.keys(audio).indexOf(v.audio_min_quality) >
				Object.keys(audio).indexOf(v.audio_max_quality);
		return bad
			? '最低质量高于最高质量，可能没有可用流'
			: !codecs().length
				? '未选择视频编码，可能没有可用流'
				: '';
	}
	return (
		<div class="space-y-6">
			<div class="space-y-4">
				<div class="label">流质量过滤</div>
				<p class="text-sm text-muted-foreground">
					根据质量过滤视频音频流，条件过于严苛可能导致视频无可用流
				</p>
				<div class="grid gap-6 lg:grid-cols-2">
					<For each={limits}>
						{([key, label, options]) => (
							<div class="space-y-2">
								<label class="label" for={key}>
									{label}
								</label>
								<select
									class="form-control"
									id={key}
									disabled={props.disabled}
									value={value()[key]}
									onChange={(e) => patch({ [key]: e.currentTarget.value })}
								>
									<For each={Object.entries(options)}>
										{([quality, text]) => <option value={quality}>{text}</option>}
									</For>
								</select>
							</div>
						)}
					</For>
				</div>
			</div>
			<hr />
			<div class="space-y-4">
				<div class="label">视频编码格式偏好（按优先级排序）</div>
				<p class="text-sm text-muted-foreground">排在前面的编码格式优先级更高</p>
				<div class="space-y-2">
					<For each={codecs()}>
						{(codec, i) => (
							<div class="flex items-center gap-2 rounded-lg border p-3">
								<Badge variant="secondary">{i() + 1}</Badge>
								<span class="flex-1 font-medium">{codec}</span>
								<div class="flex gap-1">
									<Button
										size="sm"
										variant="outline"
										aria-label={`上移 ${codec}`}
										disabled={props.disabled || i() === 0}
										onClick={() => move(i(), -1)}
									>
										↑
									</Button>
									<Button
										size="sm"
										variant="outline"
										aria-label={`下移 ${codec}`}
										disabled={props.disabled || i() === codecs().length - 1}
										onClick={() => move(i(), 1)}
									>
										↓
									</Button>
									<Button
										variant="destructive"
										size="sm"
										aria-label={`删除 ${codec}`}
										disabled={props.disabled}
										onClick={() => patch({ codecs: codecs().filter((_, n) => n !== i()) })}
									>
										×
									</Button>
								</div>
							</div>
						)}
					</For>
				</div>
				<Show when={codecs().length < 3}>
					<div class="space-y-2">
						<div class="label">添加编码格式</div>
						<div class="flex gap-2">
							<For each={['AV1', 'HEV', 'AVC']}>
								{(codec) =>
									!codecs().includes(codec) && (
										<Button
											variant="outline"
											size="sm"
											disabled={props.disabled}
											onClick={() => patch({ codecs: [...codecs(), codec] })}
										>
											+ {codec}
										</Button>
									)
								}
							</For>
						</div>
					</div>
				</Show>
				{warning() && <p class="text-sm text-orange-600">{warning()}</p>}
			</div>
			<hr />
			<div class="space-y-4">
				<div class="label">特殊流排除选项</div>
				<p class="text-sm text-muted-foreground">排除某些类型的特殊流</p>
				<For each={flags}>
					{([key, label]) => (
						<div class="flex items-center gap-2">
							<Toggle
								id={key}
								disabled={props.disabled}
								checked={value()[key]}
								onChange={(v) => patch({ [key]: v })}
							/>
							<label for={key} class="label">
								{label}
							</label>
						</div>
					)}
				</For>
			</div>
		</div>
	);
}
