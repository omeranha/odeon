import { create } from 'zustand'

interface ConnectionState {
	browserOnline: boolean
	serverReachable: boolean
}

const PROBE_FIRST_MS = 2000
const PROBE_EVERY_MS = 8000

const useConnectionStore = create<ConnectionState>()(() => ({ browserOnline: navigator.onLine, serverReachable: true }))

// The browser reports "online" while the server is down or the Wi-Fi has no internet, so a failed request counts as offline too.
export function isOnline(): boolean {
	const { browserOnline, serverReachable } = useConnectionStore.getState()
	return browserOnline && serverReachable
}

export function useOnline(): boolean {
	return useConnectionStore((state) => state.browserOnline && state.serverReachable)
}

export function reportServerReachable(reachable: boolean) {
	if (useConnectionStore.getState().serverReachable !== reachable) useConnectionStore.setState({ serverReachable: reachable })
}

export function onReconnect(callback: () => void): () => void {
	return useConnectionStore.subscribe((state, previous) => {
		if (state.browserOnline && state.serverReachable && !(previous.browserOnline && previous.serverReachable)) callback()
	})
}

export function onDisconnect(callback: () => void): () => void {
	return useConnectionStore.subscribe((state, previous) => {
		if (previous.browserOnline && previous.serverReachable && !(state.browserOnline && state.serverReachable)) callback()
	})
}

async function serverResponds(): Promise<boolean> {
	try {
		const response = await fetch('/rest/ping.view?f=json', { cache: 'no-store', signal: AbortSignal.timeout(5000) })
		return response.status < 500
	} catch {
		return false
	}
}

let probeTimer: ReturnType<typeof setTimeout> | undefined

function scheduleProbe(delay: number) {
	clearTimeout(probeTimer)
	probeTimer = setTimeout(() => void probe(), delay)
}

async function probe() {
	const { browserOnline, serverReachable } = useConnectionStore.getState()
	if (!browserOnline || serverReachable) return
	if (await serverResponds()) reportServerReachable(true)
	else scheduleProbe(PROBE_EVERY_MS)
}

window.addEventListener('online', () => {
	useConnectionStore.setState({ browserOnline: true })
	if (!useConnectionStore.getState().serverReachable) scheduleProbe(0)
})
window.addEventListener('offline', () => useConnectionStore.setState({ browserOnline: false }))

useConnectionStore.subscribe((state, previous) => {
	if (state.browserOnline && !state.serverReachable && previous.serverReachable) scheduleProbe(PROBE_FIRST_MS)
})
