import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef } from 'react'
import { showToast } from '../../components/toastStore'
import { t } from '../../i18n'
import { DowntifyApiError, downtifyApi, getDowntifyStatus, isMusicLink, type CatalogTrack, type DownloadJob } from '../../lib/downtify'
import { useCredentials } from '../library/queries'

const LIBRARY_REFRESH_DELAY_MS = 5000

export const getMusicKeys = {
  status: ['getMusic', 'status'] as const,
  search: (query: string) => ['getMusic', 'search', query] as const,
  playlists: (query: string) => ['getMusic', 'playlists', query] as const,
  artists: (query: string) => ['getMusic', 'artists', query] as const,
  resolve: (url: string) => ['getMusic', 'resolve', url] as const,
  queue: ['getMusic', 'queue'] as const,
}

export function useGetMusicEnabled(): boolean {
  const { data } = useQuery({ queryKey: getMusicKeys.status, queryFn: getDowntifyStatus, staleTime: 10 * 60 * 1000 })
  return data === true
}

export function useCatalogSearch(query: string, enabled = true) {
  const credentials = useCredentials()
  const trimmed = query.trim()
  const link = isMusicLink(trimmed)
  const search = useQuery({ queryKey: getMusicKeys.search(trimmed), queryFn: ({ signal }) => downtifyApi.search(credentials, trimmed, signal), enabled: enabled && !link && trimmed.length >= 2, staleTime: 10 * 60 * 1000, retry: false })
  const resolve = useQuery({ queryKey: getMusicKeys.resolve(trimmed), queryFn: ({ signal }) => downtifyApi.resolve(credentials, trimmed, signal), enabled: enabled && link, staleTime: 10 * 60 * 1000, retry: false })
  return link ? { link: true as const, ...resolve } : { link: false as const, ...search }
}

export function usePlaylistCatalogSearch(query: string, enabled: boolean) {
  const credentials = useCredentials()
  const trimmed = query.trim()
  return useQuery({ queryKey: getMusicKeys.playlists(trimmed), queryFn: ({ signal }) => downtifyApi.searchPlaylists(credentials, trimmed, signal), enabled: enabled && trimmed.length >= 2, staleTime: 10 * 60 * 1000, retry: false })
}

export function useArtistCatalogSearch(query: string, enabled: boolean) {
  const credentials = useCredentials()
  const trimmed = query.trim()
  return useQuery({ queryKey: getMusicKeys.artists(trimmed), queryFn: ({ signal }) => downtifyApi.searchArtists(credentials, trimmed, signal), enabled: enabled && trimmed.length >= 2, staleTime: 10 * 60 * 1000, retry: false })
}

const normalizeName = (name: string) => name.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim()

// YouTube Music's artist page can't be read through Downtify, so an artist's songs are the song search for the name, kept to that artist.
export function useArtistSongs(name: string) {
  const credentials = useCredentials()
  const wanted = normalizeName(name)
  return useQuery({
    queryKey: getMusicKeys.search(name.trim()),
    queryFn: ({ signal }) => downtifyApi.search(credentials, name.trim(), signal),
    staleTime: 10 * 60 * 1000,
    retry: false,
    select: (tracks) => tracks.filter((track) => track.artists.some((artist) => normalizeName(artist) === wanted)),
  })
}

export function useRequestDownload() {
  const credentials = useCredentials()
  const queryClient = useQueryClient()
  return async (tracks: CatalogTrack[]) => {
    try {
      const result = await downtifyApi.download(credentials, tracks.map((track) => track.id))
      showToast(result.queued === 1 ? t('getMusic.gettingTitle', { title: tracks[0].title }) : t('getMusic.gettingSongs', { songs: t('common.songs', { count: result.queued }) }))
      if (result.unverified) showToast(t('getMusic.unmatched', { count: result.unverified }))
      void queryClient.invalidateQueries({ queryKey: getMusicKeys.queue })
      return true
    } catch (error) {
      showToast(error instanceof DowntifyApiError ? error.message : t('getMusic.downloadFailed'))
      return false
    }
  }
}

function hasActiveJobs(jobs: DownloadJob[] | undefined): boolean {
  return Boolean(jobs?.some((job) => job.status === 'queued' || job.status === 'downloading'))
}

export function useDownloadJobs(enabled: boolean) {
  const credentials = useCredentials()
  return useQuery({
    queryKey: getMusicKeys.queue,
    queryFn: () => downtifyApi.queue(credentials),
    enabled,
    refetchInterval: (current) => (hasActiveJobs(current.state.data) ? 2000 : 20000),
  })
}

// Navidrome's file watcher imports finished files on its own; the app only needs to refetch library data afterwards.
export function useLibraryRefreshOnDownloads(enabled: boolean) {
  const queryClient = useQueryClient()
  const { data } = useDownloadJobs(enabled)
  const doneIds = useRef<Set<string> | null>(null)

  useEffect(() => {
    if (!data) return
    const done = new Set(data.filter((job) => job.status === 'done').map((job) => job.id))
    const previous = doneIds.current
    doneIds.current = done
    if (!previous || ![...done].some((id) => !previous.has(id))) return
    const timer = setTimeout(() => {
      void queryClient.invalidateQueries({ predicate: (entry) => entry.queryKey[0] !== 'getMusic' && entry.queryKey[0] !== 'session' })
    }, LIBRARY_REFRESH_DELAY_MS)
    return () => clearTimeout(timer)
  }, [data, queryClient])
}

export function useJobsById(): Map<string, DownloadJob> {
  const { data } = useDownloadJobs(useGetMusicEnabled())
  return new Map((data ?? []).map((job) => [job.id, job]))
}
