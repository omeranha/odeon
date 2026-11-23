import { audioCacheKey, PLAYBACK_CACHE, SONG_CACHE_MAX_BYTES_PARAM, SONG_CACHE_PARAM, type PlaybackCacheCommand, type PlaybackCacheEvent } from './lib/offlineCaches'

declare let self: ServiceWorkerGlobalScope

const DEFAULT_MAX_BYTES = 150 * 1024 * 1024

const inFlight = new Map<string, AbortController>()
const upcomingSongs = new Set<string>()

export function isCachedSongRequest(request: Request, url: URL): boolean {
	return request.method === 'GET' && url.searchParams.has(SONG_CACHE_PARAM)
}

function withoutHints(url: URL): string {
	const clean = new URL(url)
	clean.searchParams.delete(SONG_CACHE_PARAM)
	clean.searchParams.delete(SONG_CACHE_MAX_BYTES_PARAM)
	return clean.href
}

interface ByteRange {
	start: number
	end?: number
}

function parseRange(header: string | null): ByteRange | null | 'invalid' {
	if (!header) return null
	const match = /^bytes=(\d+)-(\d*)$/.exec(header.trim())
	if (!match) return 'invalid'
	return { start: Number(match[1]), end: match[2] === '' ? undefined : Number(match[2]) }
}

function partialHeaders(contentType: string, start: number, end: number, length: number): Headers {
	return new Headers({ 'Content-Type': contentType, 'Accept-Ranges': 'bytes', 'Content-Length': String(end - start + 1), 'Content-Range': `bytes ${start}-${end}/${length}` })
}

async function fromCache(cached: Response, range: ByteRange | null): Promise<Response> {
	const blob = await cached.blob()
	const contentType = cached.headers.get('Content-Type') ?? blob.type
	if (!range) return new Response(blob, { status: 200, headers: { 'Content-Type': contentType, 'Accept-Ranges': 'bytes', 'Content-Length': String(blob.size) } })
	if (range.start >= blob.size) return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${blob.size}` } })
	const end = Math.min(range.end ?? blob.size - 1, blob.size - 1)
	return new Response(blob.slice(range.start, end + 1), { status: 206, headers: partialHeaders(contentType, range.start, end, blob.size) })
}

// Rebuilt so its URL is empty like the other responses of the same song; the media element treats a different URL as a redirect.
async function passthrough(request: Request, url: URL): Promise<Response> {
	const upstream = await fetch(new Request(withoutHints(url), { headers: request.headers, mode: 'same-origin', credentials: 'same-origin' }))
	return new Response(upstream.body, { status: upstream.status, statusText: upstream.statusText, headers: upstream.headers })
}

// Stops after `limit` bytes, for a request that asked for only the start of the file.
function firstBytes(source: ReadableStream<Uint8Array>, limit: number): ReadableStream<Uint8Array> {
	const reader = source.getReader()
	let sent = 0
	return new ReadableStream<Uint8Array>({
		async pull(controller) {
			const { done, value } = await reader.read()
			if (done || !value) {
				controller.close()
				return
			}
			const chunk = sent + value.byteLength > limit ? value.subarray(0, limit - sent) : value
			sent += chunk.byteLength
			controller.enqueue(chunk)
			if (sent >= limit) {
				controller.close()
				void reader.cancel()
			}
		},
		cancel: (reason) => reader.cancel(reason),
	})
}

// Errors the stream, so nothing is stored, when the file turns out shorter or longer than announced.
function checkedLength(expected: number, maxBytes: number): TransformStream<Uint8Array, Uint8Array> {
	let received = 0
	return new TransformStream<Uint8Array, Uint8Array>({
		transform(chunk, controller) {
			received += chunk.byteLength
			if (received > maxBytes) controller.error(new Error('Song is larger than allowed'))
			else controller.enqueue(chunk)
		},
		flush(controller) {
			if (received !== expected) controller.error(new Error('Song was cut off'))
		},
	})
}

async function announce(event: PlaybackCacheEvent) {
	for (const client of await self.clients.matchAll({ type: 'window' })) client.postMessage(event)
}

async function store(songId: string, body: ReadableStream<Uint8Array>, contentType: string, length: number, maxBytes: number): Promise<void> {
	const upcoming = upcomingSongs.delete(songId)
	try {
		const cache = await caches.open(PLAYBACK_CACHE)
		await cache.put(audioCacheKey(songId), new Response(body.pipeThrough(checkedLength(length, maxBytes)), { headers: { 'Content-Type': contentType } }))
		await announce({ type: 'playback-cached', songId, bytes: length, upcoming })
	} catch {
		// Cut off, skipped or out of space: nothing was stored and the song just streams next time.
	} finally {
		inFlight.delete(songId)
	}
}

// A proxy or CDN that compresses or re-chunks the stream drops Content-Length. Then the file can't be answered in ranges, so the app is told to save songs itself.
function cacheableLength(response: Response, maxBytes: number): number | null {
	const contentType = response.headers.get('Content-Type') ?? ''
	const length = Number(response.headers.get('Content-Length'))
	if (response.status !== 200 || !response.body || !/^(audio|video)\//.test(contentType)) return null
	if (!Number.isInteger(length) || length <= 0) {
		void announce({ type: 'playback-cache-unsupported' })
		return null
	}
	return length <= maxBytes ? length : null
}

// One request feeds both the player and the cache. The player's range requests that start at the beginning are answered from the
// full download; seeks past it go to the network as usual, and the cache keeps filling in the background.
export async function serveCachedSong(request: Request, url: URL, event: ExtendableEvent): Promise<Response> {
	const songId = url.searchParams.get(SONG_CACHE_PARAM) ?? ''
	const maxBytes = Number(url.searchParams.get(SONG_CACHE_MAX_BYTES_PARAM)) || DEFAULT_MAX_BYTES
	const range = parseRange(request.headers.get('Range'))
	if (range === 'invalid') return passthrough(request, url)

	const cached = await (await caches.open(PLAYBACK_CACHE)).match(audioCacheKey(songId))
	if (cached) return fromCache(cached, range)
	if ((range && range.start > 0) || inFlight.has(songId)) return passthrough(request, url)

	const controller = new AbortController()
	inFlight.set(songId, controller)
	let response: Response
	try {
		response = await fetch(withoutHints(url), { mode: 'same-origin', credentials: 'same-origin', signal: controller.signal })
	} catch (error) {
		inFlight.delete(songId)
		throw error
	}
	const length = cacheableLength(response, maxBytes)
	if (length === null || !response.body) {
		inFlight.delete(songId)
		void response.body?.cancel()
		return passthrough(request, url)
	}

	const contentType = response.headers.get('Content-Type') ?? 'audio/mpeg'
	const [forCache, forPlayer] = response.body.tee()
	event.waitUntil(store(songId, forCache, contentType, length, maxBytes))

	if (!range) return new Response(forPlayer, { status: 200, headers: { 'Content-Type': contentType, 'Accept-Ranges': 'bytes', 'Content-Length': String(length) } })
	const end = Math.min(range.end ?? length - 1, length - 1)
	return new Response(end === length - 1 ? forPlayer : firstBytes(forPlayer, end + 1), { status: 206, headers: partialHeaders(contentType, 0, end, length) })
}

async function saveInBackground(songId: string, url: string, maxBytes: number) {
	if (inFlight.has(songId) || (await (await caches.open(PLAYBACK_CACHE)).match(audioCacheKey(songId)))) {
		upcomingSongs.delete(songId)
		return
	}
	const controller = new AbortController()
	inFlight.set(songId, controller)
	try {
		const response = await fetch(url, { mode: 'same-origin', credentials: 'same-origin', signal: controller.signal })
		const length = cacheableLength(response, maxBytes)
		if (length === null || !response.body) {
			inFlight.delete(songId)
			void response.body?.cancel()
			return
		}
		await store(songId, response.body, response.headers.get('Content-Type') ?? 'audio/mpeg', length, maxBytes)
	} catch {
		inFlight.delete(songId)
	}
}

self.addEventListener('message', (event) => {
	const command = event.data as PlaybackCacheCommand | undefined
	if (!command) return
	if (command.type === 'hello') {
		event.source?.postMessage({ type: 'playback-cache-ready' } satisfies PlaybackCacheEvent)
	} else if (command.type === 'cache-song') {
		if (command.upcoming) upcomingSongs.add(command.songId)
		event.waitUntil(saveInBackground(command.songId, command.url, command.maxBytes))
	} else if (command.type === 'cancel-caching') {
		for (const [songId, controller] of inFlight) if (songId !== command.keepSongId) controller.abort()
	}
})
