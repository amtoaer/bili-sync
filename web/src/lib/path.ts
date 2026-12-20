// 目标路径由服务器解析，与浏览器运行的平台无关。
export function absolutePath(value: string) {
	return /^(?:\/|[a-zA-Z]:[\\/]|\\\\[^\\]+\\[^\\]+)/.test(value);
}
export function positiveId(text: string) {
	return /^\d+$/.test(text) && Number.isSafeInteger(Number(text)) && Number(text) > 0;
}
