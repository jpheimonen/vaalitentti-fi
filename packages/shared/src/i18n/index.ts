/**
 * i18n module — translation system for all user-facing strings.
 *
 * Usage:
 *   import { t, initI18n } from '@vaalitentti/shared';
 *
 *   // Ensure English is registered (auto-imported with setup)
 *   initI18n();
 *
 *   // Simple lookup
 *   t('common.buttons.save'); // "Save"
 *
 *   // With interpolation
 *   t('frontPage.stats.candidatesGrilled', 'en', { count: 42 }); // "42 Candidates Grilled"
 *
 *   // With locale fallback
 *   t('common.buttons.save', 'fi'); // Falls back to English if Finnish doesn't have this key
 */

// Re-export the core i18n functions
export { t, registerLocale, getRegisteredLocales, getLocale, clearLocales } from './i18n.js';

// Re-export types
export type { TranslationStrings, InterpolationValues, LocaleRegistration } from './types.js';

// Re-export English strings for direct access
export { en } from './locales/en.js';

// Re-export setup
export { initI18n } from './setup.js';
