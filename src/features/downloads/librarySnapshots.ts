import { openDB, type DBSchema, type IDBPDatabase } from 'idb'

interface Snapshot {
	id: string
	scope: string
	data: unknown
	savedAt: number
}

interface SnapshotSchema extends DBSchema {
	snapshots: { key: string; value: Snapshot; indexes: { 'by-scope': string } }
}

let database: Promise<IDBPDatabase<SnapshotSchema>> | null = null

function db(): Promise<IDBPDatabase<SnapshotSchema>> {
	database ??= openDB<SnapshotSchema>('odeon-library', 1, {
		upgrade(upgradeDb) {
			upgradeDb.createObjectStore('snapshots', { keyPath: 'id' }).createIndex('by-scope', 'scope')
		},
	})
	return database
}

const idOf = (scope: string, key: string) => `${scope}|${key}`

// What the server last returned for the library (playlists, liked songs, albums), so it can still be listed without a connection.
export async function rememberSnapshot(scope: string, key: string, data: unknown): Promise<void> {
	try {
		await (await db()).put('snapshots', { id: idOf(scope, key), scope, data, savedAt: Date.now() })
	} catch {
		// Storage is full or blocked; the library just isn't listed offline.
	}
}

export async function recallSnapshot<T>(scope: string, key: string): Promise<T | undefined> {
	try {
		return ((await (await db()).get('snapshots', idOf(scope, key)))?.data as T | undefined) ?? undefined
	} catch {
		return undefined
	}
}

export async function forgetSnapshots(scope: string): Promise<void> {
	try {
		const handle = await db()
		const keys = await handle.getAllKeysFromIndex('snapshots', 'by-scope', scope)
		await Promise.all(keys.map((key) => handle.delete('snapshots', key)))
	} catch {
		// Nothing to clean up if storage is unavailable.
	}
}
