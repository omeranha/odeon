import clsx from 'clsx'
import { Check, Plus, Search } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { Dialog } from '../../components/Dialog'
import { showToast } from '../../components/toastStore'
import { useT } from '../../i18n'
import type { SubsonicPlaylist, SubsonicSong } from '../../lib/subsonic/types'
import { useAddCatalogSongsToPlaylist } from '../getMusic/imports'
import { CoverArt, LikedSongsArtwork } from '../library/cards'
import { useLibraryFetchers, usePlaylists, usePlaylistSongIds } from '../library/queries'
import { useStarStore, useToggleSongLike } from '../library/stars'
import { useCurrentProfile } from '../profiles/profileStore'
import { useAddToPlaylistStore } from './addToPlaylistStore'
import { canEditPlaylist, nextPlaylistName, usePlaylistMutations } from './mutations'

export function AddToPlaylistDialog() {
  const songs = useAddToPlaylistStore((state) => state.songs)
  const close = useAddToPlaylistStore((state) => state.close)
  if (!songs) return null
  return <AddToPlaylistContent songs={songs} onClose={close} />
}

function ToggleRow({ artwork, title, subtitle, on, disabled, onToggle }: { artwork: ReactNode; title: string; subtitle?: string; on: boolean; disabled: boolean; onToggle: () => void }) {
  return (
    <button type="button" role="checkbox" aria-checked={on} disabled={disabled} onClick={onToggle} className="flex w-full items-center gap-3 rounded p-2 text-left hover:bg-highlight disabled:opacity-50">
      {artwork}
      <span className="min-w-0 flex-1">
        <span className="block truncate font-semibold">{title}</span>
        {subtitle && <span className="block truncate text-sm text-subdued">{subtitle}</span>}
      </span>
      <span aria-hidden className={clsx('grid size-6 shrink-0 place-items-center rounded-full border-2', on ? 'border-accent bg-accent text-black' : 'border-subdued')}>
        {on && <Check className="size-4" strokeWidth={3} />}
      </span>
    </button>
  )
}

function AddToPlaylistContent({ songs, onClose }: { songs: SubsonicSong[]; onClose: () => void }) {
  const t = useT()
  const profile = useCurrentProfile()
  const { data: playlists = [], isPending } = usePlaylists()
  const fetchers = useLibraryFetchers()
  const { create, addSongs, removeSongs } = usePlaylistMutations()
  const addCatalogSongs = useAddCatalogSongsToPlaylist()
  const toggleSongLike = useToggleSongLike()
  const overrides = useStarStore((state) => state.overrides)
  const [filter, setFilter] = useState('')
  const [busy, setBusy] = useState(false)
  // Songs that aren't in the library are added by the server once downloaded, so the playlist can't confirm them yet.
  const [queuedIn, setQueuedIn] = useState<ReadonlySet<string>>(new Set())
  const songIds = songs.filter((song) => !song.external).map((song) => song.id)
  const catalogIds = songs.flatMap((song) => (song.external ? [song.external.catalogId] : []))
  const term = filter.trim().toLowerCase()
  const editablePlaylists = playlists.filter((playlist) => canEditPlaylist(playlist, profile))
  const contents = usePlaylistSongIds(editablePlaylists.map((playlist) => playlist.id))
  const visible = editablePlaylists.filter((playlist) => playlist.name.toLowerCase().includes(term))
  const liked = songs.every((song) => overrides[song.id] ?? Boolean(song.starred))
  const likedName = t('library.likedSongs')

  function isIn(playlist: SubsonicPlaylist): boolean {
    const present = contents.get(playlist.id)
    const libraryDone = songIds.length === 0 || songIds.every((id) => present?.has(id))
    return libraryDone && (catalogIds.length === 0 || queuedIn.has(playlist.id))
  }

  async function runBusy(action: () => Promise<void>) {
    setBusy(true)
    try {
      await action()
    } finally {
      setBusy(false)
    }
  }

  async function addCatalog(playlistId: string, playlistName: string) {
    if (catalogIds.length > 0 && (await addCatalogSongs(playlistId, playlistName, catalogIds))) setQueuedIn((current) => new Set(current).add(playlistId))
  }

  function handleToggle(playlist: SubsonicPlaylist) {
    return runBusy(async () => {
      try {
        const details = await fetchers.playlist(playlist.id)
        const present = new Set(details.entry?.map((song) => song.id))
        if (isIn(playlist)) {
          const indexes = (details.entry ?? []).flatMap((song, index) => (songIds.includes(song.id) ? [index] : []))
          if (indexes.length > 0) await removeSongs(playlist, indexes)
          return
        }
        const missing = songIds.filter((id) => !present.has(id))
        if (missing.length > 0 && !(await addSongs(playlist, missing))) return
        await addCatalog(playlist.id, playlist.name)
      } catch {
        showToast(t('playlists.loadFailed'))
      }
    })
  }

  function handleCreate() {
    return runBusy(async () => {
      const name = songs.length === 1 ? songs[0].title : nextPlaylistName(playlists, profile)
      const created = await create(name, songIds)
      if (!created) return
      if (catalogIds.length === 0) showToast(t('playlists.addedTo', { name: created.name }))
      await addCatalog(created.id, created.name)
    })
  }

  function handleToggleLike() {
    return runBusy(async () => {
      for (const song of songs) await toggleSongLike(song, !liked)
    })
  }

  return (
    <Dialog title={t('playlists.addToPlaylist')} onClose={onClose}>
      <label className="mb-3 flex items-center gap-2 rounded bg-highlight px-3 py-2 focus-within:ring-2 focus-within:ring-white">
        <Search className="size-4 text-subdued" />
        <input value={filter} onChange={(event) => setFilter(event.target.value)} placeholder={t('playlists.findPlaceholder')} className="w-full bg-transparent text-base outline-none placeholder:text-subdued md:text-sm" />
      </label>

      <button type="button" disabled={busy} onClick={() => void handleCreate()} className="flex w-full items-center gap-3 rounded p-2 text-left hover:bg-highlight disabled:opacity-50">
        <span className="grid size-12 place-items-center rounded bg-highlight">
          <Plus className="size-6" />
        </span>
        <span className="font-semibold">{t('playlists.new')}</span>
      </button>

      <ul className="mt-1">
        {likedName.toLowerCase().includes(term) && (
          <li>
            <ToggleRow artwork={<LikedSongsArtwork className="size-12 rounded" />} title={likedName} on={liked} disabled={busy} onToggle={() => void handleToggleLike()} />
          </li>
        )}
        {visible.map((playlist) => {
          const on = isIn(playlist)
          return (
            <li key={playlist.id}>
              <ToggleRow
                artwork={<CoverArt coverArtId={playlist.coverArt} size={96} kind="playlist" className="size-12 rounded" />}
                title={playlist.name}
                subtitle={t('common.songs', { count: playlist.songCount })}
                on={on}
                disabled={busy || (on && catalogIds.length > 0)}
                onToggle={() => void handleToggle(playlist)}
              />
            </li>
          )
        })}
      </ul>
      {!isPending && visible.length === 0 && <p className="py-4 text-center text-sm text-subdued">{term ? t('playlists.noMatch') : t('playlists.none')}</p>}
    </Dialog>
  )
}
