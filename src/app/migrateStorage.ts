import { openDB } from 'idb'
import { AUDIO_CACHE, PINNED_COVER_CACHE } from '../lib/offlineCaches'
import type { OfflineCollection, OfflineSong } from '../features/downloads/offlineDb'
import { offlineDb } from '../features/downloads/offlineDb'

// The app was called Spotydrome before it was Odeon. Whatever the browser stored under the old names moves to the new ones, so
// nobody is signed out and no downloads are lost. Safe to delete once everyone has opened the app since the rename.
const OLD_NAME = 'spotydrome'

const RENAMED_KEYS: Record<string, string> = {
	[`${OLD_NAME}-profiles`]: 'odeon-profiles',
	[`${OLD_NAME}-player`]: 'odeon-player',
	[`${OLD_NAME}-position`]: 'odeon-position',
	[`${OLD_NAME}-equalizer`]: 'odeon-equalizer',
	[`${OLD_NAME}-recent-plays`]: 'odeon-recent-plays',
	[`${OLD_NAME}-recent-playlists`]: 'odeon-recent-playlists',
	[`${OLD_NAME}-device-id`]: 'odeon-device-id',
}

// Runs while the module loads, before the stores read their saved state.
for (const [oldKey, newKey] of Object.entries(RENAMED_KEYS)) {
	try {
		const value = localStorage.getItem(oldKey)
		if (value === null) continue
		if (localStorage.getItem(newKey) === null) localStorage.setItem(newKey, value)
		localStorage.removeItem(oldKey)
	} catch {
		// Storage is blocked; there is nothing saved to carry over.
	}
}

// One song at a time, so the extra space needed never grows past a single file.
async function moveCache(oldName: string, newName: string) {
	if (!(await caches.has(oldName))) return
	const from = await caches.open(oldName)
	const to = await caches.open(newName)
	for (const request of await from.keys()) {
		const response = await from.match(request)
		if (response && !(await to.match(request))) await to.put(request, response)
		await from.delete(request)
	}
	await caches.delete(oldName)
}

async function moveDatabase() {
	const existing = (await indexedDB.databases?.()) ?? []
	if (!existing.some((database) => database.name === `${OLD_NAME}-offline`)) return
	const old = await openDB(`${OLD_NAME}-offline`)
	const songs = (await old.getAll('songs')) as OfflineSong[]
	const collections = (await old.getAll('collections')) as OfflineCollection[]
	old.close()
	for (const song of songs) await offlineDb.putSong(song)
	for (const collection of collections) await offlineDb.putCollection(collection)
	await new Promise<void>((resolve) => {
		const request = indexedDB.deleteDatabase(`${OLD_NAME}-offline`)
		request.onsuccess = request.onerror = request.onblocked = () => resolve()
	})
}

// Files first and the index after them, so a song never shows as downloaded before its audio has moved.
export async function migrateOfflineStorage(): Promise<void> {
	try {
		await moveCache(`${OLD_NAME}-audio`, AUDIO_CACHE)
		await moveCache(`${OLD_NAME}-offline-covers`, PINNED_COVER_CACHE)
		await caches.delete(`${OLD_NAME}-covers`)
		await moveDatabase()
	} catch {
		// Carries on next time the app opens; the old data is only removed once it has been copied.
	}
}
