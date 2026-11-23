import { useEffect, useState } from 'react'
import { ConfirmDialog } from '../../components/Dialog'
import { showToast } from '../../components/toastStore'
import { useT } from '../../i18n'
import { formatBytes } from '../../lib/format'
import { removeAllDownloads, useDownloadStore } from './downloadManager'

export function StorageSettings() {
  const t = useT()
  const songs = useDownloadStore((state) => state.songs)
  const downloadedCount = Object.values(songs).filter((song) => song.state === 'done').length
  const pendingCount = Object.values(songs).filter((song) => song.state === 'queued' || song.state === 'downloading').length
  const [estimate, setEstimate] = useState<{ usage: number; quota: number; persisted: boolean }>()
  const [confirming, setConfirming] = useState(false)

  useEffect(() => {
    let cancelled = false
    void (async () => {
      if (!navigator.storage?.estimate) return
      const [{ usage = 0, quota = 0 }, persisted] = await Promise.all([navigator.storage.estimate(), navigator.storage.persisted?.() ?? Promise.resolve(false)])
      if (!cancelled) setEstimate({ usage, quota, persisted })
    })()
    return () => {
      cancelled = true
    }
  }, [downloadedCount])

  async function handleRemoveAll() {
    setConfirming(false)
    await removeAllDownloads()
    showToast(t('downloads.allRemoved'))
  }

  return (
    <>
      <div className="flex flex-col gap-3 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-8">
        <div>
          <p className="text-sm">
            {pendingCount > 0 ? t('downloads.songsInProgress', { songs: t('downloads.songs', { count: downloadedCount }), pending: pendingCount }) : t('downloads.songs', { count: downloadedCount })}
          </p>
          {estimate && (
            <p className="text-sm text-subdued">
              {t('downloads.storageUsage', { used: formatBytes(estimate.usage), quota: formatBytes(estimate.quota) })}{' '}
              {estimate.persisted ? t('downloads.persisted') : t('downloads.notPersisted')}
            </p>
          )}
        </div>
        <button type="button" disabled={downloadedCount + pendingCount === 0} onClick={() => setConfirming(true)} className="shrink-0 rounded-full border border-white/50 px-5 py-2 text-sm font-bold transition hover:scale-105 hover:border-white disabled:pointer-events-none disabled:opacity-40">
          {t('downloads.removeAll')}
        </button>
      </div>
      {confirming && <ConfirmDialog title={t('downloads.removeAllTitle')} message={t('downloads.removeAllMessage')} confirmLabel={t('downloads.remove')} onConfirm={() => void handleRemoveAll()} onClose={() => setConfirming(false)} />}
    </>
  )
}
