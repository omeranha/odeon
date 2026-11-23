export type Language = 'en' | 'pt-BR'

export const LANGUAGES: { value: Language; label: string }[] = [
	{ value: 'en', label: 'English' },
	{ value: 'pt-BR', label: 'Português (Brasil)' },
]

export function isLanguage(value: unknown): value is Language {
	return LANGUAGES.some((language) => language.value === value)
}

// The Portuguese catalog must have exactly the keys of the English one, so a missing translation fails the type check.
export function defineMessages<const English extends Record<string, string>>(messages: { en: English; 'pt-BR': Record<keyof English, string> }) {
	return messages
}
