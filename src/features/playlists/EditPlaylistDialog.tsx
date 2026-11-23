import { useState, type FormEvent } from 'react'
import { Dialog } from '../../components/Dialog'
import { useT } from '../../i18n'
import type { SubsonicPlaylist } from '../../lib/subsonic/types'
import { usePlaylistMutations } from './mutations'

export function EditPlaylistDialog({ playlist, onClose }: { playlist: SubsonicPlaylist; onClose: () => void }) {
  const t = useT()
  const { updateDetails } = usePlaylistMutations()
  const [name, setName] = useState(playlist.name)
  const [comment, setComment] = useState(playlist.comment ?? '')
  const [isPublic, setIsPublic] = useState(Boolean(playlist.public))
  const [saving, setSaving] = useState(false)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSaving(true)
    const saved = await updateDetails(playlist.id, { name: name.trim(), comment: comment.trim(), public: isPublic })
    setSaving(false)
    if (saved) onClose()
  }

  const fieldClass = 'w-full rounded bg-highlight px-3 py-2.5 text-base outline-none focus:ring-2 focus:ring-white md:text-sm'

  return (
    <Dialog title={t('playlists.editDetails')} onClose={onClose}>
      <form onSubmit={(event) => void handleSubmit(event)} className="flex flex-col gap-4">
        <label className="flex flex-col gap-1.5 text-xs font-bold text-subdued">
          {t('playlists.name')}
          <input value={name} onChange={(event) => setName(event.target.value)} required maxLength={100} placeholder={t('playlists.namePlaceholder')} className={fieldClass} />
        </label>
        <label className="flex flex-col gap-1.5 text-xs font-bold text-subdued">
          {t('playlists.description')}
          <textarea value={comment} onChange={(event) => setComment(event.target.value)} rows={4} maxLength={300} placeholder={t('playlists.descriptionPlaceholder')} className={`${fieldClass} resize-none`} />
        </label>
        <label className="flex items-center gap-3 text-sm">
          <input type="checkbox" checked={isPublic} onChange={(event) => setIsPublic(event.target.checked)} className="size-4 accent-accent" />
          {t('playlists.makePublic')}
        </label>
        <button type="submit" disabled={saving || !name.trim()} className="self-end rounded-full bg-white px-8 py-3 text-sm font-bold text-black transition hover:scale-105 disabled:opacity-50">
          {saving ? t('playlists.saving') : t('playlists.save')}
        </button>
      </form>
    </Dialog>
  )
}
