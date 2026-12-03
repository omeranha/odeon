import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { ConfirmDialog } from '../../components/Dialog'
import { showToast } from '../../components/toastStore'
import { useLocale, useT } from '../../i18n'
import { DowntifyApiError, qualityApi, type UpgradeStatus } from '../../lib/downtify'
import { formatBytes } from '../../lib/format'
import { credentialsOf, useCurrentProfile } from '../profiles/profileStore'
import { pillButton } from './SecuritySettings'

const statusKey = ['getMusic', 'quality'] as const
const CHECK_PER_RUN = 20
const isRunning = (status?: UpgradeStatus) => status?.phase === 'scanning' || status?.phase === 'applying'

export function QualityUpgrade() {
  const t = useT()
  const locale = useLocale()
  const songs = (count: number) => t('common.songs', { count })
  const credentials = credentialsOf(useCurrentProfile())
  const queryClient = useQueryClient()
  const { data, isPending, isError, error } = useQuery({ queryKey: statusKey, queryFn: () => qualityApi.status(credentials), retry: false, refetchInterval: (query) => (isRunning(query.state.data) ? 3000 : false) })
  const [excluded, setExcluded] = useState<Set<string>>(() => new Set())
  const [confirming, setConfirming] = useState(false)
  const [busy, setBusy] = useState(false)

  async function act(action: () => Promise<UpgradeStatus | void>, fallback: string) {
    setBusy(true)
    try {
      const next = await action()
      if (next) queryClient.setQueryData(statusKey, next)
      else await queryClient.invalidateQueries({ queryKey: statusKey })
    } catch (err) {
      showToast(err instanceof DowntifyApiError ? err.message : fallback)
    } finally {
      setBusy(false)
    }
  }

  if (isPending) return <p className="text-sm text-subdued">{t('accountSettings.loading')}</p>
  if (isError) return <p className="text-sm text-subdued">{error instanceof DowntifyApiError ? error.message : t('accountSettings.unavailable')}</p>

  const selected = data.found.filter((item) => !excluded.has(item.file))
  const toggle = (file: string) =>
    setExcluded((current) => {
      const next = new Set(current)
      if (next.has(file)) next.delete(file)
      else next.add(file)
      return next
    })

  return (
    <div>
      <p className="mb-3 text-sm text-subdued">
        {data.auto.at ? t('accountSettings.qualityIntroAuto', { time: data.auto.at }) : t('accountSettings.qualityIntroManual')}
      </p>
      {data.auto.nextRunAt && <p className="mb-3 text-sm text-subdued">{t('accountSettings.nextAutoRun', { date: new Date(data.auto.nextRunAt).toLocaleString(locale) })}</p>}
      {data.auto.lastRunAt && <p className="mb-3 text-sm text-subdued">{t('accountSettings.lastAutoRun', { date: new Date(data.auto.lastRunAt).toLocaleString(locale) })}</p>}
      {data.error && <p className="mb-3 rounded bg-danger/15 px-3 py-2 text-sm">{data.error}</p>}
      {data.upgradedEver > 0 && <p className="mb-3 text-sm text-subdued">{t('accountSettings.upgradedSoFar', { songs: songs(data.upgradedEver) })}</p>}

      {data.phase === 'scanning' && (
        <div className="mb-3 flex flex-wrap items-center gap-3">
          <div className="min-w-48 flex-1">
            <p className="mb-1 text-sm">
              {data.current ? t('accountSettings.qualityCheckedNow', { checked: data.checked, total: data.total, found: data.found.length, current: data.current }) : t('accountSettings.qualityChecked', { checked: data.checked, total: data.total, found: data.found.length })}
            </p>
            <div className="h-1 overflow-hidden rounded-full bg-white/10">
              <div className="h-full bg-accent transition-[width]" style={{ width: `${data.total > 0 ? Math.min(100, (data.checked / data.total) * 100) : 0}%` }} />
            </div>
          </div>
          <button type="button" disabled={busy} onClick={() => void act(() => qualityApi.cancel(credentials), t('accountSettings.qualityStopFailed'))} className={pillButton}>
            {t('accountSettings.stop')}
          </button>
        </div>
      )}

      {data.phase === 'applying' && (
        <p className="mb-3 text-sm">
          {t('accountSettings.converting', { finished: data.apply.done + data.apply.failed.length, total: data.apply.total })}
        </p>
      )}

      {data.phase === 'done' && (
        <div className="mb-3 text-sm">
          <p className="font-bold">
            {t('accountSettings.upgraded', { done: data.apply.done, total: songs(data.apply.total) })}
          </p>
          {data.apply.done > 0 && <p className="text-subdued">{t('accountSettings.qualityRescan')}</p>}
          {data.apply.failed.length > 0 && (
            <ul className="mt-2 flex flex-col gap-1 text-xs text-subdued">
              {data.apply.failed.map((failure, index) => (
                <li key={`${failure.title}-${index}`}>
                  {failure.artist} – {failure.title}: {failure.reason}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {data.found.length > 0 && !isRunning(data) && (
        <>
          <div className="mb-2 flex items-center justify-between gap-3">
            <p className="text-sm">{t('accountSettings.verifiedCopiesReady', { count: data.found.length })}</p>
            <button type="button" onClick={() => setExcluded(selected.length === 0 ? new Set() : new Set(data.found.map((item) => item.file)))} className="text-xs font-bold text-subdued hover:text-white hover:underline">
              {selected.length === 0 ? t('accountSettings.selectAll') : t('accountSettings.selectNone')}
            </button>
          </div>
          <ul className="mb-3 flex max-h-72 flex-col gap-1 overflow-y-auto">
            {data.found.map((item) => (
              <li key={item.file}>
                <label className="flex cursor-pointer items-center gap-3 rounded bg-white/5 px-3 py-2 text-sm hover:bg-white/10">
                  <input type="checkbox" checked={!excluded.has(item.file)} onChange={() => toggle(item.file)} className="size-4 shrink-0 accent-accent" />
                  <span className="min-w-0 flex-1 truncate">
                    {item.title}
                    <span className="ml-2 text-subdued">{item.artist}</span>
                  </span>
                  <span className="shrink-0 text-xs text-subdued">
                    {t('accountSettings.matchAndSize', { percent: Math.round(item.similarity * 100), size: formatBytes(item.sizeBytes) })}
                  </span>
                </label>
              </li>
            ))}
          </ul>
        </>
      )}

      {!isRunning(data) && (
        <div className="flex flex-wrap gap-3">
          {data.found.length > 0 && (
            <button type="button" disabled={busy || selected.length === 0} onClick={() => setConfirming(true)} className={pillButton}>
              {t('accountSettings.upgradeSongs', { songs: songs(selected.length) })}
            </button>
          )}
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              setExcluded(new Set())
              void act(() => qualityApi.scan(credentials, CHECK_PER_RUN), t('accountSettings.qualityCheckFailed'))
            }}
            className={pillButton}
          >
            {data.phase === 'idle' ? t('accountSettings.checkSongs', { amount: CHECK_PER_RUN }) : t('accountSettings.checkMore', { amount: CHECK_PER_RUN })}
          </button>
          {data.found.length > 0 && (
            <button type="button" disabled={busy} onClick={() => void act(() => qualityApi.discard(credentials), t('accountSettings.discardFailed'))} className={pillButton}>
              {t('accountSettings.discard')}
            </button>
          )}
        </div>
      )}

      {confirming && (
        <ConfirmDialog
          title={t('accountSettings.upgradeTitle', { songs: songs(selected.length) })}
          message={t('accountSettings.upgradeMessage')}
          confirmLabel={t('accountSettings.upgrade')}
          onConfirm={() => {
            setConfirming(false)
            void act(() => qualityApi.apply(credentials, selected.map((item) => item.file)), t('accountSettings.upgradeFailed'))
          }}
          onClose={() => setConfirming(false)}
        />
      )}
    </div>
  )
}
