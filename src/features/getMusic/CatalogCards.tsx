import { useT } from '../../i18n'
import type { CatalogArtist, CatalogPlaylist } from '../../lib/downtify'
import { CardShell, CoverArt } from '../library/cards'

export function CatalogPlaylistCard({ playlist, fluid }: { playlist: CatalogPlaylist; fluid?: boolean }) {
  return (
    <CardShell
      to={`/search?q=${encodeURIComponent(playlist.url)}`}
      fluid={fluid}
      artwork={<CoverArt src={playlist.coverUrl} size={300} kind="playlist" className="aspect-square w-full rounded-md shadow-lg shadow-black/50" />}
      title={playlist.title}
      subtitle={playlist.subtitle}
    />
  )
}

export function CatalogArtistCard({ artist, fluid }: { artist: CatalogArtist; fluid?: boolean }) {
  const t = useT()
  return (
    <CardShell
      to={`/search?q=${encodeURIComponent(artist.url)}`}
      fluid={fluid}
      artwork={<CoverArt src={artist.coverUrl} size={300} kind="artist" className="aspect-square w-full rounded-full shadow-lg shadow-black/50" />}
      title={artist.name}
      subtitle={[t('library.typeArtist'), artist.subtitle].filter(Boolean).join(' • ')}
    />
  )
}