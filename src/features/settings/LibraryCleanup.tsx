import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useMemo, useState } from 'react'
import { ConfirmDialog } from '../../components/Dialog'
import { ExplicitBadge } from '../../components/ExplicitBadge'
import { showToast } from '../../components/toastStore'
import { useT } from '../../i18n'
import { DowntifyApiError, libraryApi, type LibraryFile } from '../../lib/downtify'
import { useDebouncedValue } from '../../lib/hooks'
import { credentialsOf, useCurrentProfile } from '../profiles/profileStore'
import { pillButton } from './SecuritySettings'

const listKey = ['getMusic', 'libraryFiles'] as const
const MAX_SELECTED = 2000
const VISIBLE_ROWS = 200
const LIBRARY_REFRESH_DELAY_MS = 8000

export function LibraryCleanup() {
  const t = useT()
  const songs = (count: number) => t('common.songs', { count })
  const credentials = credentialsOf(useCurrentProfile())
  const queryClient = useQueryClient()
  const [opened, setOpened] = useState(false)
  const { data, isPending, isError, error, refetch, isFetching } = useQuery({ queryKey: listKey, queryFn: () => libraryApi.list(credentials), enabled: opened, staleTime: 0, gcTime: 0 })
  const [search, setSearch] = useState('')
  const term = useDebouncedValue(search, 200).trim().toLowerCase()
  const [selected, setSelected] = useState<Set<string>>(() => new Set())
  const [confirming, setConfirming] = useState(false)
  const [busy, setBusy] = useState(false)

  const matching = useMemo(() => (data ?? []).filter((track) => !term || `${track.title} ${track.artists.join(' ')} ${track.file}`.toLowerCase().includes(term)), [data, term])

  function toggle(file: string) {
    setSelected((current) => {
      const next = new Set(current)
      if (next.has(file)) next.delete(file)
      else next.add(file)
      return next
    })
  }

  const allMatchingSelected = matching.length > 0 && matching.slice(0, MAX_SELECTED).every((track) => selected.has(track.file))
  const toggleAllMatching = () => setSelected(allMatchingSelected ? new Set() : new Set(matching.slice(0, MAX_SELECTED).map((track) => track.file)))

  async function remove() {
    setConfirming(false)
    setBusy(true)
    try {
      const result = await libraryApi.remove(credentials, [...selected])
      const gone = new Set([...selected].filter((file) => !result.failed.some((failure) => failure.file === file)))
      queryClient.setQueryData<LibraryFile[]>(listKey, (current) => current?.filter((track) => !gone.has(track.file)))
      setSelected(new Set(result.failed.map((failure) => failure.file)))
      showToast(result.failed.length > 0 ? t('accountSettings.deletedWithFailures', { deleted: result.deleted, failed: result.failed.length, reason: result.failed[0].reason }) : t('accountSettings.deletedSongs', { songs: songs(result.deleted) }))
      if (result.deleted > 0) {
        if (!result.scanStarted) showToast(t('accountSettings.rescanNotStarted'))
        setTimeout(() => void queryClient.invalidateQueries({ predicate: (entry) => entry.queryKey[0] !== 'getMusic' && entry.queryKey[0] !== 'session' }), LIBRARY_REFRESH_DELAY_MS)
      }
    } catch (err) {
      showToast(err instanceof DowntifyApiError ? err.message : t('accountSettings.deleteFailed'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div>
      <p className="mb-3 text-sm text-subdued">{t('accountSettings.cleanupDescription')}</p>

      {!opened ? (
        <button type="button" onClick={() => setOpened(true)} className={pillButton}>
          {t('accountSettings.showDownloadedSongs')}
        </button>
      ) : isPending ? (
        <p className="text-sm text-subdued">{t('accountSettings.loading')}</p>
      ) : isError ? (
        <div>
          <p className="mb-3 text-sm text-subdued">{error instanceof DowntifyApiError ? error.message : t('accountSettings.listUnavailable')}</p>
          <button type="button" onClick={() => void refetch()} className={pillButton}>
            {t('accountSettings.tryAgain')}
          </button>
        </div>
      ) : (
        <>
          <div className="mb-2 flex flex-wrap items-center gap-3">
            <input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder={t('accountSettings.searchSongs', { songs: songs(data.length) })} className="min-w-48 flex-1 rounded bg-elevated px-3 py-2 text-base outline-none placeholder:text-subdued focus:ring-2 focus:ring-white sm:text-sm" />
            <button type="button" disabled={matching.length === 0} onClick={toggleAllMatching} className="text-xs font-bold text-subdued hover:text-white hover:underline disabled:opacity-50">
              {allMatchingSelected ? t('accountSettings.selectNone') : t(term ? 'accountSettings.selectMatching' : 'accountSettings.selectCount', { count: Math.min(matching.length, MAX_SELECTED) })}
            </button>
          </div>

          {matching.length === 0 ? (
            <p className="py-4 text-sm text-subdued">{data.length === 0 ? t('accountSettings.noDownloadedSongs') : t('accountSettings.noSongsMatch')}</p>
          ) : (
            <ul className="mb-3 flex max-h-96 flex-col gap-1 overflow-y-auto">
              {matching.slice(0, VISIBLE_ROWS).map((track) => (
                <li key={track.file}>
                  <label className="flex cursor-pointer items-center gap-3 rounded bg-white/5 px-3 py-2 text-sm hover:bg-white/10">
                    <input type="checkbox" checked={selected.has(track.file)} onChange={() => toggle(track.file)} className="size-4 shrink-0 accent-accent" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate">
                        {track.title}
                        {track.explicit && <ExplicitBadge />}
                        <span className="ml-2 text-subdued">{track.artists.join(', ')}</span>
                      </span>
                      <span className="block truncate text-xs text-subdued">{track.file}</span>
                    </span>
                  </label>
                </li>
              ))}
            </ul>
          )}
          {matching.length > VISIBLE_ROWS && <p className="mb-3 text-xs text-subdued">{t('accountSettings.showingFirst', { shown: VISIBLE_ROWS, total: matching.length })}</p>}
          {selected.size > MAX_SELECTED && <p className="mb-3 text-xs text-danger">{t('accountSettings.deleteLimit', { max: MAX_SELECTED })}</p>}

          <div className="flex flex-wrap items-center gap-3">
            <button type="button" disabled={busy || selected.size === 0 || selected.size > MAX_SELECTED} onClick={() => setConfirming(true)} className={pillButton}>
              {busy ? t('accountSettings.deleting') : selected.size === 0 ? t('accountSettings.deleteSelected') : t('accountSettings.deleteSongs', { songs: songs(selected.size) })}
            </button>
            <button type="button" disabled={busy || isFetching} onClick={() => void refetch()} className={pillButton}>
              {t('accountSettings.reloadList')}
            </button>
          </div>
        </>
      )}

      {confirming && <ConfirmDialog title={t('accountSettings.deleteTitle', { songs: songs(selected.size) })} message={t('accountSettings.deleteMessage')} confirmLabel={t('accountSettings.delete')} onConfirm={() => void remove()} onClose={() => setConfirming(false)} />}
    </div>
  )
}
