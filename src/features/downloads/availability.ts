import { isOnline, useOnline } from '../../lib/connection'
import type { PlaylistWithSongs, SubsonicPlaylist, SubsonicSong } from '../../lib/subsonic/types'
import { hasCachedSong, usePlaybackCacheStore } from '../player/playbackCache'
import { useDownloadStore } from './downloadManager'
import { collectionKey } from './offlineDb'

export function hasDeviceCopy(songId: string): boolean {
	return useDownloadStore.getState().songs[songId]?.state === 'done' || hasCachedSong(songId)
}

export function isSongPlayable(songId: string): boolean {
	return isOnline() || hasDeviceCopy(songId)
}

export function useSongPlayable(songId: string): boolean {
	const online = useOnline()
	const downloaded = useDownloadStore((state) => state.songs[songId]?.state === 'done')
	const cached = usePlaybackCacheStore((state) => songId in state.songs)
	return online || downloaded || cached
}

export function useAnySongPlayable(songs: SubsonicSong[] | undefined): boolean {
	const online = useOnline()
	const downloaded = useDownloadStore((state) => songs?.some((song) => state.songs[song.id]?.state === 'done') ?? false)
	const cached = usePlaybackCacheStore((state) => songs?.some((song) => song.id in state.songs) ?? false)
	return online || downloaded || cached
}

// Playlists listed from the last known data carry their songs, which is what tells whether any of them can play without the network.
export function usePlaylistPlayable(playlist: SubsonicPlaylist): boolean {
	const songs = (playlist as PlaylistWithSongs).entry
	const playable = useAnySongPlayable(songs)
	return playlist.songCount === 0 || playable
}

export function useAlbumPlayable(albumId: string): boolean {
	const online = useOnline()
	const downloaded = useDownloadStore((state) => collectionKey('album', albumId) in state.collections)
	return online || downloaded
}
