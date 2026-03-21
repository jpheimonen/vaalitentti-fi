/**
 * Portal header — site branding and authenticated candidate name.
 *
 * Shows "VAALITENTTI.FI" branding and the current candidate's name/slug.
 * Brutalist aesthetic: thick border, high contrast, uppercase everything.
 * Includes a dev-only "Switch" button to change candidate identity.
 */

import { t, initI18n } from '@vaalitentti/shared/i18n';
import { useAuthStore } from '@/store/auth-store';

initI18n();

export function PortalHeader() {
  const candidateSlug = useAuthStore((s) => s.candidateSlug);
  const candidateName = useAuthStore((s) => s.candidateName);
  const clearCandidate = useAuthStore((s) => s.clearCandidate);

  const displayName = candidateName || candidateSlug || '';

  return (
    <header className="border-b-[4px] border-brutal-gray bg-brutal-darker">
      <div className="brutal-container flex items-center justify-between py-4">
        {/* Branding */}
        <div className="flex items-baseline gap-3">
          <span
            className="text-xl font-black uppercase tracking-tight text-brutal-pure-white"
            style={{ fontFamily: 'var(--font-heading)' }}
          >
            {t('common.siteName')}
          </span>
          <span className="hidden text-sm font-bold uppercase tracking-widest text-accent-red sm:inline">
            {t('portal.auth.title')}
          </span>
        </div>

        {/* Candidate identity + switch button */}
        {candidateSlug && (
          <div className="flex items-center gap-3">
            <span className="hidden text-sm text-brutal-light md:inline">
              {displayName}
            </span>
            <span className="brutal-badge brutal-badge-blue md:hidden">
              {candidateSlug}
            </span>
            <button
              onClick={clearCandidate}
              className="dev-badge cursor-pointer transition-colors hover:bg-accent-yellow hover:text-brutal-black"
              title="Switch candidate identity (dev only)"
            >
              SWITCH
            </button>
          </div>
        )}
      </div>
    </header>
  );
}
