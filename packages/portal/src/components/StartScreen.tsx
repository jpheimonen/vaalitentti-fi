/**
 * Start tentti screen — shown when the candidate has no existing session.
 *
 * Explains what the tentti is, lets the candidate choose a language,
 * and provides a "Begin Vaalitentti" button. The brutalist aesthetic
 * makes this feel like entering an arena, not filling out a form.
 *
 * All text sourced from i18n.
 */

import { useState } from 'react';
import { t, initI18n } from '@vaalitentti/shared/i18n';
import {
  SUPPORTED_LANGUAGES,
  type SupportedLanguage,
  DEFAULT_LANGUAGE,
} from '@vaalitentti/shared/constants';
import { useSessionStore } from '@/store/session-store';
import { LoadingBlock } from './LoadingBlock';

initI18n();

export function StartScreen() {
  const [language, setLanguage] = useState<SupportedLanguage>(DEFAULT_LANGUAGE);
  const startSession = useSessionStore((s) => s.startSession);
  const loading = useSessionStore((s) => s.loading);
  const error = useSessionStore((s) => s.error);

  const handleStart = () => {
    startSession(language);
  };

  if (loading) {
    return <LoadingBlock message={t('portal.status.connecting')} />;
  }

  return (
    <div className="mx-auto max-w-3xl px-4 py-12" data-testid="start-screen">
      {/* Title — entering the arena */}
      <h1 className="mb-4 text-4xl md:text-5xl">{t('portal.tentti.startTitle')}</h1>

      {/* Description — what you're about to face */}
      <p className="mb-8 text-lg leading-relaxed text-brutal-light">
        {t('portal.tentti.startDescription')}
      </p>

      {/* Rules — the fine print, brutalist style */}
      <div className="mb-10 border-l-[4px] border-l-accent-red bg-brutal-darker p-6">
        <h3 className="mb-4 text-xl text-accent-red">{t('portal.tentti.rulesTitle')}</h3>
        <ul className="space-y-3 text-base text-brutal-light">
          <li className="flex items-start gap-3">
            <span className="mt-1 text-accent-red">&gt;</span>
            <span>{t('portal.tentti.ruleOneSession')}</span>
          </li>
          <li className="flex items-start gap-3">
            <span className="mt-1 text-accent-red">&gt;</span>
            <span>{t('portal.tentti.rulePublished')}</span>
          </li>
          <li className="flex items-start gap-3">
            <span className="mt-1 text-accent-red">&gt;</span>
            <span>{t('portal.tentti.ruleTimeout')}</span>
          </li>
          <li className="flex items-start gap-3">
            <span className="mt-1 text-accent-red">&gt;</span>
            <span>{t('portal.tentti.ruleMaxDuration')}</span>
          </li>
        </ul>
      </div>

      {/* Language selection */}
      <div className="mb-10">
        <label className="mb-3 block text-sm font-bold uppercase tracking-widest text-brutal-muted">
          {t('portal.tentti.languageSelect')}
        </label>
        <div className="flex gap-3">
          {Object.entries(SUPPORTED_LANGUAGES).map(([code, lang]) => (
            <button
              key={code}
              onClick={() => setLanguage(code as SupportedLanguage)}
              className={`border-[3px] px-6 py-3 text-base font-bold uppercase tracking-wider transition-colors ${
                language === code
                  ? 'border-accent-blue bg-accent-blue text-brutal-black'
                  : 'border-brutal-gray bg-brutal-dark text-brutal-light hover:border-accent-blue hover:text-accent-blue'
              }`}
              data-testid={`language-${code}`}
            >
              {lang.nativeName}
            </button>
          ))}
        </div>
      </div>

      {/* Error display */}
      {error && (
        <div className="mb-6 border-[3px] border-accent-red bg-brutal-darker p-4">
          <p className="text-sm font-bold text-accent-red">{error}</p>
        </div>
      )}

      {/* Start button — the point of no return */}
      <button
        onClick={handleStart}
        disabled={loading}
        className="w-full border-[4px] border-accent-red bg-accent-red px-8 py-5 text-xl font-black uppercase tracking-wider text-brutal-black transition-colors hover:bg-accent-red-dark disabled:cursor-not-allowed disabled:opacity-50"
        style={{ fontFamily: 'var(--font-heading)' }}
        data-testid="start-tentti-button"
      >
        {t('portal.tentti.startButton')}
      </button>
    </div>
  );
}
