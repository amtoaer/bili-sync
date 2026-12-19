export const VIDEO_SOURCES = {
	FAVORITE: { type: 'favorite', title: '收藏夹' },
	COLLECTION: { type: 'collection', title: '合集 / 列表' },
	SUBMISSION: { type: 'submission', title: '用户投稿' },
	WATCH_LATER: { type: 'watch_later', title: '稍后再看' }
} as const;
export const sources = Object.values(VIDEO_SOURCES);
export type Source = (typeof sources)[number];
export type SourceType = Source['type'];
