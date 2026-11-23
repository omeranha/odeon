import type { Language } from '../../i18n/define'

export interface ProfileSettings {
  // Missing until the user picks one, which follows the browser's language.
  language?: Language
  // Missing on profiles saved before the setting existed, which counts as on.
  autoplay?: boolean
  // Missing counts as on.
  showQuality?: boolean
}

export const defaultProfileSettings: ProfileSettings = {
  autoplay: true,
}
