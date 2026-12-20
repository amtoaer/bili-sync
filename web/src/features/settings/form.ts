import { FormApi, FieldApi } from '@tanstack/form-core';
import { createMemo, createSignal, onCleanup } from 'solid-js';
import { draft, sectionFor, validate, type Draft, type SectionKey } from './schema';
import { equal } from './merge';
import type { Config } from '~/api/types';

export function createSettingsForm(config: Config, save: (v: Draft) => Promise<void>) {
	const [tab, select] = createSignal<SectionKey>('basic');
	const defaults = draft(config);
	const [initial, setInitial] = createSignal(defaults);
	const [blurred, mark] = createSignal(new Set<string>());
	const api = new FormApi({
		defaultValues: defaults,
		validators: {
			onSubmit: ({ value }) => {
				const errors = validate(value);
				return Object.keys(errors).length ? { form: errors } : undefined;
			}
		},
		onSubmit: ({ value }) => save(value),
		onSubmitInvalid: ({ value }) => {
			const [first] = Object.keys(validate(value));
			if (!first) return;
			select(sectionFor(first));
			requestAnimationFrame(() => {
				const input = document.getElementById(
					first.startsWith('notifiers.') ? `notifier-${first.split('.')[1]}` : first
				);
				input?.focus();
				input?.scrollIntoView({ block: 'center' });
			});
		}
	});
	onCleanup(api.mount());
	// 字段随页面而非标签面板注册，隐藏的标签仍参与校验。
	for (const name of Object.keys(api.state.values) as (keyof Draft)[]) {
		const field = new FieldApi({ form: api, name });
		onCleanup(field.mount());
	}
	const [state, setState] = createSignal(api.state);
	const subscription = api.store.subscribe(() => setState(api.state));
	onCleanup(() => subscription.unsubscribe());
	const values = createMemo(() => state().values);
	const dirty = createMemo(() => state().isDirty && !equal(initial(), values()));
	const errors = createMemo(() => {
		const showAll = state().submissionAttempts > 0;
		const touched = blurred();
		if (!showAll && !touched.size) return {} as Record<string, string>;
		return Object.fromEntries(
			Object.entries(validate(values())).filter(([name]) => showAll || touched.has(name))
		);
	});
	function reset(base: Draft, next = base) {
		setInitial(base);
		mark(new Set<string>());
		api.reset(base);
		for (const name of Object.keys(base) as (keyof Draft)[]) {
			if (!equal(base[name], next[name])) api.setFieldValue(name, next[name]);
		}
	}
	return {
		api,
		tab,
		select,
		initial,
		values,
		errors,
		dirty,
		reset,
		busy: () => state().isSubmitting,
		blur: (path: string) => mark((prev) => new Set(prev).add(path)),
		count: (tab: SectionKey) => Object.keys(errors()).filter((k) => sectionFor(k) === tab).length,
		submit: () => {
			if (!api.state.isSubmitting) void api.handleSubmit();
		}
	};
}
export type SettingsForm = ReturnType<typeof createSettingsForm>;
