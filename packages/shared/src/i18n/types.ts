/**
 * i18n type definitions.
 *
 * Defines the shape of translation string collections and the i18n API.
 */

/**
 * A flat or nested map of translation strings, keyed by translation key.
 * Nested keys are accessed with dot notation (e.g., "common.save").
 */
export type TranslationStrings = {
  [key: string]: string | TranslationStrings;
};

/**
 * Interpolation values for dynamic string substitution.
 * Keys correspond to placeholder names in translation strings (e.g., {{name}}).
 */
export type InterpolationValues = Record<string, string | number>;

/**
 * A registered locale with its translation strings.
 */
export interface LocaleRegistration {
  /** ISO 639-1 language code. */
  code: string;

  /** Human-readable name of the locale. */
  name: string;

  /** The translation strings for this locale. */
  strings: TranslationStrings;
}
