import clsx from 'clsx'
import { Search } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { LoadingState, MessageState } from '../components/PageState'
import { PlayButton } from '../components/PlayButton'
import { useT, type MessageKey } from '../i18n'
import { useDebouncedValue } from '../lib/hooks'
import type { SearchResults, SubsonicPlaylist, SubsonicSong } from '../lib/subsonic/types'
import { AlbumCard, ArtistCard, CardGrid, CoverArt, PlaylistCard, Shelf, SongCover } from '../features/library/cards'
import { useCredentials, usePlaylists, useSearch } from '../features/library/queries'
import { TrackList } from '../features/library/TrackList'
import { primeAudio } from '../features/player/audioEngine'
import { prefetchStream } from '../features/player/prefetch'
import { useIsSourcePlaying, usePlayRemoteCollection } from '../features/player/playback'
import { usePlayerStore } from '../features/player/playerStore'
import { CatalogResults } from '../features/getMusic/CatalogResults'
import { CatalogArtistCard, CatalogPlaylistCard } from '../features/getMusic/CatalogCards'
import { useArtistCatalogSearch, useCatalogSearch, useGetMusicEnabled, usePlaylistCatalogSearch } from '../features/getMusic/hooks'
import { useRecentSearches, useRecordSearch } from '../features/history/hooks'
import { RecentSearches } from '../features/history/RecentSearches'
import { SimilarSongsSection } from '../features/recommendations/SimilarSongsSection'
import { mergeSources } from '../features/recommendations/similar'
import { organizeSearchSongs } from '../features/recommendations/versions'
import { catalogTrackToSong, isMusicLink, type CatalogArtist, type CatalogPlaylist } from '../lib/downtify'

type Filter = 'all' | 'songs' | 'artists' | 'albums' | 'playlists'

// Looking a song up takes the server a fraction of a second, so the top results are ready before one is chosen.
const PREFETCH_RESULTS = 3
const PREFETCH_DELAY_MS = 400

const filterOptions: { value: Filter; labelKey: MessageKey }[] = [
  { value: 'all', labelKey: 'search.filterAll' },
  { value: 'songs', labelKey: 'search.songs' },
  { value: 'artists', labelKey: 'search.artists' },
  { value: 'albums', labelKey: 'search.albums' },
  { value: 'playlists', labelKey: 'search.playlists' },
]

const noResults: SearchResults = { artists: [], albums: [], songs: [] }
const noCatalogPlaylists: CatalogPlaylist[] = []
const noCatalogArtists: CatalogArtist[] = []

const normalizeName = (name: string) => name.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim()

function useSearchSource() {
  const t = useT()
  return useMemo(() => ({ type: 'search' as const, name: t('search.title') }), [t])
}

export function SearchPage() {
  const t = useT()
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
  const credentials = useCredentials()
  const query = searchParams.get('q') ?? ''
  const debouncedQuery = useDebouncedValue(query, 300)
  const { data: results, isPending, isError } = useSearch(debouncedQuery)
  const { data: playlists = [] } = usePlaylists()
  const [filter, setFilter] = useState<Filter>('all')
  const getMusicEnabled = useGetMusicEnabled()
  const catalogQuery = useDebouncedValue(query, 600)
  const { data: recentSearches } = useRecentSearches()
  useRecordSearch(query)
  const showLink = getMusicEnabled && isMusicLink(query)
  const catalog = useCatalogSearch(catalogQuery, getMusicEnabled && !showLink)
  const term = debouncedQuery.trim().toLowerCase()
  const matchingPlaylists = term ? playlists.filter((playlist) => playlist.name.toLowerCase().includes(term)) : []
  const library = results ?? noResults
  const catalogTracks = !catalog.link ? catalog.data : undefined
  const catalogSongs = useMemo(() => (catalogTracks ?? []).map((track) => catalogTrackToSong(credentials, track)), [catalogTracks, credentials])
  const catalogPending = getMusicEnabled && !showLink && catalogQuery.trim().length >= 2 && (catalog.isPending || catalogQuery !== query)
  const wantsCatalogPlaylists = getMusicEnabled && !showLink && (filter === 'all' || filter === 'playlists')
  const catalogPlaylistSearch = usePlaylistCatalogSearch(catalogQuery, wantsCatalogPlaylists)
  const catalogPlaylists = catalogPlaylistSearch.data ?? noCatalogPlaylists
  const catalogPlaylistsPending = wantsCatalogPlaylists && catalogQuery.trim().length >= 2 && (catalogPlaylistSearch.isPending || catalogQuery !== query)
  const wantsCatalogArtists = getMusicEnabled && !showLink && (filter === 'all' || filter === 'artists')
  const catalogArtistSearch = useArtistCatalogSearch(catalogQuery, wantsCatalogArtists)
  const catalogArtists = catalogArtistSearch.data ?? noCatalogArtists
  const catalogArtistsPending = wantsCatalogArtists && catalogQuery.trim().length >= 2 && (catalogArtistSearch.isPending || catalogQuery !== query)

  function handleQueryChange(value: string) {
    navigate(value ? `/search?q=${encodeURIComponent(value)}` : '/search', { replace: true })
  }

  return (
    <div className="pb-8">
      <div className="sticky top-0 z-10 bg-surface px-4 pt-4 pb-3 md:hidden">
        <h1 className="mb-4 text-2xl font-bold">{t('search.title')}</h1>
        <label className="flex h-12 items-center gap-3 rounded-md bg-white px-3 text-black">
          <Search className="size-6" />
          <input type="search" value={query} onChange={(event) => handleQueryChange(event.target.value)} placeholder={t('search.placeholder')} className="w-full bg-transparent text-base font-medium outline-none placeholder:text-neutral-600" />
        </label>
      </div>

      {!term ? (
        recentSearches?.length ? (
          <div className="pt-4 md:pt-6">
            <RecentSearches />
          </div>
        ) : (
          <MessageState title={t('search.emptyTitle')} message={t('search.emptyMessage')} />
        )
      ) : showLink ? (
        <div className="pt-2 md:pt-6">
          <CatalogResults query={catalogQuery} />
        </div>
      ) : (
        <>
          <div className="scrollbar-none flex gap-2 overflow-x-auto px-4 pt-2 pb-4 md:px-6 md:pt-6">
            {filterOptions.map((option) => (
              <button key={option.value} type="button" aria-pressed={filter === option.value} onClick={() => setFilter(option.value)} className={clsx('shrink-0 rounded-full px-3 py-1.5 text-sm transition', filter === option.value ? 'bg-white text-black' : 'bg-highlight hover:bg-white/20')}>
                {t(option.labelKey)}
              </button>
            ))}
          </div>
          {isPending && !results ? (
            <LoadingState />
          ) : isError && !getMusicEnabled ? (
            <MessageState title={t('search.failedTitle')} message={t('search.failedMessage')} />
          ) : (
            <Results results={library} extraSongs={catalogSongs} extraPending={catalogPending} playlists={matchingPlaylists} extraPlaylists={catalogPlaylists} extraPlaylistsPending={catalogPlaylistsPending} extraArtists={catalogArtists} extraArtistsPending={catalogArtistsPending} filter={filter} query={debouncedQuery} />
          )}
        </>
      )}
    </div>
  )
}

function Results({ results, extraSongs, extraPending, playlists, extraPlaylists, extraPlaylistsPending, extraArtists, extraArtistsPending, filter, query }: { results: SearchResults; extraSongs: SubsonicSong[]; extraPending: boolean; playlists: SubsonicPlaylist[]; extraPlaylists: CatalogPlaylist[]; extraPlaylistsPending: boolean; extraArtists: CatalogArtist[]; extraArtistsPending: boolean; filter: Filter; query: string }) {
  const t = useT()
  const searchSource = useSearchSource()
  const { main: songs, more: otherVersions } = useMemo(() => organizeSearchSongs(mergeSources(results.songs, extraSongs), query), [results.songs, extraSongs, query])
  useEffect(() => {
    if (extraPending) return
    const timer = setTimeout(() => songs.slice(0, 6).filter((song) => song.external).slice(0, PREFETCH_RESULTS).forEach((song) => prefetchStream(song.external?.streamUrl)), PREFETCH_DELAY_MS)
    return () => clearTimeout(timer)
  }, [songs, extraPending])
  const newArtists = useMemo(() => {
    const known = new Set(results.artists.map((artist) => normalizeName(artist.name)))
    return extraArtists.filter((artist) => !known.has(normalizeName(artist.name)))
  }, [results.artists, extraArtists])
  const counts: Record<Filter, number> = { all: songs.length + results.artists.length + results.albums.length + playlists.length + extraPlaylists.length + newArtists.length, songs: songs.length, artists: results.artists.length + newArtists.length, albums: results.albums.length, playlists: playlists.length + extraPlaylists.length }
  if (counts[filter] === 0) {
    if ((extraPending && (filter === 'all' || filter === 'songs')) || (extraPlaylistsPending && (filter === 'all' || filter === 'playlists')) || (extraArtistsPending && (filter === 'all' || filter === 'artists'))) return <LoadingState />
    return <MessageState title={t('search.noResultsTitle', { query })} message={t('search.noResultsMessage')} />
  }

  if (filter === 'songs') {
    return (
      <>
        <TrackList songs={songs} source={searchSource} showAlbum showCover />
        <OtherVersions songs={otherVersions} />
      </>
    )
  }
  if (filter === 'artists') {
    return (
      <>
        {results.artists.length > 0 && <CardGrid>{results.artists.map((artist) => <ArtistCard key={artist.id} artist={artist} fluid />)}</CardGrid>}
        {newArtists.length > 0 && (
          <section className="mt-2">
            <h2 className="mb-1 px-4 text-xl font-bold md:px-6 md:text-2xl">{t('search.artistsYoutube')}</h2>
            <CardGrid>{newArtists.map((artist) => <CatalogArtistCard key={artist.id} artist={artist} fluid />)}</CardGrid>
          </section>
        )}
      </>
    )
  }
  if (filter === 'albums') return <CardGrid>{results.albums.map((album) => <AlbumCard key={album.id} album={album} fluid />)}</CardGrid>
  if (filter === 'playlists') {
    return (
      <>
        {playlists.length > 0 && <CardGrid>{playlists.map((playlist) => <PlaylistCard key={playlist.id} playlist={playlist} fluid />)}</CardGrid>}
        {extraPlaylists.length > 0 && (
          <section className="mt-2">
            <h2 className="mb-1 px-4 text-xl font-bold md:px-6 md:text-2xl">{t('search.playlistsYoutube')}</h2>
            <CardGrid>{extraPlaylists.map((playlist) => <CatalogPlaylistCard key={playlist.id} playlist={playlist} fluid />)}</CardGrid>
          </section>
        )}
      </>
    )
  }

  return (
    <>
      <div className="mb-6 grid gap-6 px-4 md:px-6 lg:grid-cols-[2fr_3fr]">
        <TopResult results={results} song={songs[0]} />
        {songs.length > 0 && (
          <section className="min-w-0">
            <h2 className="mb-2 text-xl font-bold md:text-2xl">{t('search.songs')}</h2>
            <div className="-mx-4">
              <TrackList songs={songs.slice(0, 4)} source={searchSource} showCover showHeader={false} />
            </div>
          </section>
        )}
      </div>
      <OtherVersions songs={otherVersions} />
      {songs[0] && <SimilarSongsSection seed={songs[0]} exclude={songs} />}
      {results.artists.length > 0 && (
        <Shelf title={t('search.artists')}>
          {results.artists.map((artist) => (
            <ArtistCard key={artist.id} artist={artist} />
          ))}
        </Shelf>
      )}
      {newArtists.length > 0 && (
        <Shelf title={t('search.artistsYoutube')}>
          {newArtists.map((artist) => (
            <CatalogArtistCard key={artist.id} artist={artist} />
          ))}
        </Shelf>
      )}
      {results.albums.length > 0 && (
        <Shelf title={t('search.albums')}>
          {results.albums.map((album) => (
            <AlbumCard key={album.id} album={album} />
          ))}
        </Shelf>
      )}
      {playlists.length > 0 && (
        <Shelf title={t('search.playlists')}>
          {playlists.map((playlist) => (
            <PlaylistCard key={playlist.id} playlist={playlist} />
          ))}
        </Shelf>
      )}
      {extraPlaylists.length > 0 && (
        <Shelf title={t('search.playlistsYoutube')}>
          {extraPlaylists.map((playlist) => (
            <CatalogPlaylistCard key={playlist.id} playlist={playlist} />
          ))}
        </Shelf>
      )}
    </>
  )
}

// Remixes, covers, karaoke and the like that the search did not ask for, one tap away instead of mixed into the results.
function OtherVersions({ songs }: { songs: SubsonicSong[] }) {
  const t = useT()
  const searchSource = useSearchSource()
  const [open, setOpen] = useState(false)
  if (songs.length === 0) return null
  return (
    <section className="mb-6 px-4 md:px-6">
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="rounded-full border border-white/40 px-4 py-1.5 text-sm font-bold transition hover:scale-105 hover:border-white">
        {open ? t('search.hideVersions') : t('search.showVersions', { count: songs.length })}
      </button>
      {open && (
        <div className="-mx-4 mt-3 md:-mx-6">
          <TrackList songs={songs} source={searchSource} showCover showHeader={false} />
        </div>
      )}
    </section>
  )
}

function TopResult({ results, song }: { results: SearchResults; song?: SubsonicSong }) {
  const t = useT()
  const searchSource = useSearchSource()
  const artist = results.artists[0]
  const album = results.albums[0]
  const albumSource = { type: 'album' as const, id: album?.id ?? '', name: album?.name ?? '' }
  const albumPlaying = useIsSourcePlaying(albumSource)
  const playCollection = usePlayRemoteCollection()

  const cardClass = 'group relative flex flex-col gap-4 rounded-lg bg-white/5 p-5 transition-colors hover:bg-white/10'
  const heading = <h2 className="mb-2 text-xl font-bold md:text-2xl">{t('search.topResult')}</h2>

  if (artist) {
    return (
      <section>
        {heading}
        <Link to={`/artist/${artist.id}`} className={cardClass}>
          <CoverArt coverArtId={artist.coverArt ?? artist.id} size={200} kind="artist" className="size-24 rounded-full shadow-lg" />
          <div>
            <p className="truncate text-3xl font-bold">{artist.name}</p>
            <p className="mt-1 text-sm text-subdued">{t('search.typeArtist')}</p>
          </div>
        </Link>
      </section>
    )
  }

  if (album) {
    return (
      <section>
        {heading}
        <Link to={`/album/${album.id}`} className={cardClass}>
          <CoverArt coverArtId={album.coverArt} size={200} className="size-24 rounded shadow-lg" />
          <div>
            <p className="truncate text-3xl font-bold">{album.name}</p>
            <p className="mt-1 text-sm text-subdued">{t('search.typeAlbum')} • {album.artist}</p>
          </div>
          <span className="absolute right-5 bottom-5 hidden md:block">
            <PlayButton playing={albumPlaying} label={album.name} onClick={() => void playCollection(albumSource)} />
          </span>
        </Link>
      </section>
    )
  }

  if (!song) return null
  return (
    <section>
      {heading}
      <button
        type="button"
        onClick={() => {
          primeAudio()
          usePlayerStore.getState().playQueue([song], 0, searchSource)
        }}
        className={clsx(cardClass, 'w-full text-left')}
      >
        <SongCover song={song} size={200} className="size-24 rounded shadow-lg" />
        <div className="min-w-0">
          <p className="truncate text-3xl font-bold">{song.title}</p>
          <p className="mt-1 text-sm text-subdued">{t('search.typeSong')} • {song.artist}</p>
        </div>
      </button>
    </section>
  )
}
