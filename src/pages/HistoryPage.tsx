import { useMemo, useState } from 'react'
import { Clock } from 'lucide-react'
import { LoadingState, MessageState } from '../components/PageState'
import { showToast } from '../components/toastStore'
import { useLocale, useT } from '../i18n'
import { formatListeningTime } from '../lib/format'
import { fromRemoteSong } from '../lib/remote'
import { useHistoryActions, useListeningUsage, useRecentPlays } from '../features/history/hooks'
import { RecentSearches } from '../features/history/RecentSearches'
import { useStarred } from '../features/library/queries'
import { TrackList } from '../features/library/TrackList'
import { credentialsOf, useCurrentProfile } from '../features/profiles/profileStore'

const MONTHS_SHOWN = 12

function currentMonth(): string {
  const now = new Date()
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
}

function monthLabel(month: string, locale: string): string {
  const [year, number] = month.split('-').map(Number)
  return new Date(year, number - 1, 1).toLocaleDateString(locale, { month: 'long', year: 'numeric' })
}

export function HistoryPage() {
  const t = useT()
  return (
    <div className="pb-8">
      <h1 className="px-4 pt-6 pb-4 text-2xl font-bold md:px-6 md:pt-8 md:text-3xl">{t('historyPage.title')}</h1>
      <ListeningTime />
      <RecentlyPlayed />
      <RecentSearches />
    </div>
  )
}

function ListeningTime() {
  const t = useT()
  const locale = useLocale()
  const { data, isPending, isError } = useListeningUsage()
  const thisMonth = currentMonth()
  const months = useMemo(() => {
    const listened = new Map((data?.months ?? []).map((entry) => [entry.month, entry.seconds]))
    listened.set(thisMonth, listened.get(thisMonth) ?? 0)
    return [...listened].map(([month, seconds]) => ({ month, seconds })).sort((a, b) => b.month.localeCompare(a.month)).slice(0, MONTHS_SHOWN)
  }, [data, thisMonth])
  const longest = Math.max(...months.map((entry) => entry.seconds), 1)

  return (
    <section className="mb-8 px-4 md:px-6">
      <h2 className="mb-3 text-xl font-bold md:text-2xl">{t('historyPage.listeningTime')}</h2>
      {isPending ? (
        <LoadingState />
      ) : isError ? (
        <p className="text-sm text-subdued">{t('historyPage.listeningTimeFailed')}</p>
      ) : (
        <div className="rounded-lg bg-white/5 p-4">
          <p className="text-sm text-subdued">{monthLabel(thisMonth, locale)}</p>
          <p className="mb-4 text-3xl font-bold">{formatListeningTime(months[0].seconds)}</p>
          <ul className="flex flex-col gap-2">
            {months.slice(1).map((entry) => (
              <li key={entry.month} className="grid grid-cols-[8rem_1fr_6rem] items-center gap-3 text-sm">
                <span className="truncate text-subdued">{monthLabel(entry.month, locale)}</span>
                <span className="h-1.5 overflow-hidden rounded-full bg-white/10">
                  <span className="block h-full rounded-full bg-accent" style={{ width: `${(entry.seconds / longest) * 100}%` }} />
                </span>
                <span className="text-right tabular-nums">{formatListeningTime(entry.seconds)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  )
}

function RecentlyPlayed() {
  const t = useT()
  const source = useMemo(() => ({ type: 'history' as const, name: t('historyPage.title') }), [t])
  const profile = useCurrentProfile()
  const { data, isPending, isError } = useRecentPlays()
  const { data: starred } = useStarred()
  const { clearPlays } = useHistoryActions()
  const [clearing, setClearing] = useState(false)

  const songs = useMemo(() => {
    const starredAt = new Map((starred?.song ?? []).map((song) => [song.id, song.starred]))
    return (data ?? []).map((entry) => ({ ...fromRemoteSong(entry.song, credentialsOf(profile)), starred: starredAt.get(entry.song.id) }))
  }, [data, starred, profile])

  async function handleClear() {
    setClearing(true)
    await clearPlays().catch(() => showToast(t('historyPage.clearFailed')))
    setClearing(false)
  }

  return (
    <section className="mb-8">
      <div className="mb-2 flex items-center justify-between gap-3 px-4 md:px-6">
        <h2 className="text-xl font-bold md:text-2xl">{t('historyPage.recentlyPlayed')}</h2>
        {songs.length > 0 && (
          <button type="button" disabled={clearing} onClick={() => void handleClear()} className="text-sm font-bold text-subdued hover:text-white hover:underline disabled:opacity-50">
            {t('historyPage.clearHistory')}
          </button>
        )}
      </div>
      {isPending ? (
        <LoadingState />
      ) : isError ? (
        <MessageState title={t('historyPage.loadFailedTitle')} message={t('historyPage.loadFailedMessage')} />
      ) : songs.length === 0 ? (
        <MessageState icon={<Clock className="size-12 text-subdued" />} title={t('historyPage.emptyTitle')} message={t('historyPage.emptyMessage')} />
      ) : (
        <TrackList songs={songs} source={source} showAlbum showCover showHeader={false} />
      )}
    </section>
  )
}
