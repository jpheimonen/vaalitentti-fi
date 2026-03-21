/**
 * i18n translation system.
 *
 * Provides a translation key lookup function with:
 * - Dot-notation key access (e.g., "common.save")
 * - Locale fallback to English when a key is missing in the requested locale
 * - Key-as-fallback when a key doesn't exist in any locale (visibly marked)
 * - String interpolation for dynamic values (e.g., "Hello, {{name}}!")
 * - Locale registration — adding a new locale is a pure data change
 */

import type { TranslationStrings, InterpolationValues, LocaleRegistration } from './types.js';
import { DEFAULT_LANGUAGE } from '../constants/languages.js';

/**
 * Registry of all available locales and their translation strings.
 */
const localeRegistry = new Map<string, LocaleRegistration>();

/**
 * Register a locale with its translation strings.
 *
 * Call this once per locale at application startup. Adding a new language
 * means calling this function with the new locale's strings — no changes
 * to the lookup function or consuming code required.
 *
 * @param registration - The locale code, name, and translation strings.
 */
export function registerLocale(registration: LocaleRegistration): void {
  localeRegistry.set(registration.code, registration);
}

/**
 * Get all registered locale codes.
 */
export function getRegisteredLocales(): string[] {
  return Array.from(localeRegistry.keys());
}

/**
 * Get a registered locale by code.
 */
export function getLocale(code: string): LocaleRegistration | undefined {
  return localeRegistry.get(code);
}

/**
 * Clear all registered locales. Mainly useful for testing.
 */
export function clearLocales(): void {
  localeRegistry.clear();
}

/**
 * Resolve a dot-notation key in a translation strings object.
 *
 * For example, resolveKey({ common: { save: "Save" } }, "common.save") returns "Save".
 *
 * @returns The resolved string, or undefined if the key path doesn't exist.
 */
function resolveKey(
  strings: TranslationStrings,
  key: string,
): string | undefined {
  const parts = key.split('.');
  let current: string | TranslationStrings = strings;

  for (const part of parts) {
    if (typeof current !== 'object' || current === null) {
      return undefined;
    }
    const value: string | TranslationStrings | undefined = current[part];
    if (value === undefined) {
      return undefined;
    }
    current = value;
  }

  if (typeof current !== 'string') {
    return undefined;
  }

  return current;
}

/**
 * Interpolate dynamic values into a translation string.
 *
 * Replaces {{key}} placeholders with the corresponding values from the
 * interpolation map.
 *
 * @param template - The translation string with {{key}} placeholders.
 * @param values - The values to substitute.
 * @returns The interpolated string.
 */
function interpolate(
  template: string,
  values: InterpolationValues,
): string {
  return template.replace(/\{\{(\w+)\}\}/g, (match, key: string) => {
    const value = values[key];
    if (value === undefined) {
      return match; // Leave unresolved placeholders as-is
    }
    return String(value);
  });
}

/**
 * Look up a translation string by key.
 *
 * Resolution order:
 * 1. Look up in the requested locale
 * 2. Fall back to English (DEFAULT_LANGUAGE) if the key is missing
 * 3. Return the key itself wrapped in brackets if missing everywhere,
 *    making missing translations visible during development
 *
 * @param key - Dot-notation translation key (e.g., "common.save").
 * @param locale - The locale to look up. Defaults to DEFAULT_LANGUAGE.
 * @param values - Optional interpolation values for {{key}} placeholders.
 * @returns The translated (and optionally interpolated) string.
 */
export function t(
  key: string,
  locale?: string,
  values?: InterpolationValues,
): string {
  const requestedLocale = locale ?? DEFAULT_LANGUAGE;

  // Try the requested locale first
  const localeData = localeRegistry.get(requestedLocale);
  if (localeData) {
    const result = resolveKey(localeData.strings, key);
    if (result !== undefined) {
      return values ? interpolate(result, values) : result;
    }
  }

  // Fall back to the default language (English) if different from requested
  if (requestedLocale !== DEFAULT_LANGUAGE) {
    const defaultData = localeRegistry.get(DEFAULT_LANGUAGE);
    if (defaultData) {
      const result = resolveKey(defaultData.strings, key);
      if (result !== undefined) {
        return values ? interpolate(result, values) : result;
      }
    }
  }

  // Key not found anywhere — return the key itself as a visible fallback
  return `[missing: ${key}]`;
}
