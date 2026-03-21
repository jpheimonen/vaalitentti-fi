import { describe, it, expect, beforeEach } from 'vitest';
import { t, registerLocale, getRegisteredLocales, getLocale, clearLocales } from './i18n.js';
import { en } from './locales/en.js';
import { initI18n } from './setup.js';

describe('i18n system', () => {
  beforeEach(() => {
    clearLocales();
    initI18n(); // Register English
  });

  // ─── Basic lookup ────────────────────────────────────────────────

  describe('t() — basic lookup', () => {
    it('returns the correct English string for a known key', () => {
      expect(t('common.siteName')).toBe('Vaalitentti.fi');
    });

    it('resolves deeply nested keys with dot notation', () => {
      expect(t('common.nav.home')).toBe('Home');
      expect(t('common.nav.search')).toBe('Search');
    });

    it('returns strings from all defined namespaces', () => {
      expect(t('frontPage.hero.title')).toBe('Every Candidate. Grilled by AI.');
      expect(t('candidatePage.roast.title')).toBe('The Roast');
      expect(t('partyPage.candidates.title')).toBe('Candidates');
      expect(t('constituencyPage.title')).toBe('{{constituencyName}}');
      expect(t('search.placeholder')).toContain('Search');
      expect(t('portal.auth.title')).toBe('Candidate Portal');
      expect(t('errors.generic')).toContain('Something went wrong');
    });

    it('returns the joke translate button message', () => {
      const joke = t('translateButton.joke');
      expect(joke).toContain('vittu');
      expect(joke).toContain('englanti');
    });
  });

  // ─── Missing key fallback ────────────────────────────────────────

  describe('t() — missing key fallback', () => {
    it('returns the key wrapped in brackets when key does not exist', () => {
      expect(t('nonexistent.key')).toBe('[missing: nonexistent.key]');
    });

    it('returns visible fallback for a partially valid key path', () => {
      expect(t('common.nonexistent')).toBe('[missing: common.nonexistent]');
    });

    it('returns visible fallback when resolving a namespace as a value', () => {
      // "common" is an object, not a string
      expect(t('common')).toBe('[missing: common]');
    });
  });

  // ─── Locale fallback ─────────────────────────────────────────────

  describe('t() — locale fallback', () => {
    it('falls back to English when requested locale has no translation', () => {
      // Register a partial Finnish locale
      registerLocale({
        code: 'fi',
        name: 'Suomi',
        strings: {
          common: {
            siteName: 'Vaalitentti.fi',
          },
        },
      });

      // Key exists in Finnish
      expect(t('common.siteName', 'fi')).toBe('Vaalitentti.fi');

      // Key doesn't exist in Finnish, falls back to English
      expect(t('common.nav.home', 'fi')).toBe('Home');
    });

    it('falls back to English when the requested locale is not registered at all', () => {
      expect(t('common.siteName', 'sv')).toBe('Vaalitentti.fi');
    });

    it('returns missing fallback when key is not in any locale', () => {
      expect(t('totally.missing.key', 'fi')).toBe('[missing: totally.missing.key]');
    });
  });

  // ─── String interpolation ────────────────────────────────────────

  describe('t() — string interpolation', () => {
    it('replaces {{key}} placeholders with provided values', () => {
      const result = t('frontPage.stats.candidatesGrilled', 'en', { count: 42 });
      expect(result).toBe('42 Candidates Grilled');
    });

    it('handles multiple placeholders in a single string', () => {
      // candidatePage.transcript.completedOn has {{date}}
      const result = t('candidatePage.transcript.completedOn', 'en', {
        date: '2027-04-15',
      });
      expect(result).toBe('Completed on 2027-04-15');
    });

    it('leaves unresolved placeholders as-is', () => {
      // constituencyPage.title has {{constituencyName}}
      const result = t('constituencyPage.title', 'en', {}); // no values provided
      expect(result).toBe('{{constituencyName}}');
    });

    it('interpolates with locale fallback', () => {
      registerLocale({
        code: 'fi',
        name: 'Suomi',
        strings: {},
      });

      // Falls back to English, then interpolates
      const result = t('frontPage.stats.candidatesGrilled', 'fi', { count: 100 });
      expect(result).toBe('100 Candidates Grilled');
    });

    it('interpolates numeric values correctly', () => {
      const result = t('candidatePage.transcript.messageCount', 'en', { count: 15 });
      expect(result).toBe('15 messages exchanged');
    });
  });

  // ─── Locale registration ─────────────────────────────────────────

  describe('locale registration', () => {
    it('lists registered locales', () => {
      const locales = getRegisteredLocales();
      expect(locales).toContain('en');
    });

    it('retrieves a registered locale by code', () => {
      const locale = getLocale('en');
      expect(locale).toBeDefined();
      expect(locale!.code).toBe('en');
      expect(locale!.name).toBe('English');
    });

    it('returns undefined for unregistered locale', () => {
      expect(getLocale('xx')).toBeUndefined();
    });

    it('allows adding a new locale without code changes', () => {
      registerLocale({
        code: 'fi',
        name: 'Suomi',
        strings: {
          common: {
            siteName: 'Vaalitentti.fi',
            nav: {
              home: 'Etusivu',
            },
          },
        },
      });

      expect(getRegisteredLocales()).toContain('fi');
      expect(t('common.nav.home', 'fi')).toBe('Etusivu');
    });

    it('new locale falls back to English for missing keys', () => {
      registerLocale({
        code: 'sv',
        name: 'Svenska',
        strings: {
          common: {
            siteName: 'Vaalitentti.fi',
          },
        },
      });

      // Has Swedish translation
      expect(t('common.siteName', 'sv')).toBe('Vaalitentti.fi');
      // Falls back to English
      expect(t('common.nav.home', 'sv')).toBe('Home');
    });
  });

  // ─── English string coverage ──────────────────────────────────────

  describe('English string namespaces', () => {
    it('has common namespace with nav, footer, buttons, meta', () => {
      expect(en.common).toBeDefined();
      const common = en.common as Record<string, unknown>;
      expect(common.nav).toBeDefined();
      expect(common.footer).toBeDefined();
      expect(common.buttons).toBeDefined();
      expect(common.meta).toBeDefined();
    });

    it('has frontPage namespace', () => {
      expect(en.frontPage).toBeDefined();
    });

    it('has candidatePage namespace', () => {
      expect(en.candidatePage).toBeDefined();
    });

    it('has partyPage namespace', () => {
      expect(en.partyPage).toBeDefined();
    });

    it('has constituencyPage namespace', () => {
      expect(en.constituencyPage).toBeDefined();
    });

    it('has search namespace', () => {
      expect(en.search).toBeDefined();
    });

    it('has translateButton namespace with the joke message', () => {
      expect(en.translateButton).toBeDefined();
      const tb = en.translateButton as Record<string, unknown>;
      expect(tb.joke).toBeDefined();
      expect(typeof tb.joke).toBe('string');
    });

    it('has portal namespace', () => {
      expect(en.portal).toBeDefined();
    });

    it('has errors namespace', () => {
      expect(en.errors).toBeDefined();
    });
  });
});
