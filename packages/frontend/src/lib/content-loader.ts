/**
 * Server-side content loader for static page generation.
 *
 * Loads candidate data, roasts, parties, constituencies, and transcripts
 * at build time. Produces combined data structures for candidate pages.
 *
 * This module is server-only — it uses Node.js fs/path and fetches from
 * the backend transcript export endpoint. It must never be imported by
 * client components.
 */

import path from 'path';
import {
  loadAllCandidates,
  loadAllRoasts,
  loadAllParties,
  loadAllConstituencies,
} from '@vaalitentti/shared';
import type { Candidate, Roast, Party, Constituency } from '@vaalitentti/shared/types';

// ─── Transcript Types ────────────────────────────────────────────────────────

/** A single message in an exported transcript (after role mapping). */
export interface ExportedMessage {
  role: 'ai' | 'candidate';
  content: string;
  timestamp: string;
}

/** Session metadata included in an exported transcript. */
export interface ExportedSessionMetadata {
  state: string;
  finalizationReason: string | null;
  createdAt: string;
  finalizedAt: string | null;
  language: string;
}

/** A complete exported transcript for one session (after role mapping). */
export interface ExportedTranscript {
  candidateSlug: string;
  sessionId: string;
  metadata: ExportedSessionMetadata;
  messages: ExportedMessage[];
}

/**
 * Raw message shape from the backend export endpoint.
 * Backend uses Vercel AI SDK roles ('user'/'assistant'/'system'),
 * which we map to our display roles ('ai'/'candidate').
 */
interface RawExportedMessage {
  role: string;
  content: string;
  timestamp: string;
}

/** Raw transcript shape from the backend export endpoint (before role mapping). */
interface RawExportedTranscript {
  candidateSlug: string;
  sessionId: string;
  metadata: ExportedSessionMetadata;
  messages: RawExportedMessage[];
}

/** The response from the bulk transcript export endpoint. */
interface TranscriptExportResponse {
  transcripts: RawExportedTranscript[];
  exportedAt: string;
}

// ─── Combined Data Types ─────────────────────────────────────────────────────

/** Combined data for a single candidate page. */
export interface CandidatePageData {
  candidate: Candidate;
  roast: Roast | null;
  transcript: ExportedTranscript | null;
  party: Party;
  constituency: Constituency;
  partyName: string;
  constituencyName: string;
  /** Previous candidate in the same constituency (for navigation). */
  prevCandidate: { slug: string; name: string } | null;
  /** Next candidate in the same constituency (for navigation). */
  nextCandidate: { slug: string; name: string } | null;
}

/** All content loaded at build time. */
interface AllContent {
  candidates: Candidate[];
  roasts: Roast[];
  parties: Party[];
  constituencies: Constituency[];
  transcripts: ExportedTranscript[];
  partyMap: Map<string, Party>;
  constituencyMap: Map<string, Constituency>;
  roastMap: Map<string, Roast>;
  transcriptMap: Map<string, ExportedTranscript>;
  /** Candidates grouped by constituency slug, sorted by name. */
  candidatesByConstituency: Map<string, Candidate[]>;
}

// ─── Content Data Directory ─────────────────────────────────────────────────

/**
 * Resolve the path to the content package's data directory.
 * process.cwd() in Next.js build is the frontend package root.
 */
function getContentDataDir(): string {
  return path.join(process.cwd(), '..', 'content', 'data');
}

// ─── Transcript Fetching ─────────────────────────────────────────────────────

/**
 * Defensive role mapping for transcript messages.
 * The backend export already uses 'ai'/'candidate', but this handles
 * unexpected values gracefully (e.g. raw Vercel AI SDK roles).
 */
function mapMessageRole(role: string): 'ai' | 'candidate' {
  switch (role) {
    case 'assistant':
      return 'ai';
    case 'user':
      return 'candidate';
    case 'system':
      return 'ai';
    default:
      return role as 'ai' | 'candidate';
  }
}

/**
 * Fetch finalized transcripts from the backend export endpoint.
 *
 * Returns an empty array if:
 * - SKIP_TRANSCRIPT_FETCH env var is set to 'true'
 * - The backend is unavailable (connection refused, timeout, HTTP error)
 *
 * The transcript URL is configurable via TRANSCRIPT_EXPORT_URL env var.
 * The build secret is provided via BUILD_SECRET env var.
 */
async function fetchTranscripts(): Promise<ExportedTranscript[]> {
  // Allow skipping transcript fetch for local development
  if (process.env.SKIP_TRANSCRIPT_FETCH === 'true') {
    console.log('[content-loader] Skipping transcript fetch (SKIP_TRANSCRIPT_FETCH=true)');
    return [];
  }

  const baseUrl =
    process.env.TRANSCRIPT_EXPORT_URL || 'http://localhost:3001/build/transcripts';
  const buildSecret = process.env.BUILD_SECRET || '';

  console.log(`[content-loader] Fetching transcripts from ${baseUrl}`);

  try {
    const headers: Record<string, string> = {};
    if (buildSecret) {
      headers['X-Build-Secret'] = buildSecret;
    }

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 10_000);

    const response = await fetch(baseUrl, {
      headers,
      signal: controller.signal,
    });

    clearTimeout(timeoutId);

    if (!response.ok) {
      console.warn(
        `[content-loader] Transcript fetch returned HTTP ${response.status}. Proceeding without transcripts.`,
      );
      return [];
    }

    const data = (await response.json()) as TranscriptExportResponse;
    console.log(
      `[content-loader] Fetched ${data.transcripts.length} transcript(s) (exported at ${data.exportedAt})`,
    );

    // Map backend roles to frontend roles (defensive: backend may use assistant/user)
    return data.transcripts.map((transcript) => ({
      ...transcript,
      messages: transcript.messages.map((msg) => ({
        ...msg,
        role: mapMessageRole(msg.role),
      })),
    }));
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : String(error);
    console.warn(
      `[content-loader] Could not fetch transcripts: ${message}. Proceeding without transcripts.`,
    );
    return [];
  }
}

// ─── Content Loading (Cached) ────────────────────────────────────────────────

/**
 * Module-level cache for all loaded content.
 * Ensures content is loaded only once during the entire static build.
 */
let contentPromise: Promise<AllContent> | null = null;

/**
 * Load all content from YAML files and the transcript endpoint.
 * Results are cached so this only runs once per build.
 */
export function getAllContent(): Promise<AllContent> {
  if (!contentPromise) {
    contentPromise = loadAllContentInternal();
  }
  return contentPromise;
}

async function loadAllContentInternal(): Promise<AllContent> {
  const dataDir = getContentDataDir();

  console.log(`[content-loader] Loading content from ${dataDir}`);

  // Load YAML data and transcripts in parallel
  const [candidates, roasts, parties, constituencies, transcripts] = await Promise.all([
    loadAllCandidates(path.join(dataDir, 'candidates')),
    loadAllRoasts(path.join(dataDir, 'roasts')),
    loadAllParties(path.join(dataDir, 'parties')),
    loadAllConstituencies(path.join(dataDir, 'constituencies')),
    fetchTranscripts(),
  ]);

  console.log(
    `[content-loader] Loaded ${candidates.length} candidates, ${roasts.length} roasts, ` +
      `${parties.length} parties, ${constituencies.length} constituencies, ` +
      `${transcripts.length} transcripts`,
  );

  // Build lookup maps
  const partyMap = new Map<string, Party>();
  for (const party of parties) {
    partyMap.set(party.slug, party);
  }

  const constituencyMap = new Map<string, Constituency>();
  for (const constituency of constituencies) {
    constituencyMap.set(constituency.slug, constituency);
  }

  const roastMap = new Map<string, Roast>();
  for (const roast of roasts) {
    roastMap.set(roast.candidateSlug, roast);
  }

  const transcriptMap = new Map<string, ExportedTranscript>();
  for (const transcript of transcripts) {
    transcriptMap.set(transcript.candidateSlug, transcript);
  }

  // Group candidates by constituency, sorted by last name then first name
  const candidatesByConstituency = new Map<string, Candidate[]>();
  for (const candidate of candidates) {
    const list = candidatesByConstituency.get(candidate.constituencySlug) || [];
    list.push(candidate);
    candidatesByConstituency.set(candidate.constituencySlug, list);
  }
  for (const [slug, list] of candidatesByConstituency) {
    candidatesByConstituency.set(
      slug,
      list.sort((a, b) => {
        const lastCmp = a.lastName.localeCompare(b.lastName, 'fi');
        return lastCmp !== 0 ? lastCmp : a.firstName.localeCompare(b.firstName, 'fi');
      }),
    );
  }

  return {
    candidates,
    roasts,
    parties,
    constituencies,
    transcripts,
    partyMap,
    constituencyMap,
    roastMap,
    transcriptMap,
    candidatesByConstituency,
  };
}

// ─── Per-Candidate Data ──────────────────────────────────────────────────────

/**
 * Get all candidate slugs for static page generation.
 */
export async function getAllCandidateSlugs(): Promise<string[]> {
  const content = await getAllContent();
  return content.candidates.map((c) => c.slug);
}

/**
 * Get combined page data for a single candidate.
 *
 * @param slug - The candidate's URL slug.
 * @returns Combined data for the candidate page, or null if candidate not found.
 */
export async function getCandidatePageData(
  slug: string,
): Promise<CandidatePageData | null> {
  const content = await getAllContent();

  const candidate = content.candidates.find((c) => c.slug === slug);
  if (!candidate) {
    return null;
  }

  const roast = content.roastMap.get(slug) || null;
  const transcript = content.transcriptMap.get(slug) || null;

  const party = content.partyMap.get(candidate.partySlug) ?? {
    name: candidate.partySlug,
    abbreviation: candidate.partySlug.toUpperCase(),
    slug: candidate.partySlug,
  };
  const constituency = content.constituencyMap.get(candidate.constituencySlug) ?? {
    name: candidate.constituencySlug,
    slug: candidate.constituencySlug,
  };

  const partyName = party.name;
  const constituencyName = constituency.name;

  // Find previous/next candidates within the same constituency
  const constituencyCandidates =
    content.candidatesByConstituency.get(candidate.constituencySlug) || [];
  const currentIndex = constituencyCandidates.findIndex((c) => c.slug === slug);

  const prevCandidate =
    currentIndex > 0
      ? {
          slug: constituencyCandidates[currentIndex - 1]!.slug,
          name: `${constituencyCandidates[currentIndex - 1]!.firstName} ${constituencyCandidates[currentIndex - 1]!.lastName}`,
        }
      : null;

  const nextCandidate =
    currentIndex < constituencyCandidates.length - 1
      ? {
          slug: constituencyCandidates[currentIndex + 1]!.slug,
          name: `${constituencyCandidates[currentIndex + 1]!.firstName} ${constituencyCandidates[currentIndex + 1]!.lastName}`,
        }
      : null;

  return {
    candidate,
    roast,
    transcript,
    party,
    constituency,
    partyName,
    constituencyName,
    prevCandidate,
    nextCandidate,
  };
}
