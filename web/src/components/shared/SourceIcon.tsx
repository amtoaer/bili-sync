import ClockIcon from '@lucide/solid/icons/clock';
import FolderIcon from '@lucide/solid/icons/folder';
import HeartIcon from '@lucide/solid/icons/heart';
import UserIcon from '@lucide/solid/icons/user';

import type { SourceType } from '~/lib/sources';
const icons = {
	favorite: HeartIcon,
	collection: FolderIcon,
	submission: UserIcon,
	watch_later: ClockIcon
};
export function SourceIcon(props: { type: SourceType; class?: string }) {
	const Icon = icons[props.type];
	return <Icon class={props.class} />;
}
