import { t } from '../i18n'

export function formatTime(seconds: number): string {
  const total = Number.isFinite(seconds) && seconds > 0 ? Math.floor(seconds) : 0
  const hours = Math.floor(total / 3600)
  const minutes = Math.floor((total % 3600) / 60)
  const secs = String(total % 60).padStart(2, '0')
  return hours > 0 ? `${hours}:${String(minutes).padStart(2, '0')}:${secs}` : `${minutes}:${secs}`
}

export function formatTotalDuration(seconds: number): string {
  const total = Math.round(seconds)
  const hours = Math.floor(total / 3600)
  const minutes = Math.floor((total % 3600) / 60)
  if (hours > 0) return t('common.hoursMinutes', { hours, minutes })
  if (minutes > 0) return t('common.minutesSeconds', { minutes, seconds: total % 60 })
  return t('common.seconds', { seconds: total })
}

export function formatListeningTime(seconds: number): string {
  const minutes = Math.floor(seconds / 60)
  if (minutes >= 60) return t('common.hoursMinutes', { hours: Math.floor(minutes / 60), minutes: minutes % 60 })
  return minutes > 0 ? t('common.minutes', { minutes }) : t('common.lessThanAMinute')
}
export function formatBytes(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`
  if (bytes < 1024 ** 3) return `${(bytes / 1024 ** 2).toFixed(1)} MB`
  if (bytes < 1024 ** 4) return `${(bytes / 1024 ** 3).toFixed(2)} GB`
  return `${(bytes / 1024 ** 4).toFixed(2)} TB`
}
