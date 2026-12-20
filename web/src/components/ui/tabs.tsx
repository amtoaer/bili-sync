import * as Tabs from '@ui-sdk/solid/tabs';
import { For } from 'solid-js';
import type { JSX } from '@solidjs/web';
export function Sections<T extends string>(props: {
	items: readonly { key: T; title: string }[];
	current: T;
	change: (key: T) => void;
	errors?: (key: T) => number;
	children: JSX.Element;
}) {
	return (
		<Tabs.Tabs
			value={props.current}
			onValueChange={(key) => {
				if (key) props.change(key as T);
			}}
			class="flex w-full min-w-0 flex-col gap-2"
		>
			<Tabs.TabsList class="no-scrollbar inline-flex h-9 w-full items-center overflow-x-auto rounded-lg bg-muted p-[3px] text-muted-foreground">
				<For each={props.items}>
					{(item) => (
						<Tabs.TabsTab
							value={item.key}
							class="inline-flex h-full min-w-fit flex-1 items-center justify-center gap-1.5 rounded-md border border-transparent px-2 py-1 text-sm font-medium whitespace-nowrap text-foreground transition-all focus-visible:ring-2 data-[selected]:bg-background data-[selected]:shadow-sm dark:data-[selected]:border-input dark:data-[selected]:bg-input/30"
						>
							{item.title}
							{props.errors?.(item.key) ? (
								<span class="rounded-full bg-destructive px-1.5 text-xs text-white">
									{props.errors(item.key)}
								</span>
							) : null}
						</Tabs.TabsTab>
					)}
				</For>
			</Tabs.TabsList>
			{props.children}
		</Tabs.Tabs>
	);
}
export function Section(props: { value: string; children: JSX.Element }) {
	return (
		<Tabs.TabsPanel value={props.value} class="mt-6 min-w-0 flex-1 space-y-6 outline-none">
			{props.children}
		</Tabs.TabsPanel>
	);
}
