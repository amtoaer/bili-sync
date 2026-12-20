import { Modal } from '~/components/ui/overlays';
import type { JSX } from '@solidjs/web';
export default function MobileDrawer(props: { close: () => void; children: JSX.Element }) {
	return (
		<Modal sheet="left" title="侧栏" hideTitle close={props.close}>
			{props.children}
		</Modal>
	);
}
