import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import type { Followed } from './types';

const timestampFormatter = new Intl.DateTimeFormat('en-US', {
	month: '2-digit',
	day: '2-digit',
	hour: '2-digit',
	minute: '2-digit',
	second: '2-digit',
	hourCycle: 'h23'
});

export function formatDateTime(timestamp: string | null): string {
	return timestamp ? timestampFormatter.format(new Date(timestamp)) : '-';
}

export function getFollowedKey(followed: Followed): number {
	if (followed.type == 'favorite') {
		return followed.fid;
	} else if (followed.type == 'collection') {
		return followed.sid;
	} else {
		return followed.mid;
	}
}

export function cn(...inputs: ClassValue[]) {
	return twMerge(clsx(inputs));
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type WithoutChild<T> = T extends { child?: any } ? Omit<T, 'child'> : T;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type WithoutChildren<T> = T extends { children?: any } ? Omit<T, 'children'> : T;
export type WithoutChildrenOrChild<T> = WithoutChildren<WithoutChild<T>>;
export type WithElementRef<T, U extends HTMLElement = HTMLElement> = T & { ref?: U | null };
