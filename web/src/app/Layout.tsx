import { createSignal, createEffect, For, Show, lazy, Loading, Errored, onSettled } from 'solid-js';
import { useLocation, useNavigate } from '@solidjs/router';
import type { JSX } from '@solidjs/web';
import { Toaster } from 'solid-sonner';
import Bot from '@lucide/solid/icons/bot';
import ChartPie from '@lucide/solid/icons/chart-pie';
import Database from '@lucide/solid/icons/database';
import FilePlay from '@lucide/solid/icons/file-play';
import Folders from '@lucide/solid/icons/folders';
import Heart from '@lucide/solid/icons/heart';
import Palette from '@lucide/solid/icons/palette';
import Settings from '@lucide/solid/icons/settings-2';
import Terminal from '@lucide/solid/icons/square-terminal';
import User from '@lucide/solid/icons/user';
import PanelLeft from '@lucide/solid/icons/panel-left';
import ChevronRight from '@lucide/solid/icons/chevron-right';
import { Button } from '~/components/ui/controls';

import { authToken } from '~/api/client';
import { cn } from '~/lib/utils';

const MobileDrawer = lazy(() => import('./MobileDrawer'));
const groups = [
	{
		title: '总览',
		links: [
			{ title: '仪表盘', icon: ChartPie, href: '/' },
			{ title: '日志', icon: Terminal, href: '/logs' }
		]
	},
	{
		title: '内容管理',
		links: [
			{ title: '视频', icon: FilePlay, href: '/videos' },
			{ title: '视频源', icon: Database, href: '/video-sources' }
		]
	},
	{
		title: '快捷订阅',
		links: [
			{ title: '我创建的收藏夹', icon: Heart, href: '/me/favorites' },
			{ title: '我追的合集 / 收藏夹', icon: Folders, href: '/me/collections' },
			{ title: '我关注的 UP 主', icon: User, href: '/me/uppers' }
		]
	}
];
const links = groups.flatMap((group) => group.links);
const link =
	'flex h-8 w-full items-center gap-2 rounded-md p-2 text-sm hover:bg-sidebar-accent focus-visible:ring-2 [&>svg]:size-4';
const themeKey = 'mode-watcher-mode';
export interface NavigationState {
	from?: string;
	returnTo?: string;
	scrollTop?: number;
}
export function listHref(from?: string) {
	return from && /^\/videos(?:\?|$)/.test(from) ? from : '/videos';
}
export function Layout(props: { children: JSX.Element }) {
	const location = useLocation<NavigationState>();
	const navigate = useNavigate();
	const [dark, setDark] = createSignal(document.documentElement.classList.contains('dark'));
	const [open, setOpen] = createSignal(true);
	const [drawer, setDrawer] = createSignal(false);
	const mobile = matchMedia('(max-width: 767px)');
	const toggle = () => {
		if (mobile.matches) setDrawer((v) => !v);
		else {
			const next = !open();
			setOpen(next);
			document.cookie = `sidebar:state=${next}; path=/; max-age=604800`;
		}
	};
	const close = () => setDrawer(false);
	const changeTheme = () => {
		const next = !dark();
		localStorage.setItem(themeKey, next ? 'dark' : 'light');
		setDark(next);
		close();
	};
	createEffect(dark, (v) => {
		document.documentElement.classList.toggle('dark', v);
		document.documentElement.style.colorScheme = v ? 'dark' : 'light';
	});
	onSettled(() => {
		const system = matchMedia('(prefers-color-scheme: dark)');
		const sync = () => {
			const v = localStorage.getItem(themeKey);
			setDark(v === 'dark' || (v !== 'light' && system.matches));
		};
		function shortcut(e: KeyboardEvent) {
			if (e.key === 'b' && (e.ctrlKey || e.metaKey)) {
				e.preventDefault();
				toggle();
			}
		}
		window.addEventListener('keydown', shortcut);
		window.addEventListener('storage', sync);
		system.addEventListener('change', sync);
		mobile.addEventListener('change', close);
		return () => {
			window.removeEventListener('keydown', shortcut);
			window.removeEventListener('storage', sync);
			system.removeEventListener('change', sync);
			mobile.removeEventListener('change', close);
		};
	});
	const settings = () => location.pathname === '/settings';
	const detail = () => location.pathname.startsWith('/video/');
	const title = () =>
		settings()
			? '设置'
			: detail()
				? '视频详情'
				: (links.find((l) => l.href === location.pathname)?.title ?? '页面不存在');
	let main!: HTMLDivElement;
	createEffect(
		() => [location.pathname, title()] as const,
		([path, label]) => {
			main.scrollTop = 0;
			close();
			document.title = `${path === '/video-sources' ? '视频源管理' : path === '/videos' ? '主页' : label} - Bili Sync`;
		}
	);
	function Sidebar() {
		return (
			<div class="flex h-full flex-col bg-sidebar text-sidebar-foreground">
				<div class="p-2">
					<a
						href="/"
						onClick={close}
						class="flex h-12 items-center gap-2 rounded-md p-2 text-sm hover:bg-sidebar-accent"
					>
						<div class="flex size-8 items-center justify-center rounded-lg bg-sidebar-primary text-sidebar-primary-foreground">
							<Bot class="size-4" />
						</div>
						<div class="grid flex-1 text-left leading-tight">
							<span class="font-medium">Bili Sync</span>
							<span class="text-xs">后台管理系统</span>
						</div>
					</a>
				</div>
				<nav class="min-h-0 flex-1 overflow-auto p-2">
					<For each={groups}>
						{(group) => (
							<>
								<div class="flex h-10 items-center px-2 text-xs font-medium text-sidebar-foreground/70">
									{group.title}
								</div>
								<div class="flex flex-col gap-1">
									<For each={group.links}>
										{(item) => (
											<a href={item.href} onClick={close} class={link}>
												<item.icon />
												{item.title}
											</a>
										)}
									</For>
								</div>
							</>
						)}
					</For>
				</nav>
				<div class="flex flex-col gap-2 p-2">
					<hr class="mx-2 border-sidebar-border" />
					<div class="space-y-1">
						<button type="button" class={link} onClick={changeTheme}>
							<Palette />
							{dark() ? '暗色' : '亮色'}
						</button>
						<a href="/settings" class={link} onClick={close}>
							<Settings />
							设置
						</a>
					</div>
				</div>
			</div>
		);
	}
	return (
		<div class="flex min-h-svh w-full bg-sidebar">
			<Toaster
				position="top-center"
				duration={3000}
				theme={dark() ? 'dark' : 'light'}
				class="toaster group"
				style={{
					'--normal-bg': 'var(--popover)',
					'--normal-text': 'var(--popover-foreground)',
					'--normal-border': 'var(--border)'
				}}
			/>
			<aside
				class={cn(
					'hidden shrink-0 overflow-hidden transition-[width] duration-200 ease-linear md:block',
					open() ? 'w-64' : 'w-0'
				)}
				inert={!open()}
			>
				<div class="h-dvh w-64 p-2">
					<Sidebar />
				</div>
			</aside>
			<Show when={drawer()}>
				<Loading>
					<MobileDrawer close={close}>
						<Sidebar />
					</MobileDrawer>
				</Loading>
			</Show>
			<main
				class={cn(
					'relative flex h-dvh min-w-0 flex-1 flex-col bg-background md:m-2 md:h-[calc(100dvh-1rem)] md:rounded-xl md:shadow-sm',
					open() && 'md:ml-0'
				)}
			>
				<header class="flex h-16 shrink-0 items-center gap-2 px-4">
					<Button
						aria-label="切换侧栏"
						aria-keyshortcuts="Control+b Meta+b"
						variant="ghost"
						size="icon"
						class="-ml-1 size-7"
						onClick={toggle}
					>
						<PanelLeft />
					</Button>
					<div class="mr-2 h-4 w-px bg-border" />
					<nav class="hidden items-center gap-2.5 text-sm md:flex">
						<Show when={detail()}>
							<a
								class="text-muted-foreground hover:text-foreground"
								href={listHref(location.state?.from)}
								onClick={(e) => {
									if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
									e.preventDefault();
									navigate(listHref(location.state?.from), {
										state: { scrollTop: location.state?.scrollTop }
									});
								}}
							>
								视频
							</a>
							<ChevronRight class="size-3.5 text-muted-foreground" />
						</Show>
						{title()}
					</nav>
				</header>
				<div
					ref={(el) => {
						main = el;
					}}
					id="main"
					class="w-full overflow-y-auto px-6 py-2 [scrollbar-gutter:stable] [scrollbar-width:thin]"
				>
					<Errored
						fallback={(_, reset) => (
							<div class="empty">
								页面加载失败{' '}
								<Button variant="outline" onClick={() => reset()}>
									重试
								</Button>
							</div>
						)}
					>
						<Loading fallback={<div class="empty">加载中...</div>}>
							<Show
								when={settings() || authToken()}
								fallback={
									<div class="empty space-y-4">
										<p>请先进行前端认证以加载数据</p>
										<Button
											onClick={() =>
												navigate('/settings', {
													state: { returnTo: location.pathname + location.search }
												})
											}
										>
											前往设置认证
										</Button>
									</div>
								}
							>
								{props.children}
							</Show>
						</Loading>
					</Errored>
				</div>
			</main>
		</div>
	);
}
