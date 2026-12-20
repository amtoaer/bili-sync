import * as v from 'valibot';
import type { Config, DanmakuUpdateMilestone, Notifier } from '~/api/types';
import { absolutePath } from '~/lib/path';

export type Draft = Omit<Config, 'interval' | 'notifiers'> & {
	interval: string;
	notifiers: Notifier[];
};
export function draft(config: Config): Draft {
	// 根据 interval 的类型初始化输入框
	const copy = structuredClone(config);
	return {
		...copy,
		interval: String(config.interval),
		notifiers: copy.notifiers ?? []
	};
}
export function serialize(value: Draft, initial: Config): Config {
	// 保存前根据输入内容判断类型
	const raw = value.interval.trim();
	// 纯数字，作为 Interval
	// 非数字，作为 Cron 表达式
	return {
		...value,
		interval: /^\d+$/.test(raw) ? Number(raw) : raw,
		notifiers: value.notifiers.length || initial.notifiers !== null ? value.notifiers : null
	};
}
export const sections = [
	{ key: 'basic', title: '基本设置' },
	{ key: 'auth', title: 'B站认证' },
	{ key: 'filter', title: '视频处理' },
	{ key: 'danmaku', title: '弹幕渲染' },
	{ key: 'notifiers', title: '通知设置' },
	{ key: 'advanced', title: '高级设置' }
] as const;
export type SectionKey = (typeof sections)[number]['key'];
export function sectionFor(path: string): SectionKey {
	const root = path.split('.')[0];
	if (root === 'credential') return 'auth';
	if (['danmaku_update_policy', 'filter_option', 'skip_option'].includes(root)) return 'filter';
	if (root === 'danmaku_option') return 'danmaku';
	if (root === 'notifiers' || root === 'ignore_common_errors') return 'notifiers';
	if (['download_chunk_size', 'concurrent_limit', 'nfo_time_type'].includes(root))
		return 'advanced';
	return 'basic';
}
export function endDay(m: DanmakuUpdateMilestone) {
	return m.type === 'once' ? m.at_days : m.until_days;
}
export function tokenValid(token: string) {
	return /^[\x21-\x7e](?:[\x20-\x7e]*[\x21-\x7e])?$/.test(token);
}
const required = (message: string) =>
	v.pipe(
		v.string(message),
		v.check((x) => !!x.trim(), message)
	);
const numeric = v.pipe(v.number('请填写数字'), v.finite('请填写有效数字'));
function integer(min: number, max = Number.MAX_SAFE_INTEGER) {
	return v.pipe(
		numeric,
		v.integer('请输入整数'),
		v.minValue(min, `不能小于 ${min}`),
		v.maxValue(max, `不能大于 ${max}`)
	);
}
const positive = integer(1);
const decimal = v.pipe(numeric, v.gtValue(0, '必须大于 0'));
const account = required('请填写完整的 B 站凭证');
const mailbox = v.pipe(
	required('请输入邮箱地址'),
	v.check(
		(text) =>
			/^(?:[^<>\r\n]+\s*<)?[^\s<>@]+@[^\s<>@]+>?$/.test(text) &&
			text.includes('<') === text.endsWith('>'),
		'请输入有效邮箱地址'
	)
);
export const notifierSchema = v.variant('type', [
	v.object({
		type: v.literal('telegram'),
		bot_token: required('请输入 Bot Token'),
		chat_id: required('请输入 Chat ID'),
		skip_image: v.boolean()
	}),
	v.object({
		type: v.literal('webhook'),
		url: v.pipe(
			v.string(),
			v.url('请输入有效的 Webhook URL'),
			v.regex(/^https?:\/\//i, '仅支持 HTTP 或 HTTPS 地址')
		),
		template: v.nullish(v.string()),
		headers: v.nullish(
			v.pipe(
				v.record(v.string(), v.string()),
				v.check(
					(h) => !headerError(Object.entries(h).map(([key, value]) => ({ key, value }))),
					'请检查 Webhook 请求头名称和值'
				)
			)
		)
	}),
	v.object({
		type: v.literal('smtp'),
		host: required('请输入 SMTP 服务器地址'),
		port: integer(1, 65535),
		encryption: v.picklist(['none', 'tls', 'starttls']),
		username: v.string(),
		password: v.string(),
		from: mailbox,
		to: mailbox
	})
]);
const interval = v.pipe(
	required('请输入任务触发条件'),
	v.trim(),
	v.check(
		(text) => !/^\d+$/.test(text) || (Number.isSafeInteger(Number(text)) && Number(text) > 60),
		'下载任务执行间隔时间必须大于 60 秒'
	),
	v.check(
		(text) => /^\d+$/.test(text) || text.split(/\s+/).length === 6,
		'请输入大于 60 的整数秒数或 Cron 表达式（秒 分 时 日 月 周）'
	)
);
const milestone = v.variant('type', [
	v.object({ type: v.literal('once'), at_days: integer(1, 4294967295) }),
	v.object({
		type: v.literal('periodic'),
		until_days: integer(1, 4294967295),
		interval_hours: integer(1, 4294967295)
	})
]);
// 只做校验，不使用 object 解析结果覆盖整份配置，保留未编辑的服务端字段。
const schema = v.object({
	bind_address: v.pipe(
		required('请输入绑定地址'),
		v.check(
			(x) =>
				/^(?:\[[^\]]+\]|[^\s:]+):\d+$/.test(x) && Number(x.slice(x.lastIndexOf(':') + 1)) <= 65535,
			'请输入主机:端口或 [IPv6]:端口'
		)
	),
	interval,
	video_name: required('请输入视频名称模板'),
	page_name: required('请输入分页名称模板'),
	upper_path: v.pipe(
		required('请输入 UP 主头像保存路径'),
		v.check(absolutePath, '应为服务器上的绝对路径')
	),
	auth_token: v.pipe(
		v.string(),
		v.check(tokenValid, 'Token 不能为空，不能有首尾空格或非可打印 ASCII 字符')
	),
	credential: v.object({
		sessdata: account,
		bili_jct: account,
		buvid3: account,
		dedeuserid: account,
		ac_time_value: account
	}),
	danmaku_option: v.object({
		duration: decimal,
		font_size: integer(1, 4294967295),
		width_ratio: decimal,
		horizontal_gap: numeric,
		lane_size: integer(1, 4294967295),
		float_percentage: numeric,
		bottom_percentage: numeric,
		opacity: integer(0, 255),
		outline: numeric,
		time_offset: numeric
	}),
	concurrent_limit: v.object({
		video: positive,
		page: positive,
		rate_limit: v.nullish(v.object({ limit: positive, duration: positive }))
	}),
	download_chunk_size: integer(1, 256),
	notifiers: v.array(notifierSchema)
});
export type Errors = Record<string, string>;
export function validate(value: Draft) {
	const errors: Errors = {};
	const result = v.safeParse(schema, value);
	for (const issue of result.issues ?? []) errors[v.getDotPath(issue) ?? 'form'] ??= issue.message;
	const policy = value.danmaku_update_policy;
	if (policy.enabled)
		policy.milestones.forEach((item, i) => {
			const key = `danmaku_update_policy.milestones.${i}.`;
			for (const issue of v.safeParse(milestone, item).issues ?? [])
				errors[key + v.getDotPath(issue)] ??= issue.message;
			if (i && endDay(item) <= endDay(policy.milestones[i - 1]))
				errors[key + (item.type === 'once' ? 'at_days' : 'until_days')] =
					'弹幕更新的里程碑天数必须严格递增';
		});
	return errors;
}
export function headerError(rows: { key: string; value: string }[]) {
	const seen = new Set<string>();
	for (const row of rows) {
		const name = row.key.trim().toLowerCase();
		if (!name && !row.value) continue;
		if (
			!/^[!#$%&'*+.^_`|~0-9a-z-]+$/.test(name) ||
			!row.value.trim() ||
			/[^\t\x20-\x7e]/.test(row.value)
		)
			return '请填写有效的请求头名称和值';
		if (seen.has(name)) return '请求头名称不能重复';
		seen.add(name);
	}
	return '';
}
