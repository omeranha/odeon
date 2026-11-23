import type { LikedSongEntry } from '../../lib/activity'
import { SubsonicError } from '../../lib/subsonic/client'
import type { AlbumWithSongs, PlaylistWithSongs, SearchResults, StarredItems, SubsonicPlaylist, SubsonicSong } from '../../lib/subsonic/types'
import { offlineDb } from './offlineDb'
import { recallSnapshot, rememberSnapshot } from './librarySnapshots'

export const snapshotKeys = {
  playlists: 'playlists',
  playlist: (id: string) => `playlist:${id}`,
  album: (id: string) => `album:${id}`,
  starred: 'starred',
  likedSongs: 'likedSongs',
}

interface SnapshotTarget {
  scope: string
  key: string
}

// Server-side errors (not found, no permission) are real answers; only network failures fall back to what is stored on the device.
export async function withOfflineFallback<T>(request: () => Promise<T>, fallback: () => Promise<T | undefined>, snapshot?: SnapshotTarget): Promise<T> {
  try {
    const result = await request()
    if (snapshot) void rememberSnapshot(snapshot.scope, snapshot.key, result)
    return result
  } catch (error) {
    if (error instanceof SubsonicError || (error instanceof DOMException && error.name === 'AbortError')) throw error
    const offline = await fallback().catch(() => undefined)
    if (offline !== undefined) return offline
    throw error
  }
}

export async function offlineAlbum(scope: string, id: string): Promise<AlbumWithSongs | undefined> {
  return (await recallSnapshot<AlbumWithSongs>(scope, snapshotKeys.album(id))) ?? ((await offlineDb.getCollection('album', id))?.snapshot as AlbumWithSongs | undefined)
}

export async function offlinePlaylist(scope: string, id: string): Promise<PlaylistWithSongs | undefined> {
  return (await recallSnapshot<PlaylistWithSongs>(scope, snapshotKeys.playlist(id))) ?? ((await offlineDb.getCollection('playlist', id))?.snapshot as PlaylistWithSongs | undefined)
}

// Each playlist comes with its songs, so the list can tell which of them still play without a connection.
export async function offlinePlaylists(scope: string): Promise<SubsonicPlaylist[] | undefined> {
  const [remembered, collections] = await Promise.all([recallSnapshot<SubsonicPlaylist[]>(scope, snapshotKeys.playlists), offlineDb.allCollections()])
  const downloaded = collections.filter((collection) => collection.type === 'playlist').map((collection) => collection.snapshot as PlaylistWithSongs)
  const known = new Map<string, SubsonicPlaylist>((remembered ?? []).map((playlist) => [playlist.id, playlist]))
  for (const playlist of downloaded) if (!known.has(playlist.id)) known.set(playlist.id, playlist)
  if (known.size === 0) return undefined
  return Promise.all(
    [...known.values()].map(async (playlist): Promise<PlaylistWithSongs> => {
      const detail = (await recallSnapshot<PlaylistWithSongs>(scope, snapshotKeys.playlist(playlist.id))) ?? downloaded.find((candidate) => candidate.id === playlist.id)
      return { ...playlist, entry: detail?.entry }
    }),
  )
}

export async function offlineStarred(scope: string): Promise<StarredItems | undefined> {
  const remembered = await recallSnapshot<StarredItems>(scope, snapshotKeys.starred)
  if (remembered) return remembered
  const liked = await offlineDb.getCollection('liked', 'songs')
  return liked ? { song: (liked.snapshot as { song: SubsonicSong[] }).song } : undefined
}

export function offlineLikedSongs(scope: string): Promise<LikedSongEntry[] | undefined> {
  return recallSnapshot<LikedSongEntry[]>(scope, snapshotKeys.likedSongs)
}

export async function offlineSearch(query: string): Promise<SearchResults> {
  const term = query.toLowerCase()
  const songs = (await offlineDb.allSongs()).map((entry) => entry.song).filter((song) => [song.title, song.artist, song.album].some((value) => value?.toLowerCase().includes(term)))
  return { artists: [], albums: [], songs }
}
