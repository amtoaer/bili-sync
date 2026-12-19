import { Show } from 'solid-js';
import type { JSX } from '@solidjs/web';
import * as Dialog from '@ui-sdk/solid/dialog';
import * as Alert from '@ui-sdk/solid/alert-dialog';
import * as Tip from '@ui-sdk/solid/tooltip';
import X from '@lucide/solid/icons/x';
import Info from '@lucide/solid/icons/info';
import { cn } from '~/lib/utils';
import { Button } from './controls';

const backdrop =
	'fixed inset-0 z-50 bg-black/50 duration-200 data-[open]:animate-in data-[open]:fade-in-0';
interface OverlayProps {
	title: string;
	children: JSX.Element;
	close: () => void;
	busy?: boolean;
	class?: string;
}
export function Modal(
	props: OverlayProps & { sheet?: 'left' | 'right'; description?: JSX.Element; hideTitle?: boolean }
) {
	return (
		<Dialog.Dialog
			open
			onOpenChange={(v) => {
				if (!v && !props.busy) props.close();
			}}
		>
			<Dialog.DialogBackdrop class={backdrop} />
			<Dialog.DialogContent
				class={cn(
					props.sheet
						? [
								'fixed inset-y-0 z-50 flex max-w-full flex-col gap-4 bg-background shadow-lg outline-none duration-300 data-[open]:animate-in',
								props.sheet === 'right'
									? 'right-0 w-full border-l data-[open]:slide-in-from-right'
									: 'left-0 w-72 border-r data-[open]:slide-in-from-left'
							]
						: 'panel',
					props.class
				)}
			>
				<div
					class={cn(
						'flex flex-col gap-2',
						props.sheet ? 'px-6 pt-4 pb-2' : 'text-center sm:text-left',
						props.hideTitle && 'sr-only'
					)}
				>
					<Dialog.DialogTitle class="pr-5 text-lg leading-none font-semibold">
						{props.title}
					</Dialog.DialogTitle>
					<Show when={props.description}>
						<div class="space-y-1 text-sm text-muted-foreground">{props.description}</div>
					</Show>
				</div>
				{props.children}
				<Show when={!props.hideTitle}>
					<Dialog.DialogClose
						aria-label="关闭"
						disabled={props.busy}
						class="absolute top-4 right-4 rounded-xs opacity-70 hover:opacity-100 focus-visible:ring-2"
					>
						<X class="size-4" />
					</Dialog.DialogClose>
				</Show>
			</Dialog.DialogContent>
		</Dialog.Dialog>
	);
}
export function Confirm(
	props: OverlayProps & {
		action: string;
		onConfirm: () => void;
		danger?: boolean;
		actionClass?: string;
		disabled?: boolean;
	}
) {
	return (
		<Alert.AlertDialog
			open
			onOpenChange={(v) => {
				if (!v && !props.busy) props.close();
			}}
		>
			<Alert.AlertDialogBackdrop class={backdrop} />
			<Alert.AlertDialogContent class={cn('panel', props.class)}>
				<div class="space-y-2">
					<Alert.AlertDialogTitle class="text-lg font-semibold">
						{props.title}
					</Alert.AlertDialogTitle>
					<div class="text-sm text-muted-foreground">{props.children}</div>
				</div>
				<div class="panel-footer">
					<Button variant="outline" disabled={props.busy} onClick={props.close}>
						取消
					</Button>
					<Button
						disabled={props.busy || props.disabled}
						onClick={props.onConfirm}
						variant={props.danger ? 'destructive' : 'default'}
						class={props.actionClass}
					>
						{props.action}
					</Button>
				</div>
			</Alert.AlertDialogContent>
		</Alert.AlertDialog>
	);
}
export function Tooltip(props: {
	label: string;
	children: JSX.Element;
	class?: string;
	tip?: JSX.Element;
	onClick?: () => void;
}) {
	return (
		<Tip.Tooltip delay={0}>
			<Tip.TooltipTrigger
				type="button"
				aria-label={props.label}
				onClick={props.onClick}
				class={props.class}
			>
				{props.children}
			</Tip.TooltipTrigger>
			<Tip.TooltipContent
				side="top"
				class="z-[70] max-w-xs rounded-md bg-primary px-3 py-1.5 text-xs text-primary-foreground"
			>
				{props.tip ?? props.label}
				<Tip.TooltipArrow class="size-2.5 -translate-y-1/2 rotate-45 rounded-[2px] bg-primary" />
			</Tip.TooltipContent>
		</Tip.Tooltip>
	);
}
export function Help(props: { children: JSX.Element }) {
	return (
		<Tooltip label="说明" tip={props.children} class="cursor-help text-muted-foreground">
			<Info class="size-3.5" />
		</Tooltip>
	);
}
