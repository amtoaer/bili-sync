import { it, expect } from 'vitest';
import {
	draft,
	serialize,
	validate,
	headerError,
	notifierSchema
} from '~/features/settings/schema';
import { mergeDraft } from '~/features/settings/merge';
import { config } from './fixtures';
import { safeParse } from 'valibot';

it('保留嵌套字段、空选项和版本，区分间隔与 Cron', () => {
	const original = config();
	const data = draft(original);
	expect(validate(data)).toEqual({});
	expect(serialize(data, original)).toEqual(original);
	data.interval = '0 0 2 * * *';
	data.concurrent_limit.rate_limit = null;
	data.concurrent_limit.video = 30;
	expect(validate(data)).toEqual({});
	expect(serialize(data, original).interval).toBe(data.interval);
	expect(original.concurrent_limit.video).toBe(3);
});
it.each(['', '60', '-1', 'a', '30.5', '1e3', '0 2 * * *'])('拒绝无效间隔 %s', (text) => {
	expect(validate({ ...draft(config()), interval: text }).interval).toBeTruthy();
});
it('校验不可见标签、数字、认证、动态数组和条件字段', () => {
	const data = draft(config());
	data.credential.sessdata = '';
	data.auth_token = 'bad\n';
	data.upper_path = 'relative';
	data.danmaku_option.opacity = 256;
	data.concurrent_limit.page = 0;
	data.download_chunk_size = 257;
	data.danmaku_update_policy = {
		enabled: true,
		milestones: [
			{ type: 'once', at_days: 3 },
			{ type: 'periodic', until_days: 3, interval_hours: 0 }
		]
	};
	expect(Object.keys(validate(data))).toEqual(
		expect.arrayContaining([
			'credential.sessdata',
			'auth_token',
			'upper_path',
			'danmaku_option.opacity',
			'concurrent_limit.page',
			'download_chunk_size',
			'danmaku_update_policy.milestones.1.interval_hours',
			'danmaku_update_policy.milestones.1.until_days'
		])
	);
	data.danmaku_update_policy.enabled = false;
	expect(Object.keys(validate(data)).some((k) => k.startsWith('danmaku_update'))).toBe(false);
});
it('不混合新旧凭证，冲突字段采用服务端值', () => {
	const base = draft(config());
	const local = structuredClone(base);
	const remote = structuredClone(base);
	local.video_name = 'local';
	local.credential.buvid3 = 'local';
	remote.credential.sessdata = 'remote';
	remote.version++;
	local.concurrent_limit.video = 11;
	remote.concurrent_limit.page = 5;
	const { value, conflicts } = mergeDraft(base, local, remote);
	expect(conflicts).toEqual(['credential']);
	expect(value.credential).toEqual(remote.credential);
	expect(value.version).toBe(1);
	expect(value.video_name).toBe('local');
	expect(value.concurrent_limit).toMatchObject({ page: 5, video: 11 });
});
it('通知器按类型校验，拒绝重复或不完整的请求头', () => {
	expect(
		headerError([
			{ key: 'A', value: '1' },
			{ key: 'a', value: '2' }
		])
	).toBeTruthy();
	expect(headerError([{ key: 'A', value: 'name\nvalue' }])).toBeTruthy();
	expect(safeParse(notifierSchema, { type: 'webhook', url: 'file:///etc' }).success).toBe(false);
	expect(
		safeParse(notifierSchema, {
			type: 'telegram',
			bot_token: ' ',
			chat_id: '42',
			skip_image: false
		}).success
	).toBe(false);
	expect(
		safeParse(notifierSchema, {
			type: 'smtp',
			host: 'mail',
			from: 'a@b.c',
			to: 'a@example.com',
			username: '',
			password: '',
			encryption: 'starttls',
			port: 587
		}).success
	).toBe(true);
});
