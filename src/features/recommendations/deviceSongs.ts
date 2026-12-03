import type { SubsonicSong } from '../../lib/subsonic/types'
import { hasDeviceCopy } from '../downloads/availability'
import { offlineDb } from '../downloads/offlineDb'
import { comparable, firstArtistOf, withoutKnown } from './similar'

const SUGGESTIONS = 20

function sample<T>(items: T[]): T[] {
	const result = [...items]
	for (let index = result.length - 1; index > 0; index--) {
		const swapWith = Math.floor(Math.random() * (index + 1))
		;[result[index], result[swapWith]] = [result[swapWith], result[index]]
	}
	return result
}

// How close a song on the device is to the one that just played: same artist, then same album, then same genre.
function closeness(song: SubsonicSong, seed: SubsonicSong): number {
	const artist = comparable(firstArtistOf(seed))
	if (artist && comparable(firstArtistOf(song)) === artist) return 3
	if (seed.albumId && song.albumId === seed.albumId) return 2
	if (seed.genre && song.genre === seed.genre) return 1
	return 0
}

// What Autoplay can offer without a connection: songs that play from the device, nearest to what is playing first.
export async function suggestionsFromDevice(queue: SubsonicSong[], history: SubsonicSong[]): Promise<SubsonicSong[]> {
	const seed = queue[queue.length - 1]
	if (!seed) return []
	const downloaded = (await offlineDb.allSongs()).map((entry) => entry.song)
	const heard = [...history, ...queue].filter((song) => hasDeviceCopy(song.id))
	const candidates = withoutKnown(
		[...downloaded, ...heard].filter((song, index, all) => all.findIndex((other) => other.id === song.id) === index),
		queue,
	)
	const ranked = sample(candidates)
		.map((song) => ({ song, score: closeness(song, seed) }))
		.sort((a, b) => b.score - a.score)
	return ranked.slice(0, SUGGESTIONS).map(({ song }) => ({ ...song, suggested: 'autoplay' as const }))
}
