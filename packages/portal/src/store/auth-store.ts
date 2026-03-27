/**
 * Auth store — manages the stub authentication identity.
 *
 * DEVELOPMENT ONLY — this is the stub auth mechanism for dev/test.
 *
 * The candidate slug is set via:
 *   1. URL parameter: ?candidate=slug (takes priority)
 *   2. Dev UI selector (DevAuthSelector component)
 *   3. localStorage (persisted across reloads)
 *
 * All API requests read from this store to include the x-candidate-slug header.
 * In production, this will be replaced with a real auth provider.
 */

import { create } from 'zustand';

const STORAGE_KEY = 'vaalitentti-candidate-slug';

export interface AuthState {
  /** The currently selected candidate slug, or null if not set. */
  candidateSlug: string | null;

  /** Display name for the authenticated candidate (set after API calls). */
  candidateName: string | null;

  /** Set the candidate slug (persists to localStorage). */
  setCandidate: (slug: string) => void;

  /** Clear the candidate identity. */
  clearCandidate: () => void;

  /** Set the display name for the candidate. */
  setCandidateName: (name: string) => void;
}

/**
 * Read the initial slug from localStorage.
 * Also check URL parameters for ?candidate=slug on first load.
 */
function getInitialSlug(): string | null {
  // Check URL parameter first (takes precedence)
  try {
    const params = new URLSearchParams(window.location.search);
    const urlSlug = params.get('candidate');
    if (urlSlug) {
      localStorage.setItem(STORAGE_KEY, urlSlug);
      // Clean the URL parameter without reload
      const url = new URL(window.location.href);
      url.searchParams.delete('candidate');
      window.history.replaceState({}, '', url.toString());
      return urlSlug;
    }
  } catch {
    // URL parsing failed — continue
  }

  // Fall back to localStorage
  try {
    return localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

export const useAuthStore = create<AuthState>((set) => ({
  candidateSlug: getInitialSlug(),
  candidateName: null,

  setCandidate: (slug: string) => {
    try {
      localStorage.setItem(STORAGE_KEY, slug);
    } catch {
      // localStorage may be unavailable
    }
    set({ candidateSlug: slug, candidateName: null });
  },

  clearCandidate: () => {
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      // localStorage may be unavailable
    }
    set({ candidateSlug: null, candidateName: null });
  },

  setCandidateName: (name: string) => {
    set({ candidateName: name });
  },
}));
