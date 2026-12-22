import clsx from 'clsx'
import { CirclePlus } from 'lucide-react'
import { useT } from '../../i18n'
import type { SubsonicSong } from '../../lib/subsonic/types'
import { useAddToPlaylistStore } from './addToPlaylistStore'

const iconSizes = { sm: 'size-4', md: 'size-5', lg: 'size-7' }

export function AddToPlaylistButton({ song, size = 'md', className }: { song: SubsonicSong; size?: keyof typeof iconSizes; className?: string }) {
	const t = useT()
	const open = useAddToPlaylistStore((state) => state.open)

	return (
		<button
			type="button"
			aria-label={t('playlists.addToPlaylist')}
			title={t('playlists.addToPlaylist')}
			onClick={(event) => {
				event.stopPropagation()
				open([song])
			}}
			onDoubleClick={(event) => event.stopPropagation()}
			className={clsx('shrink-0 text-subdued transition hover:scale-105 hover:text-white', className)}
		>
			<CirclePlus className={iconSizes[size]} />
		</button>
	)
}
