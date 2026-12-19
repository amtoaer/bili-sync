import type { Draft } from './schema';
function record(v: unknown): v is Record<string, unknown> {
	return typeof v === 'object' && v !== null && !Array.isArray(v);
}
export function equal(a: unknown, b: unknown): boolean {
	if (Object.is(a, b)) return true;
	if (Array.isArray(a) && Array.isArray(b))
		return a.length === b.length && a.every((x, i) => equal(x, b[i]));
	if (record(a) && record(b))
		return (
			Object.keys(a).length === Object.keys(b).length &&
			Object.keys(a).every((key) => Object.hasOwn(b, key) && equal(a[key], b[key]))
		);
	return false;
}
// 凭证、通知列表和里程碑不能拆开合并，避免混用两个账号或覆盖并发删除。
export function mergeDraft(base: Draft, local: Draft, remote: Draft) {
	const conflicts: string[] = [];
	function merge(old: unknown, mine: unknown, latest: unknown, path: string): unknown {
		if (equal(old, mine) || equal(mine, latest)) return latest;
		if (equal(old, latest)) return mine;
		if (path !== 'credential' && record(old) && record(mine) && record(latest)) {
			return Object.fromEntries(
				Object.keys(latest).map((key) => [
					key,
					merge(old[key], mine[key], latest[key], path ? `${path}.${key}` : key)
				])
			);
		}
		conflicts.push(path);
		return latest;
	}
	return { value: merge(base, local, remote, '') as Draft, conflicts };
}
