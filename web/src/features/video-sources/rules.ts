import type { RuleTarget, RuleField, Rule } from '~/api/types';
export const fields = {
	title: '标题',
	tags: '标签',
	favTime: '收藏时间',
	pubTime: '发布时间',
	pageCount: '视频分页数量',
	sumVideoLength: '视频总时长',
	multiUpper: '联合投稿'
};
export function kind(field: RuleField) {
	if (field === 'pageCount' || field === 'sumVideoLength') return 'number';
	if (field === 'favTime' || field === 'pubTime') return 'datetime-local';
	return field === 'multiUpper' ? 'boolean' : 'text';
}
export function operators(field: RuleField): Record<string, string> {
	switch (kind(field)) {
		case 'text':
			return {
				equals: '等于',
				contains: '包含',
				icontains: '包含（不区分大小写）',
				prefix: '以...开头',
				suffix: '以...结尾',
				matchesRegex: '匹配正则'
			};
		case 'number':
			return { equals: '等于', greaterThan: '大于', lessThan: '小于', between: '范围' };
		case 'datetime-local':
			return { equals: '等于', greaterThan: '晚于', lessThan: '早于', between: '时间范围' };
		case 'boolean':
			return { equals: '等于' };
	}
}
export interface DraftCondition {
	field: RuleField;
	operator: string;
	first: string;
	last: string;
	not: boolean;
	original?: RuleTarget;
}
export type DraftRule = DraftCondition[][];
function unpack(target: RuleTarget): DraftCondition {
	// 嵌套的 not
	if (target.field === 'not') {
		const inner = unpack(target.rule);
		return { ...inner, not: !inner.not, original: target };
	}
	const { operator, value } = target.rule;
	const [first, last] = Array.isArray(value) ? value : [value];
	return {
		field: target.field,
		operator,
		first: String(first),
		last: String(last ?? ''),
		not: false,
		original: target
	};
}
export function draftRule(rule: Rule | null) {
	return rule?.map((group) => group.map(unpack)) ?? [];
}
export function conditionError(row: DraftCondition) {
	if (row.original) return '';
	const type = kind(row.field);
	const range = row.operator === 'between';
	const inputs = range ? [row.first, row.last] : [row.first];
	if (inputs.some((value) => !value)) return '请填写条件值';
	if (type === 'number' && inputs.some((v) => !/^\d+$/.test(v) || !Number.isSafeInteger(Number(v))))
		return '请输入非负整数';
	if (range && (type === 'number' ? Number(row.first) > Number(row.last) : row.first > row.last))
		return '结束值不能小于起始值';
	return '';
}
function pack(row: DraftCondition): RuleTarget {
	if (row.original) return row.original;
	function parse(text: string) {
		switch (kind(row.field)) {
			case 'boolean':
				return text === 'true';
			case 'number':
				return Number(text);
			case 'datetime-local':
				return text.length === 16 ? text + ':00' : text; // 前端选择器只能精确到分钟，此处附加额外的 :00 以满足后端传参条件
			case 'text':
				return text;
		}
	}
	const value = row.operator === 'between' ? [parse(row.first), parse(row.last)] : parse(row.first);
	const target: RuleTarget = { field: row.field, rule: { operator: row.operator, value } };
	return row.not ? { field: 'not', rule: target } : target;
}
export function serializeRule(groups: DraftRule): Rule | null {
	return groups.length ? groups.map((g) => g.map(pack)) : null;
}
