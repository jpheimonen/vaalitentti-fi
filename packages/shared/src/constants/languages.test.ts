import { describe, it, expect } from 'vitest';
import { SUPPORTED_LANGUAGES, DEFAULT_LANGUAGE } from './languages.js';

describe('SUPPORTED_LANGUAGES', () => {
  it('includes English', () => {
    expect(SUPPORTED_LANGUAGES.en).toEqual({
      code: 'en',
      nativeName: 'English',
      englishName: 'English',
    });
  });

  it('includes Finnish', () => {
    expect(SUPPORTED_LANGUAGES.fi).toEqual({
      code: 'fi',
      nativeName: 'Suomi',
      englishName: 'Finnish',
    });
  });
});

describe('DEFAULT_LANGUAGE', () => {
  it('defaults to English', () => {
    expect(DEFAULT_LANGUAGE).toBe('en');
  });

  it('is a key in SUPPORTED_LANGUAGES', () => {
    expect(SUPPORTED_LANGUAGES[DEFAULT_LANGUAGE]).toBeDefined();
  });
});
