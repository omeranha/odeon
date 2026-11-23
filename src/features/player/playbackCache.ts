import { openDB, type DBSchema, type IDBPDatabase } from 'idb'
import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { isOnline } from '../../lib/connection'
import { audioCacheKey, PLAYBACK_CACHE, SONG_CACHE_MAX_BYTES_PARAM, SONG_CACHE_PARAM, type PlaybackCacheCommand, type PlaybackCacheEvent } from '../../lib/offlineCaches'
import type { SubsonicSong } from '../../lib/subsonic/types'
import { useDownloadStore } from '../downloads/downloadManager'

export interface CachedSong {
  id: string
  bytes: number
  lastPlayedAt: number
}

interface PlaybackCacheState {
  hydrated: boolean
  songs: Record<string, CachedSong>
  limitMb: number
  setLimitMb: (limitMb: number) => void
}

export const PLAYBACK_CACHE_LIMITS_MB = [0, 256, 512, 1024, 2048, 5120]
const DEFAULT_LIMIT_MB = 1024
const MAX_SONG_BYTES = 150 * 1024 * 1024

interface CacheSchema extends DBSchema {
  songs: { key: string; value: CachedSong }
}

let database: Promise<IDBPDatabase<CacheSchema>> | null = null

function db(): Promise<IDBPDatabase<CacheSchema>> {
  database ??= openDB<CacheSchema>('odeon-playback', 1, {
    upgrade(upgradeDb) {
      upgradeDb.createObjectStore('songs', { keyPath: 'id' })
    },
  })
  return database
}

// Songs are kept on the device from the moment they start playing, the least recently played going first once the limit is reached.
export const usePlaybackCacheStore = create<PlaybackCacheState>()(
  persist(
    (set) => ({
      hydrated: false,
      songs: {},
      limitMb: DEFAULT_LIMIT_MB,
      setLimitMb: (limitMb) => {
        set({ limitMb })
        void enforceLimit()
      },
    }),
    { name: 'odeon-playback-cache', version: 1, partialize: (state) => ({ limitMb: state.limitMb }) },
  ),
)

function setSongs(change: (songs: Record<string, CachedSong>) => void) {
  usePlaybackCacheStore.setState((state) => {
    const songs = { ...state.songs }
    change(songs)
    return { songs }
  })
}

export async function hydratePlaybackCache(): Promise<void> {
  const stored = await (await db()).getAll('songs').catch(() => [] as CachedSong[])
  usePlaybackCacheStore.setState({ hydrated: true, songs: Object.fromEntries(stored.map((song) => [song.id, song])) })
}

export function hasCachedSong(songId: string): boolean {
  return songId in usePlaybackCacheStore.getState().songs
}

async function forget(songIds: string[]) {
  if (songIds.length === 0) return
  const [cache, handle] = await Promise.all([caches.open(PLAYBACK_CACHE), db()])
  await Promise.all(songIds.flatMap((id) => [cache.delete(audioCacheKey(id)), handle.delete('songs', id)]))
  setSongs((songs) => songIds.forEach((id) => delete songs[id]))
}

async function enforceLimit() {
  const { songs, limitMb } = usePlaybackCacheStore.getState()
  const limit = limitMb * 1024 * 1024
  let total = Object.values(songs).reduce((sum, song) => sum + song.bytes, 0)
  const oldestFirst = Object.values(songs).sort((a, b) => a.lastPlayedAt - b.lastPlayedAt)
  const evicted: string[] = []
  for (const song of oldestFirst) {
    if (total <= limit) break
    total -= song.bytes
    evicted.push(song.id)
  }
  await forget(evicted)
}

export async function clearPlaybackCache() {
  await Promise.all([caches.delete(PLAYBACK_CACHE), db().then((handle) => handle.clear('songs'))])
  usePlaybackCacheStore.setState({ songs: {} })
}

function touch(songId: string) {
  const entry = usePlaybackCacheStore.getState().songs[songId]
  if (!entry) return
  const touched = { ...entry, lastPlayedAt: Date.now() }
  setSongs((songs) => (songs[songId] = touched))
  void db().then((handle) => handle.put('songs', touched))
}

// Returns undefined, and forgets the song, when the browser has already dropped the file.
export async function getCachedAudioUrl(songId: string): Promise<string | undefined> {
  const response = await (await caches.open(PLAYBACK_CACHE)).match(audioCacheKey(songId))
  if (!response) {
    await forget([songId])
    return undefined
  }
  touch(songId)
  return URL.createObjectURL(await response.blob())
}

const inFlight = new Map<string, AbortController>()

// The service worker can save a song while the player streams it, so the file is downloaded once. It announces itself because
// a worker from before an update, which is still in control until the page reloads, would ignore the request.
let workerSavesSongs = false
let workerFailed = false
const cachedListeners = new Set<(songId: string) => void>()
const stoppedListeners = new Set<() => void>()

function tellWorker(command: PlaybackCacheCommand) {
  navigator.serviceWorker?.controller?.postMessage(command)
}

function greetWorker() {
  workerSavesSongs = false
  workerFailed = false
  tellWorker({ type: 'hello' })
}

function canSaveThroughWorker(): boolean {
  return workerSavesSongs && !workerFailed && Boolean(navigator.serviceWorker?.controller)
}

// A stream the worker handles that the player can't play (a browser that dislikes media from a worker) goes back to plain streaming for the rest of the session.
export function stopSavingThroughWorker() {
  workerFailed = true
}

async function registerSong(songId: string, bytes: number, upcoming: boolean) {
  const entry: CachedSong = { id: songId, bytes, lastPlayedAt: upcoming ? 0 : Date.now() }
  await (await db()).put('songs', entry)
  setSongs((current) => (current[songId] = entry))
  await enforceLimit()
  cachedListeners.forEach((listener) => listener(songId))
}

navigator.serviceWorker?.addEventListener('message', (event: MessageEvent<PlaybackCacheEvent>) => {
  if (event.data?.type === 'playback-cache-ready') workerSavesSongs = true
  else if (event.data?.type === 'playback-cache-unsupported') {
    workerFailed = true
    stoppedListeners.forEach((listener) => listener())
  }
  else if (event.data?.type === 'playback-cached') void registerSong(event.data.songId, event.data.bytes, event.data.upcoming)
})
navigator.serviceWorker?.addEventListener('controllerchange', greetWorker)
greetWorker()

export function onWorkerSavingStopped(listener: () => void): () => void {
  stoppedListeners.add(listener)
  return () => stoppedListeners.delete(listener)
}

export function onPlaybackCached(listener: (songId: string) => void): () => void {
  cachedListeners.add(listener)
  return () => cachedListeners.delete(listener)
}

// Songs that were skipped before they finished downloading are not worth keeping, so only the one now loading carries on.
export function cancelCaching(keepSongId?: string) {
  for (const [songId, controller] of inFlight) if (songId !== keepSongId) controller.abort()
  tellWorker({ type: 'cancel-caching', keepSongId })
}

function isBlocked(song: SubsonicSong): boolean {
  return (
    usePlaybackCacheStore.getState().limitMb === 0 ||
    !isOnline() ||
    useDownloadStore.getState().songs[song.id]?.state === 'done' ||
    (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData === true
  )
}

function maxBytesFor(limitMb: number): number {
  return Math.min(MAX_SONG_BYTES, limitMb * 1024 * 1024)
}

// Marks the stream URL the player is about to load, so the worker saves the file as it streams it.
export function withSaveHint(song: SubsonicSong, streamUrl: string): string {
  if (!canSaveThroughWorker() || song.id in usePlaybackCacheStore.getState().songs || isBlocked(song)) return streamUrl
  const url = new URL(streamUrl, window.location.origin)
  if (url.origin !== window.location.origin) return streamUrl
  url.searchParams.set(SONG_CACHE_PARAM, song.id)
  url.searchParams.set(SONG_CACHE_MAX_BYTES_PARAM, String(maxBytesFor(usePlaybackCacheStore.getState().limitMb)))
  return /^https?:/.test(streamUrl) ? url.href : `${url.pathname}${url.search}`
}

export function isSavedWhileStreaming(streamUrl: string): boolean {
  return streamUrl.includes(`${SONG_CACHE_PARAM}=`)
}

// Fetches the file the player is already streaming, for when the worker can't do it along the way. `upcoming` songs have not been
// heard yet, so they are the first to go when space runs out.
export async function cacheSong(song: SubsonicSong, sourceUrl: string, upcoming = false) {
  const { limitMb, songs } = usePlaybackCacheStore.getState()
  if (song.id in songs) {
    if (!upcoming) touch(song.id)
    return
  }
  const source = new URL(sourceUrl, window.location.origin)
  source.searchParams.delete(SONG_CACHE_PARAM)
  source.searchParams.delete(SONG_CACHE_MAX_BYTES_PARAM)
  if (isBlocked(song) || !/^https?:$/.test(source.protocol) || source.origin !== window.location.origin || inFlight.has(song.id)) return

  if (canSaveThroughWorker()) {
    tellWorker({ type: 'cache-song', songId: song.id, url: source.href, maxBytes: maxBytesFor(limitMb), upcoming })
    return
  }

  const controller = new AbortController()
  inFlight.set(song.id, controller)
  try {
    const response = await fetch(source, { signal: controller.signal })
    const contentType = response.headers.get('Content-Type') ?? ''
    if (response.status !== 200 || !/^(audio|video)\//.test(contentType)) return
    if (Number(response.headers.get('Content-Length')) > MAX_SONG_BYTES) return
    const blob = await response.blob()
    if (blob.size === 0 || blob.size > MAX_SONG_BYTES || blob.size > limitMb * 1024 * 1024) return

    await (await caches.open(PLAYBACK_CACHE)).put(audioCacheKey(song.id), new Response(blob, { headers: { 'Content-Type': contentType } }))
    await registerSong(song.id, blob.size, upcoming)
  } catch {
    // Offline, out of space, skipped or the request was cut off: the song just streams next time.
  } finally {
    inFlight.delete(song.id)
  }
}