#!/usr/bin/env node
// Uploads a Netscape cookies.txt exported from a signed-in YouTube session to Downtify and checks that YouTube accepts it.
//
//   DOWNTIFY_URL=http://<server>:8000 DOWNTIFY_ADMIN_USERNAME=admin DOWNTIFY_ADMIN_PASSWORD=... node scripts/upload-youtube-cookies.mjs <path to cookies.txt>
//
// Options: --delete removes the uploaded file instead.

import { readFile } from 'node:fs/promises'

const remove = process.argv.includes('--delete')
const filePath = process.argv.slice(2).find((argument) => !argument.startsWith('--'))

const downtifyUrl = (process.env.DOWNTIFY_URL ?? '').replace(/\/+$/, '')
const adminUsername = process.env.DOWNTIFY_ADMIN_USERNAME ?? ''
const adminPassword = process.env.DOWNTIFY_ADMIN_PASSWORD ?? ''

if (!downtifyUrl || !adminUsername || !adminPassword || (!remove && !filePath)) {
	console.error('Set DOWNTIFY_URL, DOWNTIFY_ADMIN_USERNAME and DOWNTIFY_ADMIN_PASSWORD, and pass the cookies.txt path (not needed with --delete).')
	process.exit(1)
}

let sessionCookie = ''

async function signIn() {
	const response = await fetch(`${downtifyUrl}/api/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: adminUsername, password: adminPassword }), signal: AbortSignal.timeout(15_000) })
	if (!response.ok) throw new Error(`Downtify refused the admin sign-in (HTTP ${response.status})`)
	sessionCookie = response.headers.getSetCookie().map((value) => value.split(';')[0]).find((value) => value.startsWith('downtify_session=')) ?? ''
	if (!sessionCookie) throw new Error('Downtify did not return a session')
}

async function downtify(path, init = {}) {
	const response = await fetch(`${downtifyUrl}${path}`, { ...init, headers: { Cookie: sessionCookie, ...init.headers }, signal: AbortSignal.timeout(60_000) })
	if (!response.ok) throw new Error(`${path} returned HTTP ${response.status}: ${(await response.text()).slice(0, 300)}`)
	return response.json()
}

function describe(status) {
	const health = status.health ?? {}
	return `${health.state ?? 'unknown'}${health.message ? ` (${health.message})` : ''}`
}

async function main() {
	await signIn()

	if (remove) {
		const result = await downtify('/api/cookies', { method: 'DELETE' })
		console.log(result.deleted ? 'The cookies were removed.' : 'There were no cookies to remove.')
		return
	}

	const upload = await downtify('/api/cookies', { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: await readFile(filePath) })
	console.log(`Uploaded ${upload.size} bytes to ${upload.path}.`)
	for (const warning of upload.warnings ?? []) console.warn(`Warning: ${warning}`)

	const checked = await downtify('/api/cookies/check', { method: 'POST' })
	console.log(`YouTube session: ${describe(checked)}`)
	if (checked.health?.state !== 'valid') process.exitCode = 1
}

main().catch((error) => {
	console.error(`Failed: ${error instanceof Error ? error.message : error}`)
	process.exit(1)
})
