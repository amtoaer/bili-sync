import type {
	VideoFilters,
	VideoInfo,
	VideoSourcesResponse,
	VideoResponse,
	ResetVideoResponse,
	StatusUpdate
} from '~/api/types';
import { sources } from '~/lib/sources';
import type { SourceType } from '~/lib/sources';

export const statusLabels = { failed: '仅失败', succeeded: '仅成功', waiting: '仅等待' };
export const validationLabels = { normal: '有效', skipped: '跳过', invalid: '失效' };
export const pageSize = 20;
const keys = new Set([
	'query',
	'page',
	'created_from',
	'created_to',
	'status_filter',
	'validation_filter',
	...sources.map((s) => s.type)
]);
function asOption<T extends string>(
	value: string | null,
	options: Record<T, string>
): T | undefined {
	return value && Object.hasOwn(options, value) ? (value as T) : undefined;
}
export function dateTime(text: string) {
	return text.length === 16 ? text + ':00' : text;
}
function isTime(text: string) {
	if (!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d$/.test(text)) return false;
	const date = new Date(text + 'Z');
	return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 19) === text;
}
export interface Selection {
	filters: VideoFilters;
	page: number;
	unsafe: boolean;
}
// 支持从 URL 里还原状态筛选
export function parseSearch(search: string): Selection {
	const p = new URLSearchParams(search);
	const filters: VideoFilters = {};
	let unsafe = [...p.keys()].some((k) => !keys.has(k) || p.getAll(k).length !== 1);
	const rawPage = p.get('page') ?? '0';
	const page = Number(rawPage);
	if (!/^\d+$/.test(rawPage) || !Number.isSafeInteger(page * pageSize)) unsafe = true;
	const query = p.get('query');
	if (query?.trim()) filters.query = query;
	else if (query !== null) unsafe = true;
	let hasSource = false;
	for (const src of sources) {
		const raw = p.get(src.type);
		if (raw === null) continue;
		if (hasSource || !/^\d+$/.test(raw) || Number(raw) < 1 || Number(raw) > 2147483647) {
			unsafe = true;
			continue;
		}
		filters[src.type] = Number(raw);
		hasSource = true;
	}
	const status = asOption(p.get('status_filter'), statusLabels);
	if (status) filters.status_filter = status;
	else if (p.has('status_filter')) unsafe = true;
	const validation = asOption(p.get('validation_filter'), validationLabels);
	if (validation) filters.validation_filter = validation;
	else if (p.has('validation_filter')) unsafe = true;
	for (const key of ['created_from', 'created_to'] as const) {
		const raw = p.get(key);
		if (raw !== null) {
			const text = dateTime(raw);
			if (isTime(text)) filters[key] = text;
			else unsafe = true;
		}
	}
	if (filters.created_from && filters.created_to && filters.created_from > filters.created_to)
		unsafe = true;
	return { filters, page: unsafe ? 0 : page, unsafe };
}
export function listUrl(filters: VideoFilters, page = 0) {
	const p = new URLSearchParams();
	if (page > 0) p.set('page', String(page));
	for (const [k, v] of Object.entries(filters))
		if (v !== undefined && String(v).trim()) p.set(k, String(v));
	return p.size ? `/videos?${p}` : '/videos';
}
export function withSource(filters: VideoFilters, type?: SourceType, id?: number) {
	const next = { ...filters };
	for (const s of sources) delete next[s.type];
	delete next.query;
	if (type) next[type] = id;
	return next;
}
export function sourceLabel(f: VideoFilters, list: VideoSourcesResponse) {
	const src = sources.find((s) => f[s.type] != null);
	if (!src) return null;
	const name = list[src.type].find((v) => v.id === f[src.type])?.name;
	return name ? { ...src, name } : null;
}
export function videoSource(v: VideoInfo, list: VideoSourcesResponse) {
	return sourceLabel(
		{
			collection: v.collection_id ?? undefined,
			favorite: v.favorite_id ?? undefined,
			submission: v.submission_id ?? undefined,
			watch_later: v.watch_later_id ?? undefined
		},
		list
	);
}
// 获取筛选条件的显示数组
export function describe(f: VideoFilters, list: VideoSourcesResponse) {
	const parts: string[] = [];
	if (f.query) parts.push(`搜索词："${f.query}"`);
	const source = sourceLabel(f, list);
	if (source) parts.push(`${source.title}：${source.name}`);
	if (f.status_filter) parts.push(`状态：${statusLabels[f.status_filter]}`);
	if (f.validation_filter) parts.push(`有效性：${validationLabels[f.validation_filter]}`);
	if (f.created_from || f.created_to)
		parts.push(
			`创建时间：${f.created_from?.replace('T', ' ') || '不限'} 至 ${f.created_to?.replace('T', ' ') || '不限'}`
		);
	return parts;
}
// 视频任务名称（与后端 VideoStatus 对应）
export const videoTasks = ['视频封面', '视频信息', 'UP 主头像', 'UP 主信息', '分页下载'];
// 分页任务名称（与后端 PageStatus 对应）
export const pageTasks = ['视频封面', '视频内容', '视频信息', '视频弹幕', '视频字幕'];
export function overall(video: VideoInfo, status: number[]) {
	// 视频属性表明已失效，或由于各种条件判断（充电视频等）判定为无效的情况
	if (!video.valid) return { text: '失效', style: 'bg-gray-100 text-gray-700' };
	// 被过滤规则排除，显示为“跳过”
	if (!video.should_download) return { text: '跳过', style: 'bg-gray-100 text-gray-700' };
	// 全部完成，显示为“完成”
	if (status.every((n) => n === 7))
		return { text: '完成', style: 'bg-emerald-700 text-emerald-100' };
	// 出现了失败，显示为“失败”
	if (status.some((n) => n !== 7 && n !== 0))
		return { text: '失败', style: 'bg-rose-700 text-rose-100' };
	// 还未开始，显示为“等待”
	return { text: '等待', style: 'bg-yellow-700 text-yellow-100' };
}
// 获取状态显示信息
export function statusText(value: number | null) {
	return value === null
		? '无修改'
		: value === 7
			? '已完成'
			: value === 0
				? '未开始'
				: `失败${value}次`;
}
// 状态选项：null 表示未选择，0 表示未开始，7 表示已完成
export type Change = null | 0 | 7;
export function changes(values: Change[]): StatusUpdate[] {
	return values.flatMap((v, i) => (v === null ? [] : [{ status_index: i, status_value: v }]));
}
export function applyReset(before: VideoResponse, result: ResetVideoResponse): VideoResponse {
	// 重置仅返回被修改的分页，不等于视频的完整分页列表。
	const changed = new Map(result.pages.map((p) => [p.id, p]));
	return { video: result.video, pages: before.pages.map((p) => changed.get(p.id) ?? p) };
}
export function openBili(bvid: string) {
	window.open(
		`https://www.bilibili.com/video/${encodeURIComponent(bvid)}/`,
		'_blank',
		'noopener,noreferrer'
	);
}
