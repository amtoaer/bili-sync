import { request } from './client';
import type * as T from './types';

// 导出 API 方法的便捷函数
export const api = {
	dashboard: (signal: AbortSignal) => request<T.DashBoardResponse>('/dashboard', { signal }),
	trigger: () => request<boolean>('/task/download', { method: 'POST' }),
	config: (signal?: AbortSignal, candidate?: string) =>
		request<T.Config>('/config', { signal, candidate }),
	save: (body: T.Config) => request<T.Config>('/config', { method: 'PUT', body }),
	testNotifier: (body: T.Notifier) =>
		request<null>('/config/notifiers/ping', { method: 'POST', body }),
	qr: (signal: AbortSignal) =>
		request<T.QrcodeGenerateResponse>('/login/qrcode/generate', { method: 'POST', signal }),
	poll: (qrcode_key: string, signal: AbortSignal) =>
		request<T.QrcodePollResponse>('/login/qrcode/poll', { params: { qrcode_key }, signal }),
	sources: (signal: AbortSignal) => request<T.VideoSourcesResponse>('/video-sources', { signal }),
	videos: (params: T.VideosRequest, signal: AbortSignal) =>
		request<T.VideosResponse>('/videos', { params, signal }),
	video: (id: number, signal: AbortSignal) => request<T.VideoResponse>(`/videos/${id}`, { signal }),
	reset: (id: number, force: boolean) =>
		request<T.ResetVideoResponse>(`/videos/${id}/reset-status`, {
			method: 'POST',
			body: { force }
		}),
	clear: (id: number) =>
		request<T.ClearAndResetVideoResponse>(`/videos/${id}/clear-and-reset-status`, {
			method: 'POST'
		}),
	resetMany: (body: T.ResetFilteredVideoStatusRequest) =>
		request<T.ResetFilteredVideosResponse>('/videos/reset-status', { method: 'POST', body }),
	update: (id: number, body: T.UpdateVideoStatusRequest) =>
		request<T.UpdateVideoStatusResponse>(`/videos/${id}/update-status`, { method: 'POST', body }),
	updateMany: (body: T.UpdateFilteredVideoStatusRequest) =>
		request<T.UpdateFilteredVideoStatusResponse>('/videos/update-status', { method: 'POST', body }),
	sourceDetails: (signal: AbortSignal) =>
		request<T.VideoSourcesDetailsResponse>('/video-sources/details', { signal }),
	editSource: (group: T.SourceGroup, id: number, body: T.UpdateVideoSourceRequest) =>
		request<T.UpdateVideoSourceResponse>(`/video-sources/${group}/${id}`, { method: 'PUT', body }),
	remove: (group: T.SourceGroup, id: number) =>
		request<boolean>(`/video-sources/${group}/${id}`, { method: 'DELETE' }),
	evaluate: (group: T.SourceGroup, id: number) =>
		request<boolean>(`/video-sources/${group}/${id}/evaluate`, { method: 'POST' }),
	sync: (group: T.SourceGroup, id: number, delete_local: boolean) =>
		request<T.FullSyncVideoSourceResponse>(`/video-sources/${group}/${id}/full-sync`, {
			method: 'POST',
			body: { delete_local }
		}),
	defaultPath: (group: T.SourceGroup, name: string, id: number, signal: AbortSignal) =>
		request<string>(`/video-sources/${group}/default-path`, { params: { name, id }, signal }),
	addFavorite: (body: T.InsertFavoriteRequest) =>
		request<boolean>('/video-sources/favorites', { method: 'POST', body }),
	addCollection: (body: T.InsertCollectionRequest) =>
		request<boolean>('/video-sources/collections', { method: 'POST', body }),
	addSubmission: (body: T.InsertSubmissionRequest) =>
		request<boolean>('/video-sources/submissions', { method: 'POST', body }),
	favorites: (signal: AbortSignal) => request<T.FavoritesResponse>('/me/favorites', { signal }),
	collections: (page_num: number, signal: AbortSignal) =>
		request<T.CollectionsResponse>('/me/collections', {
			params: { page_num, page_size: 50 },
			signal
		}),
	uppers: (page_num: number, name: string, signal: AbortSignal) =>
		request<T.UppersResponse>('/me/uppers', {
			params: { page_num, page_size: 50, name: name || undefined },
			signal
		})
};
