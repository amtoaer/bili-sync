import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

const dates = {
	monthDay: new Intl.DateTimeFormat('en-US', { month: '2-digit', day: '2-digit' }),
	withYear: new Intl.DateTimeFormat('zh-CN')
};
const clock = new Intl.DateTimeFormat('en-US', {
	hour: '2-digit',
	minute: '2-digit',
	second: '2-digit',
	hourCycle: 'h12'
});

export function formatTime(timestamp: number | Date): string {
	return clock.format(timestamp);
}

export function formatDateTime(
	timestamp: string | null,
	date: keyof typeof dates = 'monthDay'
): string {
	if (!timestamp) return '-';
	const value = new Date(timestamp);
	return `${dates[date].format(value)}, ${formatTime(value)}`;
}

export function cn(...inputs: ClassValue[]) {
	return twMerge(clsx(inputs));
}
