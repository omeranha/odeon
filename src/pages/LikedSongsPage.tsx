import { Heart } from 'lucide-react'
import { useMemo } from 'react'
import { LoadingState, MessageState } from '../components/PageState'
import { PlayButton } from '../components/PlayButton'
import { useT } from '../i18n'
import { DownloadButton } from '../features/downloads/DownloadButton'
import { useKeepDownloadInSync } from '../features/downloads/hooks'
import { LikedSongsArtwork } from '../features/library/cards'
import { CollectionPage, MetaSeparator, ShuffleToggle } from '../features/library/CollectionPage'
import { useLikedSongs } from '../features/library/likedSongs'
import { TrackList } from '../features/library/TrackList'
import { useCollectionPlayback } from '../features/player/playback'
import { useCurrentProfile } from '../features/profiles/profileStore'


export function LikedSongsPage() {
  const t = useT()
  const title = t('likedSongs.title')
  const source = useMemo(() => ({ type: 'liked' as const, name: title }), [title])
  const profile = useCurrentProfile()
  const { songs, librarySongs, isPending } = useLikedSongs()
  const playback = useCollectionPlayback(source, songs)
  const downloadInput = { type: 'liked' as const, id: 'songs', name: title, songs: librarySongs, snapshot: { song: librarySongs } }
  useKeepDownloadInSync(downloadInput)

  return (
    <CollectionPage
      color="80 56 160"
      artwork={<LikedSongsArtwork className="size-full" />}
      label={t('likedSongs.label')}
      title={title}
      meta={
        <>
          <span className="font-bold text-white">{profile.username}</span>
          <MetaSeparator />
          <span>{t('common.songs', { count: songs.length })}</span>
        </>
      }
      actions={
        songs.length > 0 && (
          <>
            <PlayButton playing={playback.playing} label={title} size="lg" onClick={playback.toggle} disabled={!playback.playable} />
            <ShuffleToggle />
            {librarySongs.length > 0 && <DownloadButton {...downloadInput} />}
          </>
        )
      }
    >
      {isPending ? (
        <LoadingState />
      ) : songs.length > 0 ? (
        <TrackList songs={songs} source={source} showAlbum showCover />
      ) : (
        <MessageState icon={<Heart className="size-12 text-subdued" />} title={t('likedSongs.emptyTitle')} message={t('likedSongs.emptyMessage')} />
      )}
    </CollectionPage>
  )
}
