/**
 * i18n setup — registers the default English locale.
 *
 * Import this module to ensure English translations are available.
 * Adding a new locale means creating a new strings file (like en.ts),
 * then calling registerLocale() — no changes to the lookup function needed.
 */

import { registerLocale } from './i18n.js';
import { en } from './locales/en.js';

/**
 * Initialize the i18n system with the default English locale.
 * Safe to call multiple times — re-registration overwrites the previous entry.
 */
export function initI18n(): void {
  registerLocale({
    code: 'en',
    name: 'English',
    strings: en,
  });
}

// Auto-register English on import
initI18n();
