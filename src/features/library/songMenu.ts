import { CircleArrowDown, CircleX, Disc3, Heart, LibraryBig, ListEnd, ListPlus, User } from 'lucide-react'
import { useNavigate } from 'react-router'
import type { MenuEntry } from '../../components/DropdownMenu'
import { showToast } from '../../components/toastStore'
import { useT } from '../../i18n'
import type { SubsonicSong } from '../../lib/subsonic/types'
import { downloadSongs, removeSongDownload } from '../downloads/downloadManager'
import { useDownloadContext, useSongDownload } from '../downloads/hooks'
import { useRequestDownload } from '../getMusic/hooks'
import { usePlayerStore } from '../player/playerStore'
import { useAddToPlaylistStore } from '../playlists/addToPlaylistStore'
import { useIsStarred, useToggleSongLike } from './stars'

export function useSongMenuItems(song: SubsonicSong, extraItems: MenuEntry[] = []): MenuEntry[] {
  const t = useT()
  const navigate = useNavigate()
  const starred = useIsStarred(song)
  const toggleSongLike = useToggleSongLike()
  const openAddToPlaylist = useAddToPlaylistStore((state) => state.open)
  const download = useSongDownload(song.id)
  const downloadContext = useDownloadContext()
  const downloaded = download !== undefined && download.state !== 'error'
  const requestDownload = useRequestDownload()

  async function handleRemoveDownload() {
    const removed = await removeSongDownload(song.id)
    showToast(removed ? t('downloads.removed') : t('library.songStillDownloaded'))
  }

  const addToQueue: MenuEntry = {
    label: t('library.menuAddToQueue'),
    icon: ListEnd,
    onSelect: () => {
      usePlayerStore.getState().addToQueue([song])
      showToast(t('library.addedToQueue'))
    },
  }

  const likeEntry: MenuEntry = { label: t(starred ? 'library.removeFromLikedSongs' : 'library.saveToLikedSongs'), icon: Heart, onSelect: () => void toggleSongLike(song, !starred) }

  // Streamed songs aren't in Navidrome yet, so playlists and offline downloads only work after they're added.
  const external = song.external
  if (external) {
    return [
      likeEntry,
      { label: t('library.menuAddToLibrary'), icon: LibraryBig, onSelect: () => void requestDownload([{ id: external.catalogId, title: song.title, artists: song.artist ? [song.artist] : [], explicit: false }]) },
      addToQueue,
    ]
  }

  return [
    { label: t('library.menuAddToPlaylist'), icon: ListPlus, onSelect: () => openAddToPlaylist([song]) },
    ...extraItems,
    likeEntry,
    addToQueue,
    downloaded
      ? { label: t('library.menuRemoveDownload'), icon: CircleX, onSelect: () => void handleRemoveDownload() }
      : {
          label: t('library.menuDownload'),
          icon: CircleArrowDown,
          onSelect: () => {
            downloadSongs([song], downloadContext)
            showToast(t('library.downloading'))
          },
        },
    song.artistId ? { label: t('library.menuGoToArtist'), icon: User, onSelect: () => navigate(`/artist/${song.artistId}`) } : null,
    song.albumId ? { label: t('library.menuGoToAlbum'), icon: Disc3, onSelect: () => navigate(`/album/${song.albumId}`) } : null,
  ]
}
