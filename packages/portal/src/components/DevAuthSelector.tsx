/**
 * Developer authentication selector — development-only UI.
 *
 * Lets developers pick which candidate to impersonate during development.
 * This is clearly marked as a dev-only feature and would be removed in
 * production when real authentication is in place.
 */

import { useState } from 'react';
import { t, initI18n } from '@vaalitentti/shared/i18n';
import { useAuthStore } from '@/store/auth-store';

initI18n();

/** Common test candidate slugs — matches seeded data from step 005. */
const COMMON_CANDIDATES = [
  { slug: 'matti-virtanen', label: 'Matti Virtanen (KOK)' },
  { slug: 'anna-korhonen', label: 'Anna Korhonen (SDP)' },
  { slug: 'aki-nurmi', label: 'Aki Nurmi (VAS)' },
  { slug: 'hanna-kinnunen', label: 'Hanna Kinnunen (KESK)' },
  { slug: 'mikko-jarvi', label: 'Mikko Järvi (VIHR)' },
  { slug: 'sofia-lindqvist', label: 'Sofia Lindqvist (RKP)' },
  { slug: 'tuomas-heikkinen', label: 'Tuomas Heikkinen (PS)' },
  { slug: 'tiina-koskinen', label: 'Tiina Koskinen (KD)' },
];

export function DevAuthSelector() {
  const { candidateSlug, setCandidate, clearCandidate } = useAuthStore();
  const [customSlug, setCustomSlug] = useState('');

  const handleCustomSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = customSlug.trim();
    if (trimmed) {
      setCandidate(trimmed);
      setCustomSlug('');
    }
  };

  return (
    <div className="mx-auto max-w-2xl px-4 py-16">
      {/* Dev-only warning banner */}
      <div className="mb-8 border-[3px] border-accent-yellow bg-brutal-darker p-4">
        <p className="text-sm font-bold uppercase tracking-widest text-accent-yellow">
          Development Mode
        </p>
        <p className="mt-1 text-xs text-brutal-muted">
          Select a candidate to impersonate. This UI is replaced by real authentication
          in production.
        </p>
      </div>

      {/* Title */}
      <h2 className="mb-2 text-3xl">{t('portal.auth.title')}</h2>
      <p className="mb-8 text-lg text-brutal-light">{t('portal.auth.subtitle')}</p>

      {/* Subtitle / instruction */}
      <p className="mb-6 text-base text-brutal-muted">{t('portal.auth.loginPrompt')}</p>

      {/* Quick-select buttons */}
      <div className="mb-8 space-y-2">
        <p className="text-xs font-bold uppercase tracking-widest text-brutal-muted">
          Quick Select
        </p>
        <div className="flex flex-col gap-2">
          {COMMON_CANDIDATES.map((candidate) => (
            <button
              key={candidate.slug}
              onClick={() => setCandidate(candidate.slug)}
              className={`w-full border-[3px] px-4 py-3 text-left text-base font-bold transition-colors ${
                candidateSlug === candidate.slug
                  ? 'border-accent-blue bg-accent-blue text-brutal-black'
                  : 'border-brutal-gray bg-brutal-dark text-brutal-light hover:border-accent-blue hover:text-accent-blue'
              }`}
              style={{ fontFamily: 'var(--font-body)' }}
            >
              {candidate.label}
            </button>
          ))}
        </div>
      </div>

      {/* Custom slug input */}
      <form onSubmit={handleCustomSubmit} className="mb-8">
        <p className="mb-2 text-xs font-bold uppercase tracking-widest text-brutal-muted">
          Custom Slug
        </p>
        <div className="flex gap-2">
          <input
            type="text"
            value={customSlug}
            onChange={(e) => setCustomSlug(e.target.value)}
            placeholder="candidate-slug"
            className="flex-1 border-[3px] border-brutal-gray bg-brutal-dark px-4 py-2 text-base text-brutal-white placeholder:text-brutal-muted focus:border-accent-blue focus:outline-none"
            style={{ fontFamily: 'var(--font-body)' }}
          />
          <button
            type="submit"
            disabled={!customSlug.trim()}
            className="border-[3px] border-accent-blue bg-accent-blue px-6 py-2 text-sm font-bold uppercase tracking-wider text-brutal-black transition-colors hover:bg-accent-blue-dark disabled:cursor-not-allowed disabled:border-brutal-gray disabled:bg-brutal-gray disabled:text-brutal-muted"
          >
            Set
          </button>
        </div>
      </form>

      {/* Current selection / clear */}
      {candidateSlug && (
        <div className="flex items-center justify-between border-t-[3px] border-brutal-gray pt-4">
          <p className="text-sm text-brutal-light">
            Currently impersonating:{' '}
            <span className="font-bold text-accent-blue">{candidateSlug}</span>
          </p>
          <button
            onClick={clearCandidate}
            className="text-xs font-bold uppercase tracking-widest text-accent-red hover:text-brutal-pure-white"
          >
            Clear
          </button>
        </div>
      )}
    </div>
  );
}
