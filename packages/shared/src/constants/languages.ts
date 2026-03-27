/**
 * Supported language constants for tentti sessions.
 *
 * English is the default. Adding a new language is a data change —
 * add an entry to SUPPORTED_LANGUAGES and provide translations.
 */

/** Definition of a supported language. */
export interface LanguageDefinition {
  /** ISO 639-1 language code (e.g. "en", "fi"). */
  code: string;

  /** Human-readable name in the language itself (e.g. "English", "Suomi"). */
  nativeName: string;

  /** Human-readable name in English. */
  englishName: string;
}

/** All supported languages, keyed by language code. */
export const SUPPORTED_LANGUAGES = {
  en: { code: 'en', nativeName: 'English', englishName: 'English' },
  fi: { code: 'fi', nativeName: 'Suomi', englishName: 'Finnish' },
} as const satisfies Record<string, LanguageDefinition>;

/** Union type of supported language codes. */
export type SupportedLanguage = keyof typeof SUPPORTED_LANGUAGES;

/** The default language for new sessions. */
export const DEFAULT_LANGUAGE: SupportedLanguage = 'en';
