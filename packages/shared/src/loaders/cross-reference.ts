/**
 * Cross-reference validation utility.
 *
 * Validates referential integrity across content files:
 * - Every candidate references a valid party and constituency
 * - Every roast references a valid candidate
 *
 * This is a standalone validation pass, not called by individual loaders.
 * It is used by the validation script (step 005) and the frontend build.
 */

import type { Candidate, Roast, Party, Constituency, PartyRoast } from '../types/index.js';
import { CrossReferenceError, type CrossReferenceIssue } from './errors.js';

/** Options for cross-reference validation. */
export interface CrossReferenceInput {
  candidates: Array<{ data: Candidate; filePath: string }>;
  parties: Array<{ data: Party; filePath: string }>;
  constituencies: Array<{ data: Constituency; filePath: string }>;
  roasts: Array<{ data: Roast; filePath: string }>;
  partyRoasts?: Array<{ data: PartyRoast; filePath: string }>;
}

/**
 * Validate cross-references across all content entities.
 *
 * Checks:
 * 1. Every candidate.partySlug matches an existing party.slug
 * 2. Every candidate.constituencySlug matches an existing constituency.slug
 * 3. Every roast.candidateSlug matches an existing candidate.slug
 * 4. Every partyRoast.partySlug matches an existing party.slug (if provided)
 *
 * @param input - All loaded content entities with their file paths.
 * @throws {CrossReferenceError} If any broken references are found.
 */
export function validateCrossReferences(input: CrossReferenceInput): void {
  const issues: CrossReferenceIssue[] = [];

  // Build lookup sets
  const partySlugs = new Set(input.parties.map((p) => p.data.slug));
  const constituencySlugs = new Set(input.constituencies.map((c) => c.data.slug));
  const candidateSlugs = new Set(input.candidates.map((c) => c.data.slug));

  // Check candidate → party references
  for (const { data: candidate, filePath } of input.candidates) {
    if (!partySlugs.has(candidate.partySlug)) {
      issues.push({
        filePath,
        sourceType: 'candidate',
        sourceSlug: candidate.slug,
        field: 'partySlug',
        referencedSlug: candidate.partySlug,
        targetType: 'party',
        message: `Candidate "${candidate.slug}" references party "${candidate.partySlug}" which does not exist (file: ${filePath})`,
      });
    }
  }

  // Check candidate → constituency references
  for (const { data: candidate, filePath } of input.candidates) {
    if (!constituencySlugs.has(candidate.constituencySlug)) {
      issues.push({
        filePath,
        sourceType: 'candidate',
        sourceSlug: candidate.slug,
        field: 'constituencySlug',
        referencedSlug: candidate.constituencySlug,
        targetType: 'constituency',
        message: `Candidate "${candidate.slug}" references constituency "${candidate.constituencySlug}" which does not exist (file: ${filePath})`,
      });
    }
  }

  // Check roast → candidate references
  for (const { data: roast, filePath } of input.roasts) {
    if (!candidateSlugs.has(roast.candidateSlug)) {
      issues.push({
        filePath,
        sourceType: 'roast',
        sourceSlug: roast.candidateSlug,
        field: 'candidateSlug',
        referencedSlug: roast.candidateSlug,
        targetType: 'candidate',
        message: `Roast references candidate "${roast.candidateSlug}" which does not exist (file: ${filePath})`,
      });
    }
  }

  // Check party roast → party references
  if (input.partyRoasts) {
    for (const { data: partyRoast, filePath } of input.partyRoasts) {
      if (!partySlugs.has(partyRoast.partySlug)) {
        issues.push({
          filePath,
          sourceType: 'party-roast',
          sourceSlug: partyRoast.partySlug,
          field: 'partySlug',
          referencedSlug: partyRoast.partySlug,
          targetType: 'party',
          message: `Party roast references party "${partyRoast.partySlug}" which does not exist (file: ${filePath})`,
        });
      }
    }
  }

  if (issues.length > 0) {
    throw new CrossReferenceError(issues);
  }
}
