import clsx from 'clsx'
import type { ReactNode } from 'react'
import { LANGUAGES, type Language } from '../i18n/define'
import { useLanguage, useLocale, useT } from '../i18n'
import { StorageSettings } from '../features/downloads/StorageSettings'
import { useGetMusicEnabled } from '../features/getMusic/hooks'
import { ExplicitRefresh } from '../features/settings/ExplicitRefresh'
import { EqualizerSettings } from '../features/settings/EqualizerSettings'
import { LibraryCleanup } from '../features/settings/LibraryCleanup'
import { PlaybackCacheSettings } from '../features/settings/PlaybackCacheSettings'
import { QualityUpgrade } from '../features/settings/QualityUpgrade'
import { StorageStats } from '../features/settings/StorageStats'
import { SecuritySettings } from '../features/settings/SecuritySettings'
import { UserManagement } from '../features/settings/UserManagement'
import { UsernameSettings } from '../features/settings/UsernameSettings'
import { ProfileAvatar } from '../features/profiles/ProfileAvatar'
import { useCurrentProfile, useProfileStore } from '../features/profiles/profileStore'

export function SettingsPage() {
  const profile = useCurrentProfile()
  const updateSettings = useProfileStore((state) => state.updateSettings)
  const deactivate = useProfileStore((state) => state.deactivate)
  const remove = useProfileStore((state) => state.remove)
  const getMusicEnabled = useGetMusicEnabled()
  const t = useT()
  const language = useLanguage()
  const locale = useLocale()

  return (
    <div className="mx-auto max-w-3xl px-4 py-6 md:px-8 md:py-8">
      <h1 className="mb-8 text-3xl font-bold">{t('settings.title')}</h1>

      <Section title={t('settings.account')}>
        <div className="flex items-center gap-4 py-2">
          <ProfileAvatar profile={profile} size="md" />
          <UsernameSettings />

        </div>
        <SettingRow label={t('settings.language')} description={t('settings.languageDescription')}>
          <select aria-label={t('settings.language')} value={language} onChange={(event) => updateSettings(profile.id, { language: event.target.value as Language })} className="rounded bg-highlight px-3 py-2 text-base outline-none focus:ring-2 focus:ring-white md:text-sm">
            {LANGUAGES.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </SettingRow>
        <div className="flex flex-wrap gap-3 pt-2">
          <button type="button" onClick={deactivate} className="rounded-full border border-white/50 px-5 py-2 text-sm font-bold transition hover:scale-105 hover:border-white">
            {t('settings.switchProfile')}
          </button>
          <button type="button" onClick={() => remove(profile.id)} className="rounded-full border border-white/50 px-5 py-2 text-sm font-bold transition hover:scale-105 hover:border-white">
            {t('settings.logOut')}
          </button>
        </div>
      </Section>

      <Section title={t('settings.security')}>
        <SecuritySettings />
      </Section>

      {profile.isAdmin && (
        <Section title={t('settings.users')}>
          <UserManagement />
        </Section>
      )}

      {profile.isAdmin && getMusicEnabled && (
        <Section title={t('settings.explicitVersions')}>
          <ExplicitRefresh />
        </Section>
      )}

      {profile.isAdmin && getMusicEnabled && (
        <Section title={t('settings.betterQuality')}>
          <QualityUpgrade />
        </Section>
      )}

      {profile.isAdmin && getMusicEnabled && (
        <Section title={t('settings.storageDuplicates')}>
          <StorageStats />
        </Section>
      )}

      {profile.isAdmin && getMusicEnabled && (
        <Section title={t('settings.downloadedSongs')}>
          <LibraryCleanup />
        </Section>
      )}

      <Section title={t('settings.playback')}>
        <SettingRow label={t('settings.autoplay')} description={t('settings.autoplayDescription')}>
          <Switch label={t('settings.autoplay')} checked={profile.settings.autoplay !== false} onChange={(autoplay) => updateSettings(profile.id, { autoplay })} />
        </SettingRow>
        <SettingRow label={t('settings.showQuality')} description={t('settings.showQualityDescription')}>
          <Switch label={t('settings.showQuality')} checked={profile.settings.showQuality !== false} onChange={(showQuality) => updateSettings(profile.id, { showQuality })} />
        </SettingRow>
        <EqualizerSettings />
      </Section>

      <Section title={t('settings.storage')}>
        <StorageSettings />
        <PlaybackCacheSettings />
      </Section>

      <Section title={t('settings.about')}>
        <p className="text-sm text-subdued">{t('settings.build', { date: new Date(__APP_BUILD__).toLocaleString(locale) })}</p>
      </Section>
    </div>
  )
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mb-10">
      <h2 className="mb-3 text-lg font-bold">{title}</h2>
      {children}
    </section>
  )
}

function SettingRow({ label, description, children }: { label: string; description: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-3 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-8">
      <div>
        <p className="text-sm">{label}</p>
        <p className="text-sm text-subdued">{description}</p>
      </div>
      {children}
    </div>
  )
}

function Switch({ label, checked, onChange }: { label: string; checked: boolean; onChange: (checked: boolean) => void }) {
  return (
    <button type="button" role="switch" aria-label={label} aria-checked={checked} onClick={() => onChange(!checked)} className={clsx('relative h-6 w-11 shrink-0 rounded-full transition-colors', checked ? 'bg-accent' : 'bg-white/30')}>
      <span className={clsx('absolute top-1 left-1 size-4 rounded-full bg-white shadow transition-transform', checked && 'translate-x-5')} />
    </button>
  )
}
