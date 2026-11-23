import { ChevronLeft, KeyRound } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { Logo } from '../../components/Logo'
import { useT } from '../../i18n'
import { AccountError, isPasskeyCancel, profileLoginOf, signInWithPasskey, type SignInResult } from '../../lib/account'
import { DeviceCodeSignIn } from './DeviceCodeSignIn'
import { useProfileStore } from './profileStore'

export const primaryButton = 'flex items-center justify-center gap-2 rounded-full bg-accent py-3.5 font-bold text-black transition hover:scale-[1.02] hover:bg-accent-hover disabled:pointer-events-none disabled:opacity-60'

export function LoginPage() {
  const t = useT()
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
  const saveAndActivate = useProfileStore((state) => state.saveAndActivate)
  const hasProfiles = useProfileStore((state) => state.profiles.length > 0)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(searchParams.has('expired') ? t('profiles.sessionExpired') : null)

  function finishSignIn(result: SignInResult) {
    saveAndActivate(profileLoginOf(result))
    navigate('/', { replace: true })
  }

  async function signIn() {
    setBusy(true)
    setError(null)
    try {
      finishSignIn(await signInWithPasskey())
    } catch (err) {
      if (!isPasskeyCancel(err)) setError(err instanceof AccountError ? err.message : t('profiles.somethingWentWrong'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex min-h-dvh flex-col bg-gradient-to-b from-elevated to-app px-6 pt-[calc(1.5rem+env(safe-area-inset-top))] pb-[calc(1.5rem+env(safe-area-inset-bottom))]">
      {hasProfiles && (
        <Link to="/profiles" className="flex w-fit items-center gap-1 text-sm text-subdued hover:text-white">
          <ChevronLeft className="size-5" /> {t('profiles.profiles')}
        </Link>
      )}

      <main className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center gap-6 py-10">
        <div className="flex flex-col items-center gap-6 text-center">
          <Logo className="text-2xl" />
          <h1 className="text-3xl font-bold md:text-4xl">{t('profiles.logInToOdeon')}</h1>
        </div>

        {error && (
          <p role="alert" className="rounded-md bg-danger/15 px-4 py-3 text-sm text-danger">
            {error}
          </p>
        )}

        <button type="button" disabled={busy} onClick={() => void signIn()} className={primaryButton}>
          <KeyRound className="size-5" /> {busy ? t('profiles.waitingForPasskey') : t('profiles.signInWithPasskey')}
        </button>

        <DeviceCodeSignIn onSignedIn={finishSignIn} />

        <p className="text-center text-sm text-subdued">{t('profiles.loginHelp')}</p>
      </main>
    </div>
  )
}
