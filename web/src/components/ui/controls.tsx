import { createSignal, omit, Show } from 'solid-js';
import type { ComponentProps, JSX } from '@solidjs/web';
import { cva, type VariantProps } from 'class-variance-authority';
import Eye from '@lucide/solid/icons/eye';
import EyeOff from '@lucide/solid/icons/eye-off';
import { cn } from '~/lib/utils';
export const buttonVariants = cva(
	"focus-visible:border-ring focus-visible:ring-ring/50 aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40 aria-invalid:border-destructive inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-md text-sm font-medium outline-none transition-all focus-visible:ring-[3px] disabled:pointer-events-none disabled:opacity-50 aria-disabled:pointer-events-none aria-disabled:opacity-50 [&_svg:not([class*='size-'])]:size-4 [&_svg]:pointer-events-none [&_svg]:shrink-0",
	{
		variants: {
			variant: {
				default: 'bg-primary text-primary-foreground shadow-xs hover:bg-primary/90',
				destructive:
					'bg-destructive shadow-xs hover:bg-destructive/90 focus-visible:ring-destructive/20 dark:focus-visible:ring-destructive/40 dark:bg-destructive/60 text-white',
				outline:
					'bg-background shadow-xs hover:bg-accent hover:text-accent-foreground dark:bg-input/30 dark:border-input dark:hover:bg-input/50 border',
				secondary: 'bg-secondary text-secondary-foreground shadow-xs hover:bg-secondary/80',
				ghost: 'hover:bg-accent hover:text-accent-foreground dark:hover:bg-accent/50',
				link: 'text-primary underline-offset-4 hover:underline'
			},
			size: {
				default: 'h-9 px-4 py-2 has-[>svg]:px-3',
				sm: 'h-8 gap-1.5 rounded-md px-3 has-[>svg]:px-2.5',
				lg: 'h-10 rounded-md px-6 has-[>svg]:px-4',
				icon: 'size-9'
			}
		},
		defaultVariants: {
			variant: 'default',
			size: 'default'
		}
	}
);
export const badgeVariants = cva(
	'focus-visible:border-ring focus-visible:ring-ring/50 aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40 aria-invalid:border-destructive inline-flex w-fit shrink-0 items-center justify-center gap-1 overflow-hidden whitespace-nowrap rounded-md border px-2 py-0.5 text-xs font-medium transition-[color,box-shadow] focus-visible:ring-[3px] [&>svg]:pointer-events-none [&>svg]:size-3',
	{
		variants: {
			variant: {
				default: 'bg-primary text-primary-foreground [a&]:hover:bg-primary/90 border-transparent',
				secondary:
					'bg-secondary text-secondary-foreground [a&]:hover:bg-secondary/90 border-transparent',
				destructive:
					'bg-destructive [a&]:hover:bg-destructive/90 focus-visible:ring-destructive/20 dark:focus-visible:ring-destructive/40 dark:bg-destructive/70 border-transparent text-white',
				outline: 'text-foreground [a&]:hover:bg-accent [a&]:hover:text-accent-foreground'
			}
		},
		defaultVariants: {
			variant: 'default'
		}
	}
);
type Buttons = ComponentProps<'button'> & VariantProps<typeof buttonVariants>;
export function Button(props: Buttons) {
	const rest = omit(props, 'variant', 'size', 'class');
	return (
		<button
			type="button"
			{...rest}
			class={cn(buttonVariants({ variant: props.variant, size: props.size }), props.class)}
		/>
	);
}
export function Badge(
	props: VariantProps<typeof badgeVariants> & { class?: string; children: JSX.Element }
) {
	return (
		<span class={cn(badgeVariants({ variant: props.variant }), props.class)}>{props.children}</span>
	);
}
type TextProps = ComponentProps<'input'>;
export function Input(props: TextProps) {
	return <input {...props} class={cn('form-control', props.class)} />;
}
export function Password(props: TextProps) {
	// 密码可见性状态
	const [visible, setVisible] = createSignal(false);
	// 切换密码可见性
	return (
		<div class="relative">
			<Input
				{...props}
				type={visible() ? 'text' : 'password'}
				class={cn('pr-10', props.class)}
				autocomplete="off"
			/>
			<button
				type="button"
				class="absolute top-1/2 right-3 -translate-y-1/2 text-muted-foreground hover:text-foreground"
				onClick={() => setVisible((v) => !v)}
				aria-label={visible() ? '隐藏密码' : '显示密码'}
			>
				<Show when={visible()} fallback={<Eye class="size-4" />}>
					<EyeOff class="size-4" />
				</Show>
			</button>
		</div>
	);
}
export function Toggle(props: {
	id?: string;
	checked: boolean;
	disabled?: boolean;
	onChange: (value: boolean) => void;
	label?: string;
}) {
	return (
		<button
			type="button"
			role="switch"
			id={props.id}
			aria-label={props.label}
			aria-checked={props.checked ? 'true' : 'false'}
			disabled={props.disabled}
			onClick={() => props.onChange(!props.checked)}
			class="inline-flex h-[1.15rem] w-8 shrink-0 items-center rounded-full border border-transparent bg-input shadow-xs transition-all outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:opacity-50 aria-checked:bg-primary"
		>
			<span
				class={cn(
					'block size-4 rounded-full bg-background transition-transform',
					props.checked
						? 'translate-x-[calc(100%-2px)] dark:bg-primary-foreground'
						: 'dark:bg-foreground'
				)}
			/>
		</button>
	);
}
export function Card(props: ComponentProps<'div'>) {
	return (
		<div
			{...props}
			class={cn(
				'bg-card text-card-foreground flex min-w-0 flex-col gap-6 rounded-xl border py-6 shadow-sm',
				props.class
			)}
		/>
	);
}
export function CardHeader(props: ComponentProps<'div'>) {
	return (
		<div
			{...props}
			class={cn('grid auto-rows-min grid-rows-[auto_auto] items-start gap-1.5 px-6', props.class)}
		/>
	);
}
export function CardContent(props: ComponentProps<'div'>) {
	return <div {...props} class={cn('px-6', props.class)} />;
}
