import type { JSX } from '@solidjs/web';
import { Show } from 'solid-js';
import { Input, Password, Toggle } from '~/components/ui/controls';
import { Help } from '~/components/ui/overlays';
import type { SettingsForm } from './form';
interface Common {
	form: SettingsForm;
	path: string;
	label: string;
	placeholder?: string;
	help?: JSX.Element;
	disabled?: boolean;
	hint?: string;
	class?: string;
}
type FieldProps = Common &
	(
		| { value: string; set: (value: string) => void; secret?: boolean; numeric?: false }
		| {
				value: number;
				set: (value: number) => void;
				numeric: true;
				step?: number;
				warning?: string;
		  }
	);
export function Field(p: FieldProps) {
	const error = () => p.form.errors()[p.path];
	const control = {
		get id() {
			return p.path;
		},
		get disabled() {
			return p.disabled;
		},
		get placeholder() {
			return p.placeholder;
		},
		get 'aria-invalid'() {
			return error() ? ('true' as const) : undefined;
		},
		get 'aria-describedby'() {
			return error() ? p.path + '-error' : undefined;
		},
		onBlur: (event: FocusEvent) => {
			// 点击保存时由 submit 一次性校验，避免失焦插入错误提示推开鼠标下的按钮。
			if (event.relatedTarget instanceof HTMLButtonElement && event.relatedTarget.type === 'submit')
				return;
			p.form.blur(p.path);
		}
	};
	return (
		<div class={`space-y-2 ${p.class ?? ''}`}>
			<div class="flex items-center gap-1">
				<label class="label" for={p.path}>
					{p.label}
				</label>
				<Show when={p.help}>
					<Help>{p.help}</Help>
				</Show>
			</div>
			{p.numeric ? (
				<Input
					{...control}
					type="number"
					step={p.step ?? 1}
					value={Number.isFinite(p.value) ? p.value : ''}
					onInput={(e) => p.set(e.currentTarget.valueAsNumber)}
				/>
			) : p.secret ? (
				<Password {...control} value={p.value} onInput={(e) => p.set(e.currentTarget.value)} />
			) : (
				<Input {...control} value={p.value} onInput={(e) => p.set(e.currentTarget.value)} />
			)}
			<Show
				when={error()}
				fallback={p.numeric && p.warning && <p class="text-xs text-orange-600">{p.warning}</p>}
			>
				<p role="alert" class="text-xs text-destructive" id={p.path + '-error'}>
					{error()}
				</p>
			</Show>
			{p.hint && <p class="hint">{p.hint}</p>}
		</div>
	);
}
export function Flag(p: {
	id: string;
	label: string;
	checked: boolean;
	set: (v: boolean) => void;
	help?: JSX.Element;
}) {
	return (
		<div class="flex items-center gap-2">
			<Toggle id={p.id} checked={p.checked} onChange={p.set} />
			<label class="label" for={p.id}>
				{p.label}
			</label>
			<Show when={p.help}>
				<Help>{p.help}</Help>
			</Show>
		</div>
	);
}
