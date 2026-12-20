import './app.css';
import { render } from '@solidjs/web';
import { lazy } from 'solid-js';
import { createRouter } from '@solidjs/router';
import { Layout } from './app/Layout';
const subscriptions = lazy(() => import('./features/subscriptions/Subscriptions'));
const Router = createRouter({
	routes: [
		{ path: '/', component: lazy(() => import('./features/dashboard/Dashboard')) },
		{ path: '/logs', component: lazy(() => import('./features/logs/Logs')) },
		{ path: '/videos', component: lazy(() => import('./features/videos/Videos')) },
		{ path: '/video/:id', component: lazy(() => import('./features/videos/Detail')) },
		{
			path: '/video-sources',
			component: lazy(() => import('./features/video-sources/VideoSources'))
		},
		{ path: '/me/favorites', component: subscriptions },
		{ path: '/me/collections', component: subscriptions },
		{ path: '/me/uppers', component: subscriptions },
		{ path: '/settings', component: lazy(() => import('./features/settings/Settings')) },
		{
			path: '*404',
			component: () => (
				<div class="empty">
					页面不存在，
					<a href="/" class="underline">
						返回首页
					</a>
				</div>
			)
		}
	]
});
render(
	() => <Router>{(props) => <Layout>{props.children}</Layout>}</Router>,
	document.getElementById('app')!
);
