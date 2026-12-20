import { it, expect, describe } from 'vitest';
import {
	parseSearch,
	listUrl,
	withSource,
	describe as summary,
	applyReset,
	changes,
	overall
} from '~/features/videos/model';
import { draftRule, serializeRule, conditionError } from '~/features/video-sources/rules';
import type { Rule } from '~/api/types';
import { absolutePath, positiveId } from '~/lib/path';
import { video, source, pages } from './fixtures';

describe('视频筛选和批量操作', () => {
	it('列表与全量操作使用同一组过滤条件，不携带分页或浏览器时区', () => {
		const f = {
			query: '中文 & BV=',
			favorite: 1,
			status_filter: 'failed',
			validation_filter: 'skipped',
			created_from: '2026-03-01T00:01:00'
		} as const;
		const selection = parseSearch(listUrl(f, 3).split('?')[1]);
		expect(selection).toEqual({ filters: f, page: 3, unsafe: false });
		expect(
			summary(f, { favorite: [source], collection: [], submission: [], watch_later: [] })
		).toContain('收藏夹：收藏夹1');
		expect(withSource(f, 'submission', 7)).toEqual({
			...f,
			query: undefined,
			favorite: undefined,
			submission: 7
		});
		expect(parseSearch('').filters).toEqual({});
		expect(listUrl({})).toBe('/videos');
	});
	it.each([
		'page=-1',
		'page=0.2',
		'favorite=1&collection=1',
		'watch_later=abc',
		'query=+',
		'created_to=2025-02-29T10:30',
		'created_from=2025-01-01T13:30&created_to=2025-01-01T10:30',
		'query=a&query=b',
		'validation_filter=none',
		'status_filter=wrong',
		'misspelled=1'
	])('非法参数 %s 不得退化为全库操作', (query) => {
		expect(parseSearch(query).unsafe).toBe(true);
	});
	it('重置返回值仅是分页差量', () => {
		const next = { ...pages[0], name: 'changed' };
		expect(applyReset({ video, pages }, { video, pages: [next], resetted: true }).pages).toEqual([
			next,
			pages[1]
		]);
	});
	it('状态优先级和允许的变更', () => {
		expect(overall(video, [7, 1]).text).toBe('失败');
		expect(overall({ ...video, valid: false, should_download: false }, [7]).text).toBe('失效');
		expect(overall({ ...video, should_download: false }, [7]).text).toBe('跳过');
		expect(changes([null, 0, null, 7, null])).toEqual([
			{ status_index: 1, status_value: 0 },
			{ status_index: 3, status_value: 7 }
		]);
	});
});
describe('视频源规则', () => {
	it('保留分组、嵌套取反和 Rust 正则原文', () => {
		const input: Rule = [
			[
				{
					field: 'not',
					rule: {
						field: 'not',
						rule: { field: 'title', rule: { operator: 'matchesRegex', value: '(?i)中文' } }
					}
				},
				{ field: 'pageCount', rule: { operator: 'between', value: [0, 50] } }
			],
			[{ field: 'multiUpper', rule: { operator: 'equals', value: false } }]
		];
		const draft = draftRule(input);
		expect(serializeRule(draft)).toEqual(input);
		expect(serializeRule([])).toBeNull();
	});
	it('按字段类型输出数值、时间、取反和布尔', () => {
		const row = {
			first: '0',
			last: '30',
			field: 'sumVideoLength' as const,
			operator: 'between',
			not: true
		};
		expect(serializeRule([[row]])).toEqual([
			[
				{
					field: 'not',
					rule: { field: 'sumVideoLength', rule: { operator: 'between', value: [0, 30] } }
				}
			]
		]);
		expect(conditionError({ ...row, last: '' })).toBeTruthy();
		expect(
			serializeRule([
				[
					{
						...row,
						first: '2026-01-02T15:30',
						last: '2026-01-03T15:30:00',
						field: 'pubTime',
						not: false
					}
				]
			])?.[0][0].rule
		).toEqual({ operator: 'between', value: ['2026-01-02T15:30:00', '2026-01-03T15:30:00'] });
	});
	it('路径按服务器平台判断，ID 不能溢出', () => {
		for (const p of ['/video', 'C:\\video', '\\\\nas\\videos']) expect(absolutePath(p)).toBe(true);
		expect(absolutePath('视频')).toBe(false);
		expect(positiveId('42')).toBe(true);
		expect(positiveId('123oops')).toBe(false);
		expect(positiveId('9007199254740993')).toBe(false);
	});
});
