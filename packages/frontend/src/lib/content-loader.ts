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
  loadAllPartyRoasts,
} from '@vaalitentti/shared';
import type { Candidate, Roast, Party, Constituency, PartyRoast } from '@vaalitentti/shared/types';
import { rankCandidatesForFrontPage } from './ranking';
import { buildSearchIndex } from './search-index';
import type { SearchIndex } from './search-index';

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
  partyRoasts: PartyRoast[];
  transcripts: ExportedTranscript[];
  partyMap: Map<string, Party>;
  constituencyMap: Map<string, Constituency>;
  roastMap: Map<string, Roast>;
  partyRoastMap: Map<string, PartyRoast>;
  transcriptMap: Map<string, ExportedTranscript>;
  /** Candidates grouped by constituency slug, sorted by name. */
  candidatesByConstituency: Map<string, Candidate[]>;
  /** Candidates grouped by party slug, sorted by name. */
  candidatesByParty: Map<string, Candidate[]>;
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
  const [candidates, roasts, parties, constituencies, partyRoasts, transcripts] =
    await Promise.all([
      loadAllCandidates(path.join(dataDir, 'candidates')),
      loadAllRoasts(path.join(dataDir, 'roasts')),
      loadAllParties(path.join(dataDir, 'parties')),
      loadAllConstituencies(path.join(dataDir, 'constituencies')),
      loadAllPartyRoasts(path.join(dataDir, 'party-roasts')),
      fetchTranscripts(),
    ]);

  console.log(
    `[content-loader] Loaded ${candidates.length} candidates, ${roasts.length} roasts, ` +
      `${parties.length} parties, ${constituencies.length} constituencies, ` +
      `${partyRoasts.length} party roasts, ${transcripts.length} transcripts`,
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

  const partyRoastMap = new Map<string, PartyRoast>();
  for (const partyRoast of partyRoasts) {
    partyRoastMap.set(partyRoast.partySlug, partyRoast);
  }

  const transcriptMap = new Map<string, ExportedTranscript>();
  for (const transcript of transcripts) {
    transcriptMap.set(transcript.candidateSlug, transcript);
  }

  // Sort function for candidates: by last name then first name
  const sortCandidates = (list: Candidate[]) =>
    list.sort((a, b) => {
      const lastCmp = a.lastName.localeCompare(b.lastName, 'fi');
      return lastCmp !== 0 ? lastCmp : a.firstName.localeCompare(b.firstName, 'fi');
    });

  // Group candidates by constituency, sorted by last name then first name
  const candidatesByConstituency = new Map<string, Candidate[]>();
  for (const candidate of candidates) {
    const list = candidatesByConstituency.get(candidate.constituencySlug) || [];
    list.push(candidate);
    candidatesByConstituency.set(candidate.constituencySlug, list);
  }
  for (const [slug, list] of candidatesByConstituency) {
    candidatesByConstituency.set(slug, sortCandidates(list));
  }

  // Group candidates by party, sorted by last name then first name
  const candidatesByParty = new Map<string, Candidate[]>();
  for (const candidate of candidates) {
    const list = candidatesByParty.get(candidate.partySlug) || [];
    list.push(candidate);
    candidatesByParty.set(candidate.partySlug, list);
  }
  for (const [slug, list] of candidatesByParty) {
    candidatesByParty.set(slug, sortCandidates(list));
  }

  return {
    candidates,
    roasts,
    parties,
    constituencies,
    partyRoasts,
    transcripts,
    partyMap,
    constituencyMap,
    roastMap,
    partyRoastMap,
    transcriptMap,
    candidatesByConstituency,
    candidatesByParty,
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

// ─── Party Page Data ──────────────────────────────────────────────────────────

/** Combined data for a party page. */
export interface PartyPageData {
  party: Party;
  partyRoast: PartyRoast | null;
  candidates: CandidateListItem[];
  stats: {
    totalCandidates: number;
    roastedCount: number;
    tenttiCount: number;
  };
}

/** A candidate list item with display-ready data for card rendering. */
export interface CandidateListItem {
  candidate: Candidate;
  partyName: string;
  constituencyName: string;
  hasRoast: boolean;
  hasTranscript: boolean;
}

/**
 * Get all party slugs for static page generation.
 */
export async function getAllPartySlugs(): Promise<string[]> {
  const content = await getAllContent();
  return content.parties.map((p) => p.slug);
}

/**
 * Get combined page data for a single party.
 */
export async function getPartyPageData(slug: string): Promise<PartyPageData | null> {
  const content = await getAllContent();

  const party = content.partyMap.get(slug);
  if (!party) {
    return null;
  }

  const partyRoast = content.partyRoastMap.get(slug) || null;
  const partyCandidates = content.candidatesByParty.get(slug) || [];

  const candidates: CandidateListItem[] = partyCandidates.map((candidate) => ({
    candidate,
    partyName: party.name,
    constituencyName:
      content.constituencyMap.get(candidate.constituencySlug)?.name ??
      candidate.constituencySlug,
    hasRoast: content.roastMap.has(candidate.slug),
    hasTranscript: content.transcriptMap.has(candidate.slug),
  }));

  const stats = {
    totalCandidates: candidates.length,
    roastedCount: candidates.filter((c) => c.hasRoast).length,
    tenttiCount: candidates.filter((c) => c.hasTranscript).length,
  };

  return { party, partyRoast, candidates, stats };
}

// ─── Constituency Page Data ──────────────────────────────────────────────────

/** Combined data for a constituency page. */
export interface ConstituencyPageData {
  constituency: Constituency;
  candidates: CandidateListItem[];
  partyBreakdown: { party: Party; count: number }[];
  stats: {
    totalCandidates: number;
    roastedCount: number;
    tenttiCount: number;
  };
}

/**
 * Get all constituency slugs for static page generation.
 */
export async function getAllConstituencySlugs(): Promise<string[]> {
  const content = await getAllContent();
  return content.constituencies.map((c) => c.slug);
}

/**
 * Get combined page data for a single constituency.
 */
export async function getConstituencyPageData(
  slug: string,
): Promise<ConstituencyPageData | null> {
  const content = await getAllContent();

  const constituency = content.constituencyMap.get(slug);
  if (!constituency) {
    return null;
  }

  const constituencyCandidates = content.candidatesByConstituency.get(slug) || [];

  const candidates: CandidateListItem[] = constituencyCandidates.map((candidate) => ({
    candidate,
    partyName:
      content.partyMap.get(candidate.partySlug)?.name ?? candidate.partySlug,
    constituencyName: constituency.name,
    hasRoast: content.roastMap.has(candidate.slug),
    hasTranscript: content.transcriptMap.has(candidate.slug),
  }));

  // Build party breakdown: count candidates per party
  const partyCountMap = new Map<string, number>();
  for (const candidate of constituencyCandidates) {
    partyCountMap.set(
      candidate.partySlug,
      (partyCountMap.get(candidate.partySlug) || 0) + 1,
    );
  }
  const partyBreakdown = Array.from(partyCountMap.entries())
    .map(([partySlug, count]) => ({
      party: content.partyMap.get(partySlug) ?? {
        name: partySlug,
        abbreviation: partySlug.toUpperCase(),
        slug: partySlug,
      },
      count,
    }))
    .sort((a, b) => b.count - a.count || a.party.name.localeCompare(b.party.name, 'fi'));

  const stats = {
    totalCandidates: candidates.length,
    roastedCount: candidates.filter((c) => c.hasRoast).length,
    tenttiCount: candidates.filter((c) => c.hasTranscript).length,
  };

  return { constituency, candidates, partyBreakdown, stats };
}

// ─── Constituencies Browse Page Data ─────────────────────────────────────────

/** Data for the constituencies browse page. */
export interface ConstituenciesBrowseData {
  constituencies: {
    constituency: Constituency;
    candidateCount: number;
  }[];
}

/**
 * Get data for the constituencies browse page.
 */
export async function getConstituenciesBrowseData(): Promise<ConstituenciesBrowseData> {
  const content = await getAllContent();

  const constituencies = content.constituencies
    .map((constituency) => ({
      constituency,
      candidateCount: content.candidatesByConstituency.get(constituency.slug)?.length ?? 0,
    }))
    .sort((a, b) => a.constituency.name.localeCompare(b.constituency.name, 'fi'));

  return { constituencies };
}

// ─── Front Page Data ─────────────────────────────────────────────────────────

/** Combined data for the front page. */
export interface FrontPageData {
  featuredCandidates: CandidateListItem[];
  featuredParties: {
    party: Party;
    candidateCount: number;
    hasPartyRoast: boolean;
  }[];
  stats: {
    totalCandidates: number;
    totalParties: number;
    totalConstituencies: number;
    roastedCount: number;
    tenttiCount: number;
  };
}

/**
 * Get combined data for the front page.
 */
export async function getFrontPageData(): Promise<FrontPageData> {
  const content = await getAllContent();

  // Rank candidates for featured display
  const ranked = rankCandidatesForFrontPage(
    content.candidates,
    content.roastMap,
    content.transcriptMap,
  );

  const featuredCandidates: CandidateListItem[] = ranked.map(({ slug }) => {
    const candidate = content.candidates.find((c) => c.slug === slug)!;
    return {
      candidate,
      partyName:
        content.partyMap.get(candidate.partySlug)?.name ?? candidate.partySlug,
      constituencyName:
        content.constituencyMap.get(candidate.constituencySlug)?.name ??
        candidate.constituencySlug,
      hasRoast: content.roastMap.has(slug),
      hasTranscript: content.transcriptMap.has(slug),
    };
  });

  // Featured parties: parties that have party roasts, sorted by candidate count
  const featuredParties = content.parties
    .filter((party) => content.partyRoastMap.has(party.slug))
    .map((party) => ({
      party,
      candidateCount: content.candidatesByParty.get(party.slug)?.length ?? 0,
      hasPartyRoast: true,
    }))
    .sort((a, b) => b.candidateCount - a.candidateCount);

  const allCandidates = content.candidates;
  const stats = {
    totalCandidates: allCandidates.length,
    totalParties: content.parties.length,
    totalConstituencies: content.constituencies.length,
    roastedCount: allCandidates.filter((c) => content.roastMap.has(c.slug)).length,
    tenttiCount: allCandidates.filter((c) => content.transcriptMap.has(c.slug)).length,
  };

  return { featuredCandidates, featuredParties, stats };
}

// ─── Search Index Data ──────────────────────────────────────────────────────

/**
 * Build the search index from all loaded content.
 * Called at build time by the search page server component.
 */
export async function getSearchIndexData(): Promise<SearchIndex> {
  const content = await getAllContent();

  const roastSlugs = new Set(content.roastMap.keys());
  const transcriptSlugs = new Set(content.transcriptMap.keys());

  return buildSearchIndex(
    content.candidates,
    content.partyMap,
    content.constituencyMap,
    roastSlugs,
    transcriptSlugs,
  );
}
