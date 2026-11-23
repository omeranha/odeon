// Shared with the service worker, which serves pinned covers before its own runtime cache.
export const AUDIO_CACHE = 'spotydrome-audio'
export const PLAYBACK_CACHE = 'odeon-playback'
export const PINNED_COVER_CACHE = 'spotydrome-offline-covers'
export const RUNTIME_COVER_CACHE = 'spotydrome-covers'

// A stream URL carrying these asks the service worker to save the file into PLAYBACK_CACHE while it is being played.
export const SONG_CACHE_PARAM = 'odeonCache'
export const SONG_CACHE_MAX_BYTES_PARAM = 'odeonMax'

export type PlaybackCacheCommand = { type: 'hello' } | { type: 'cache-song'; songId: string; url: string; maxBytes: number; upcoming: boolean } | { type: 'cancel-caching'; keepSongId?: string }
export type PlaybackCacheEvent = { type: 'playback-cache-ready' } | { type: 'playback-cache-unsupported' } | { type: 'playback-cached'; songId: string; bytes: number; upcoming: boolean }

export const COVER_SIZES = [128, 300, 600] as const

export function coverSizeBucket(size: number): number {
  return COVER_SIZES.find((bucket) => size <= bucket) ?? COVER_SIZES[COVER_SIZES.length - 1]
}

export function audioCacheKey(songId: string): string {
  return `/offline/audio/${encodeURIComponent(songId)}`
}
