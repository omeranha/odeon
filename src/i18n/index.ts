import { useCallback } from 'react'
import { useProfileStore } from '../features/profiles/profileStore'
import { isLanguage, type Language } from './define'
import account from './messages/account'
import common from './messages/common'
import library from './messages/library'
import pages from './messages/pages'
import player from './messages/player'

const english = { ...common.en, ...player.en, ...library.en, ...account.en, ...pages.en }
const portuguese: Record<keyof typeof english, string> = { ...common['pt-BR'], ...player['pt-BR'], ...library['pt-BR'], ...account['pt-BR'], ...pages['pt-BR'] }
const catalogs: Record<Language, Record<string, string>> = { en: english, 'pt-BR': portuguese }

type Key = keyof typeof english
type PluralVariant = '_zero' | '_one' | '_two' | '_few' | '_many' | '_other'
type PluralBase = Key extends infer Candidate ? (Candidate extends `${infer Base}_other` ? Base : never) : never
export type MessageKey = Exclude<Key, `${string}${PluralVariant}`> | PluralBase
export type MessageParams = Record<string, string | number>

const LAST_LANGUAGE_KEY = 'odeon-language'

function browserLanguage(): Language {
	for (const tag of navigator.languages ?? [navigator.language]) {
		const primary = tag.toLowerCase().split('-')[0]
		if (primary === 'pt') return 'pt-BR'
		if (primary === 'en') return 'en'
	}
	return 'en'
}

// Screens shown before anyone signs in use the language of the last signed-in profile.
function signedOutLanguage(): Language {
	try {
		const stored = localStorage.getItem(LAST_LANGUAGE_KEY)
		if (isLanguage(stored)) return stored
	} catch {
		// Storage is blocked; the browser's language is used.
	}
	return browserLanguage()
}

function selectLanguage(state: ReturnType<typeof useProfileStore.getState>): Language {
	const profile = state.profiles.find((candidate) => candidate.id === state.activeProfileId)
	if (!profile) return signedOutLanguage()
	return profile.settings.language ?? browserLanguage()
}

export function currentLanguage(): Language {
	return selectLanguage(useProfileStore.getState())
}

export function useLanguage(): Language {
	return useProfileStore(selectLanguage)
}

export function translate(language: Language, key: MessageKey, params?: MessageParams): string {
	const catalog = catalogs[language]
	let message: string | undefined
	if (typeof params?.count === 'number') {
		// CLDR treats 0 as singular in Portuguese, but people say it in the plural (zero songs).
		const form = params.count === 0 ? 'other' : new Intl.PluralRules(language).select(params.count)
		message = catalog[`${key}_${form}`] ?? catalog[`${key}_other`]
	}
	message ??= catalog[key] ?? english[key as Key]
	if (!params) return message
	return message.replace(/\{(\w+)\}/g, (placeholder, name: string) => (name in params ? String(params[name]) : placeholder))
}

export function t(key: MessageKey, params?: MessageParams): string {
	return translate(currentLanguage(), key, params)
}

export function useT(): (key: MessageKey, params?: MessageParams) => string {
	const language = useLanguage()
	return useCallback((key: MessageKey, params?: MessageParams) => translate(language, key, params), [language])
}

export function useLocale(): string {
	return useLanguage()
}

export function currentLocale(): string {
	return currentLanguage()
}

function applyLanguage() {
	const language = currentLanguage()
	document.documentElement.lang = language
	if (useProfileStore.getState().activeProfileId === null) return
	try {
		localStorage.setItem(LAST_LANGUAGE_KEY, language)
	} catch {
		// Storage is full or blocked; signed-out screens fall back to the browser's language.
	}
}

applyLanguage()
useProfileStore.subscribe(applyLanguage)
