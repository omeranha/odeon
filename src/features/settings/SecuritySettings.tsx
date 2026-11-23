import { useQuery, useQueryClient } from '@tanstack/react-query'
import { KeyRound, ShieldAlert, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { ConfirmDialog } from '../../components/Dialog'
import { showToast } from '../../components/toastStore'
import { useLocale, useT } from '../../i18n'
import { accountApi, adminApi, deviceName, isPasskeyCancel, messageFor, type AccountPasskey } from '../../lib/account'
import { credentialsOf, useCurrentProfile } from '../profiles/profileStore'
import { DeviceLink } from './DeviceLink'

const accountKey = ['account'] as const
export const pillButton = 'rounded-full border border-white/50 px-4 py-1.5 text-sm font-bold transition hover:scale-105 hover:border-white disabled:pointer-events-none disabled:opacity-50'

export function SecuritySettings() {
  const t = useT()
  const profile = useCurrentProfile()
  const credentials = credentialsOf(profile)
  const queryClient = useQueryClient()
  const { data, isPending, isError } = useQuery({ queryKey: [...accountKey, profile.id], queryFn: () => accountApi.get(credentials) })
  const refresh = () => void queryClient.invalidateQueries({ queryKey: accountKey })
  const [busy, setBusy] = useState(false)

  async function addPasskey() {
    setBusy(true)
    try {
      await accountApi.addPasskey(credentials, deviceName())
      showToast(t('accountSettings.passkeyAdded'))
      refresh()
    } catch (error) {
      if (!isPasskeyCancel(error)) showToast(messageFor(error, t('accountSettings.passkeyAddFailed')))
    } finally {
      setBusy(false)
    }
  }

  if (isPending) return <p className="text-sm text-subdued">{t('accountSettings.loading')}</p>
  if (isError || !data) return <p className="text-sm text-subdued">{t('accountSettings.signInOptionsUnavailable')}</p>

  return (
    <div className="flex flex-col gap-6">
      <div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="flex items-center gap-2 text-sm font-bold">
              <KeyRound className="size-4" /> {t('accountSettings.passkeys')}
            </p>
            <p className="text-sm text-subdued">{t('accountSettings.passkeysDescription')}</p>
          </div>
          <button type="button" disabled={busy} onClick={() => void addPasskey()} className={pillButton}>
            {t('accountSettings.addPasskey')}
          </button>
        </div>
        {data.passkeys.length > 0 && (
          <ul className="mt-3 flex flex-col gap-1">
            {data.passkeys.map((passkey) => (
              <PasskeyRow key={passkey.id} passkey={passkey} onRemoved={refresh} />
            ))}
          </ul>
        )}
      </div>
      <DeviceLink />
      {profile.isAdmin && <AdminSecurity />}
    </div>
  )
}

function PasskeyRow({ passkey, onRemoved }: { passkey: AccountPasskey; onRemoved: () => void }) {
  const t = useT()
  const locale = useLocale()
  const credentials = credentialsOf(useCurrentProfile())
  const [confirming, setConfirming] = useState(false)

  async function remove() {
    setConfirming(false)
    try {
      await accountApi.removePasskey(credentials, passkey.id)
      showToast(t('accountSettings.passkeyRemoved'))
      onRemoved()
    } catch (error) {
      showToast(messageFor(error, t('accountSettings.passkeyRemoveFailed')))
    }
  }

  return (
    <li className="flex items-center gap-3 rounded bg-white/5 px-3 py-2 text-sm">
      <span className="min-w-0 flex-1 truncate">{passkey.name}</span>
      <span className="hidden text-xs text-subdued sm:inline">{passkey.lastUsedAt ? t('accountSettings.lastUsed', { date: new Date(passkey.lastUsedAt).toLocaleDateString(locale) }) : t('accountSettings.addedOn', { date: new Date(passkey.createdAt).toLocaleDateString(locale) })}</span>
      <button type="button" aria-label={t('accountSettings.removePasskeyLabel', { name: passkey.name })} onClick={() => setConfirming(true)} className="text-subdued hover:text-white">
        <Trash2 className="size-4" />
      </button>
      {confirming && <ConfirmDialog title={t('accountSettings.removePasskeyTitle')} message={t('accountSettings.removePasskeyMessage', { name: passkey.name })} confirmLabel={t('accountSettings.remove')} onConfirm={() => void remove()} onClose={() => setConfirming(false)} />}
    </li>
  )
}

function AdminSecurity() {
  const t = useT()
  const locale = useLocale()
  const credentials = credentialsOf(useCurrentProfile())
  const queryClient = useQueryClient()
  const { data } = useQuery({ queryKey: [...accountKey, 'security'], queryFn: () => adminApi.security(credentials), refetchInterval: 30_000 })
  if (!data) return null
  const bans = Object.entries(data.bans)

  async function unban(ip: string) {
    await adminApi.unban(credentials, ip).catch(() => showToast(t('accountSettings.unblockFailed')))
    void queryClient.invalidateQueries({ queryKey: [...accountKey, 'security'] })
  }

  return (
    <div className="border-t border-white/10 pt-6">
      <p className="mb-1 flex items-center gap-2 text-sm font-bold">
        <ShieldAlert className="size-4" /> {t('accountSettings.blockedAddresses')}
      </p>
      <p className="mb-3 text-sm text-subdued">{t('accountSettings.blockedDescription')}</p>
      {bans.length === 0 ? (
        <p className="text-sm text-subdued">{t('accountSettings.nothingBlocked')}</p>
      ) : (
        <ul className="flex flex-col gap-1">
          {bans.map(([ip, ban]) => (
            <li key={ip} className="flex items-center gap-3 rounded bg-white/5 px-3 py-2 text-sm">
              <span className="font-mono">{ip}</span>
              <span className="min-w-0 flex-1 truncate text-xs text-subdued">{t('accountSettings.blockReason', { reason: ban.reason, date: new Date(ban.until).toLocaleString(locale) })}</span>
              <button type="button" onClick={() => void unban(ip)} className="text-xs font-bold hover:underline">
                {t('accountSettings.unblock')}
              </button>
            </li>
          ))}
        </ul>
      )}
      {data.events.length > 0 && (
        <details className="mt-4 text-sm">
          <summary className="cursor-pointer text-subdued hover:text-white">{t('accountSettings.recentEvents', { count: data.events.length })}</summary>
          <ul className="mt-2 flex max-h-64 flex-col gap-1 overflow-y-auto font-mono text-xs text-subdued">
            {data.events.map((event, index) => (
              <li key={`${event.at}-${index}`}>
                {new Date(event.at).toLocaleString(locale)} {event.kind} {event.ip} {event.detail}
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  )
}
