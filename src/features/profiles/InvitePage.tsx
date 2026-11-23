import { useQuery } from '@tanstack/react-query'
import { KeyRound } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { Logo } from '../../components/Logo'
import { useLocale, useT } from '../../i18n'
import { AccountError, deviceName, inviteApi, isPasskeyCancel, profileLoginOf } from '../../lib/account'
import { primaryButton } from './LoginPage'
import { useProfileStore } from './profileStore'

export function InvitePage() {
  const t = useT()
  const locale = useLocale()
  const token = useParams().token ?? ''
  const navigate = useNavigate()
  const saveAndActivate = useProfileStore((state) => state.saveAndActivate)
  const invite = useQuery({ queryKey: ['invite', token], queryFn: () => inviteApi.get(token), retry: false, staleTime: Infinity })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function accept() {
    setBusy(true)
    setError(null)
    try {
      saveAndActivate(profileLoginOf(await inviteApi.accept(token, deviceName())))
      navigate('/', { replace: true })
    } catch (err) {
      if (!isPasskeyCancel(err)) setError(err instanceof AccountError ? err.message : t('profiles.passkeyCreateFailed'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex min-h-dvh flex-col bg-gradient-to-b from-elevated to-app px-6 pt-[calc(1.5rem+env(safe-area-inset-top))] pb-[calc(1.5rem+env(safe-area-inset-bottom))]">
      <main className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center gap-6 py-10 text-center">
        <Logo className="mx-auto text-2xl" />

        {invite.isPending && <p className="text-subdued">{t('profiles.checkingInvite')}</p>}

        {invite.isError && (
          <>
            <h1 className="text-3xl font-bold">{t('profiles.inviteNotValid')}</h1>
            <p className="text-subdued">{invite.error instanceof AccountError ? invite.error.message : t('profiles.serverUnreachable')}</p>
            <Link to="/login" className="text-sm font-bold hover:underline">
              {t('profiles.goToSignIn')}
            </Link>
          </>
        )}

        {invite.data && (
          <>
            <h1 className="text-3xl font-bold">{t('profiles.welcome', { username: invite.data.username })}</h1>
            <p className="text-subdued">
              {invite.data.existingAccount ? t('profiles.createPasskeyPrefix') : t('profiles.invitedPrefix')}
              <span className="font-bold text-white">{invite.data.username}</span>
              {t('profiles.inviteSuffix')}
            </p>
            {error && (
              <p role="alert" className="rounded-md bg-danger/15 px-4 py-3 text-left text-sm text-danger">
                {error}
              </p>
            )}
            <button type="button" disabled={busy} onClick={() => void accept()} className={primaryButton}>
              <KeyRound className="size-5" /> {busy ? t('profiles.waitingForPasskey') : t('profiles.createPasskey')}
            </button>
            <p className="text-xs text-subdued">{t('profiles.inviteExpiry', { date: new Date(invite.data.expiresAt).toLocaleString(locale) })}</p>
          </>
        )}
      </main>
    </div>
  )
}
