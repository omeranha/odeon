export interface CatalogPlaylistResult {
	id: string
	title: string
	subtitle?: string
	coverUrl?: string
	url: string
}

export interface CatalogArtistResult {
	id: string
	name: string
	subtitle?: string
	coverUrl?: string
	url: string
}

interface Run {
	text?: string
}

interface Thumbnail {
	url?: string
	width?: number
}

interface ListItem {
	navigationEndpoint?: { browseEndpoint?: { browseId?: string } }
	flexColumns?: { musicResponsiveListItemFlexColumnRenderer?: { text?: { runs?: Run[] } } }[]
	thumbnail?: { musicThumbnailRenderer?: { thumbnail?: { thumbnails?: Thumbnail[] } } }
}

interface SearchResponse {
	contents?: { tabbedSearchResultsRenderer?: { tabs?: { tabRenderer?: { content?: { sectionListRenderer?: { contents?: { musicShelfRenderer?: { contents?: { musicResponsiveListItemRenderer?: ListItem }[] } }[] } } } }[] } }
}

const SEARCH_URL = 'https://music.youtube.com/youtubei/v1/search?prettyPrint=false'
const CLIENT_CONTEXT = { clientName: 'WEB_REMIX', clientVersion: '1.20250101.01.00', hl: 'en', gl: 'US' }
const USER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:128.0) Gecko/20100101 Firefox/128.0'
// The "Playlists" and "Artists" filters of YouTube Music search, as ytmusicapi sends them. The playlist value ends in an escaped "=" that the
// artist value must not have, or YouTube mixes songs and albums into the artist results. The "Featured playlists" variant returns videos mixed in.
const PLAYLIST_FILTER = 'Eg-KAQwIABAAGAAgACgBMABqChAEEAMQCRAFEAo%3D'
const ARTIST_FILTER = 'EgWKAQIgAWoMEA4QChADEAQQCRAF'
const PLAYLIST_ID_PATTERN = /^[A-Za-z0-9_-]{10,80}$/
const CHANNEL_ID_PATTERN = /^UC[A-Za-z0-9_-]{22}$/
const REQUEST_TIMEOUT_MS = 15_000
const CACHE_TTL_MS = 10 * 60 * 1000
const CACHE_LIMIT = 400
const MAX_RESULTS = 20
const ARTIST_COVER_SIZE = 300

function textOf(column: NonNullable<ListItem['flexColumns']>[number] | undefined): string[] {
	const runs = column?.musicResponsiveListItemFlexColumnRenderer?.text?.runs ?? []
	return runs.map((run) => run.text ?? '').filter((text) => text.trim() !== '' && text.trim() !== '•')
}

function coverOf(item: ListItem, minWidth: number): string | undefined {
	const thumbnails = item.thumbnail?.musicThumbnailRenderer?.thumbnail?.thumbnails ?? []
	const url = (thumbnails.find((thumbnail) => (thumbnail.width ?? 0) >= minWidth) ?? thumbnails.at(-1))?.url
	return url?.startsWith('https://') ? url : undefined
}

function parsePlaylist(item: ListItem): CatalogPlaylistResult | null {
	const browseId = item.navigationEndpoint?.browseEndpoint?.browseId
	if (!browseId?.startsWith('VL')) return null
	const id = browseId.slice(2)
	const title = textOf(item.flexColumns?.[0]).join('')
	if (!title || !PLAYLIST_ID_PATTERN.test(id)) return null
	const subtitle = textOf(item.flexColumns?.[1]).join(' • ')
	return { id, title, subtitle: subtitle || undefined, coverUrl: coverOf(item, 300), url: `https://music.youtube.com/playlist?list=${id}` }
}

// Artist thumbnails come at 60 and 120 pixels; the image host serves other sizes when the size in the URL is changed.
function parseArtist(item: ListItem): CatalogArtistResult | null {
	const id = item.navigationEndpoint?.browseEndpoint?.browseId
	const name = textOf(item.flexColumns?.[0]).join('')
	if (!id || !name || !CHANNEL_ID_PATTERN.test(id)) return null
	const [label, ...details] = textOf(item.flexColumns?.[1])
	const subtitle = (label === 'Artist' ? details : [label, ...details]).filter(Boolean).join(' • ')
	const cover = coverOf(item, 120)?.replace(/=w\d+-h\d+/, `=w${ARTIST_COVER_SIZE}-h${ARTIST_COVER_SIZE}`)
	return { id, name, subtitle: subtitle || undefined, coverUrl: cover, url: `https://music.youtube.com/channel/${id}` }
}

function itemsOf(response: SearchResponse): ListItem[] {
	const sections = response.contents?.tabbedSearchResultsRenderer?.tabs?.[0]?.tabRenderer?.content?.sectionListRenderer?.contents ?? []
	return sections.flatMap((section) => section.musicShelfRenderer?.contents ?? []).flatMap((entry) => (entry.musicResponsiveListItemRenderer ? [entry.musicResponsiveListItemRenderer] : []))
}

export function parsePlaylistResults(response: SearchResponse): CatalogPlaylistResult[] {
	return itemsOf(response).map(parsePlaylist).filter((result) => result !== null).slice(0, MAX_RESULTS)
}

export function parseArtistResults(response: SearchResponse): CatalogArtistResult[] {
	return itemsOf(response).map(parseArtist).filter((result) => result !== null).slice(0, MAX_RESULTS)
}

export function createCatalogSearch() {
	const cache = new Map<string, { at: number; ready: Promise<unknown> }>()

	async function fetchResponse(query: string, params: string): Promise<SearchResponse> {
		const response = await fetch(SEARCH_URL, {
			method: 'POST',
			headers: { 'Content-Type': 'application/json', Origin: 'https://music.youtube.com', 'User-Agent': USER_AGENT },
			body: JSON.stringify({ context: { client: CLIENT_CONTEXT }, query, params }),
			signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
		})
		if (!response.ok) throw new Error(`YouTube Music answered HTTP ${response.status}`)
		return (await response.json()) as SearchResponse
	}

	function cached<T>(kind: string, query: string, load: () => Promise<T>): Promise<T> {
		const key = `${kind}:${query.toLowerCase()}`
		const entry = cache.get(key)
		if (entry && Date.now() - entry.at < CACHE_TTL_MS) return entry.ready as Promise<T>
		const ready = load()
		if (cache.size >= CACHE_LIMIT) cache.delete(cache.keys().next().value as string)
		cache.set(key, { at: Date.now(), ready })
		ready.catch(() => cache.delete(key))
		return ready
	}

	return {
		playlists: (query: string) => cached('playlists', query, async () => parsePlaylistResults(await fetchResponse(query, PLAYLIST_FILTER))),
		artists: (query: string) => cached('artists', query, async () => parseArtistResults(await fetchResponse(query, ARTIST_FILTER))),
	}
}

export type CatalogSearch = ReturnType<typeof createCatalogSearch>