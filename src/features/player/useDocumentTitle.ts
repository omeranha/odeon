import { useEffect } from 'react'
import type { Transport } from './transport'
import { usePlayerStore } from './playerStore'

const APP_NAME = 'Odeon'

export function useDocumentTitle(transport: Pick<Transport, 'song' | 'remoteName'>) {
  const song = transport.song?.title
  const localPlaylist = usePlayerStore((state) => (state.source?.type === 'playlist' ? state.source.name : undefined))
  const playlist = transport.remoteName ? undefined : localPlaylist

  useEffect(() => {
    document.title = song ? [song, playlist].filter(Boolean).join(' • ') : APP_NAME
    return () => {
      document.title = APP_NAME
    }
  }, [song, playlist])
}