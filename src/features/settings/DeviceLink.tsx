import { MonitorSmartphone } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { showToast } from '../../components/toastStore'
import { useLocale, useT } from '../../i18n'
import { deviceLinkApi, messageFor, type PendingDevice } from '../../lib/account'
import { credentialsOf, useCurrentProfile } from '../profiles/profileStore'
import { pillButton } from './SecuritySettings'

const inputClass = 'w-40 rounded bg-highlight px-3 py-2 font-mono text-base tracking-widest uppercase outline-none focus:ring-2 focus:ring-white md:text-sm'

export function DeviceLink() {
  const t = useT()
  const locale = useLocale()
  const credentials = credentialsOf(useCurrentProfile())
  const [code, setCode] = useState('')
  const [device, setDevice] = useState<PendingDevice | null>(null)
  const [busy, setBusy] = useState(false)

  async function step(action: () => Promise<void>, fallback: string) {
    setBusy(true)
    try {
      await action()
    } catch (error) {
      showToast(messageFor(error, fallback))
    } finally {
      setBusy(false)
    }
  }

  const check = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    void step(async () => setDevice(await deviceLinkApi.check(credentials, code.trim())), t('accountSettings.checkCodeFailed'))
  }

  const approve = () =>
    void step(async () => {
      const result = await deviceLinkApi.approve(credentials, code.trim())
      showToast(t('accountSettings.deviceSignedIn', { device: result.deviceName, username: result.username }))
      setDevice(null)
      setCode('')
    }, t('accountSettings.approveFailed'))

  return (
    <div>
      <p className="flex items-center gap-2 text-sm font-bold">
        <MonitorSmartphone className="size-4" /> {t('accountSettings.linkDevice')}
      </p>
      <p className="mb-3 text-sm text-subdued">{t('accountSettings.linkDeviceDescription')}</p>
      {device ? (
        <div className="flex flex-wrap items-center gap-3 rounded bg-white/5 px-3 py-2 text-sm">
          <div className="min-w-0 flex-1">
            <p>
              {t('accountSettings.approvePrefix')}<span className="font-bold">{device.deviceName}</span>{t('accountSettings.approveSuffix')}
            </p>
            <p className="mt-1 text-xs text-subdued">{t('accountSettings.deviceNameNotice', { time: new Date(device.requestedAt).toLocaleTimeString(locale) })}</p>
            {!device.sameNetwork && <p className="mt-2 rounded bg-danger/15 px-2 py-1.5 text-danger">{t('accountSettings.differentNetwork')}</p>}
          </div>
          <button type="button" disabled={busy} onClick={approve} className={pillButton}>
            {t('accountSettings.signItIn')}
          </button>
          <button type="button" disabled={busy} onClick={() => setDevice(null)} className="text-sm text-subdued hover:text-white">
            {t('accountSettings.cancel')}
          </button>
        </div>
      ) : (
        <form onSubmit={check} className="flex gap-2">
          <input value={code} onChange={(event) => setCode(event.target.value.slice(0, 9))} placeholder="ABCD-2345" autoCapitalize="characters" autoComplete="off" spellCheck={false} required className={inputClass} />
          <button type="submit" disabled={busy || code.replace(/[^a-z0-9]/gi, '').length !== 8} className={pillButton}>
            {t('accountSettings.continue')}
          </button>
        </form>
      )}
    </div>
  )
}
