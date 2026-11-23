import { showToast } from '../../components/toastStore'
import { useT } from '../../i18n'
import { formatBytes } from '../../lib/format'
import { clearPlaybackCache, PLAYBACK_CACHE_LIMITS_MB, usePlaybackCacheStore } from '../player/playbackCache'

export function PlaybackCacheSettings() {
  const t = useT()
  const songs = usePlaybackCacheStore((state) => state.songs)
  const limitMb = usePlaybackCacheStore((state) => state.limitMb)
  const setLimitMb = usePlaybackCacheStore((state) => state.setLimitMb)
  const cached = Object.values(songs)
  const bytes = cached.reduce((sum, song) => sum + song.bytes, 0)

  async function handleClear() {
    await clearPlaybackCache()
    showToast(t('accountSettings.cacheCleared'))
  }

  return (
    <div className="flex flex-col gap-3 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-8">
      <div>
        <p className="text-sm">{t('accountSettings.recentlyPlayed')}</p>
        <p className="text-sm text-subdued">{t('accountSettings.cacheDescription')}</p>
        <p className="text-sm text-subdued">
          {t('accountSettings.cacheUsage', { songs: t('common.songs', { count: cached.length }), size: formatBytes(bytes) })}
        </p>
      </div>
      <div className="flex shrink-0 items-center gap-3">
        <select aria-label={t('accountSettings.cacheLimitLabel')} value={limitMb} onChange={(event) => setLimitMb(Number(event.target.value))} className="rounded bg-highlight px-3 py-2 text-base outline-none focus:ring-2 focus:ring-white md:text-sm">
          {PLAYBACK_CACHE_LIMITS_MB.map((limit) => (
            <option key={limit} value={limit}>
              {limit === 0 ? t('accountSettings.cacheOff') : formatBytes(limit * 1024 * 1024)}
            </option>
          ))}
        </select>
        <button type="button" disabled={cached.length === 0} onClick={() => void handleClear()} className="rounded-full border border-white/50 px-5 py-2 text-sm font-bold transition hover:scale-105 hover:border-white disabled:pointer-events-none disabled:opacity-40">
          {t('accountSettings.clear')}
        </button>
      </div>
    </div>
  )
}
