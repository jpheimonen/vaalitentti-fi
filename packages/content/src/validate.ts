/**
 * Content validation script.
 *
 * Loads all YAML content files using the shared package's loaders,
 * runs cross-reference validation, and reports any errors.
 *
 * Exit codes:
 *   0 — all content is valid
 *   1 — validation errors found
 */

import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  listYamlFiles,
  loadCandidate,
  loadParty,
  loadConstituency,
  loadRoast,
  loadPartyRoast,
  validateCrossReferences,
  ContentError,
  CrossReferenceError,
  type CrossReferenceInput,
} from '@vaalitentti/shared';
import type { Candidate, Party, Constituency, Roast, PartyRoast } from '@vaalitentti/shared';

const __dirname = dirname(fileURLToPath(import.meta.url));
const DATA_DIR = resolve(__dirname, '..', 'data');

const CANDIDATES_DIR = resolve(DATA_DIR, 'candidates');
const PARTIES_DIR = resolve(DATA_DIR, 'parties');
const CONSTITUENCIES_DIR = resolve(DATA_DIR, 'constituencies');
const ROASTS_DIR = resolve(DATA_DIR, 'roasts');
const PARTY_ROASTS_DIR = resolve(DATA_DIR, 'party-roasts');

interface LoadResult<T> {
  data: T;
  filePath: string;
}

interface LoadAllResult<T> {
  results: LoadResult<T>[];
  errors: string[];
}

/**
 * Load all entities from a directory, collecting per-file errors instead of
 * aborting on the first failure so that every broken file is reported in one run.
 *
 * @param dirPath - Directory containing YAML files.
 * @param loader - Entity-specific loader function.
 * @param optional - If true, silently return empty when directory is missing.
 */
async function loadAllWithPaths<T>(
  dirPath: string,
  loader: (filePath: string) => Promise<T>,
  optional = false,
): Promise<LoadAllResult<T>> {
  let files: string[];
  try {
    files = await listYamlFiles(dirPath);
  } catch (err) {
    if (optional) {
      return { results: [], errors: [] };
    }
    const message = err instanceof ContentError ? err.message : String(err);
    return { results: [], errors: [message] };
  }

  const results: LoadResult<T>[] = [];
  const errors: string[] = [];
  for (const filePath of files) {
    try {
      const data = await loader(filePath);
      results.push({ data, filePath });
    } catch (err) {
      const message = err instanceof ContentError ? err.message : String(err);
      errors.push(`${filePath}: ${message}`);
    }
  }
  return { results, errors };
}

/**
 * Helper to run a loading phase: logs progress, collects errors, and returns
 * the successfully loaded results.
 */
async function loadPhase<T>(
  label: string,
  dirPath: string,
  loader: (filePath: string) => Promise<T>,
  errors: string[],
  optional = false,
): Promise<LoadResult<T>[]> {
  console.log(`📂 Loading ${label}...`);
  const { results, errors: loadErrors } = await loadAllWithPaths(dirPath, loader, optional);
  if (loadErrors.length > 0) {
    errors.push(...loadErrors);
    console.log(`   ❌ ${loadErrors.length} error(s) loading ${label}`);
  }
  if (results.length > 0) {
    console.log(`   ✅ ${results.length} ${label} loaded`);
  }
  return results;
}

async function main(): Promise<void> {
  console.log('🔍 Validating content files...\n');

  const errors: string[] = [];

  // Phase 1: Load and validate individual files
  const constituencyResults = await loadPhase('constituencies', CONSTITUENCIES_DIR, loadConstituency, errors);
  const partyResults = await loadPhase('parties', PARTIES_DIR, loadParty, errors);
  const candidateResults = await loadPhase('candidates', CANDIDATES_DIR, loadCandidate, errors);
  const roastResults = await loadPhase('roasts', ROASTS_DIR, loadRoast, errors);
  const partyRoastResults = await loadPhase('party roasts', PARTY_ROASTS_DIR, loadPartyRoast, errors, true);

  // Phase 2: Cross-reference validation
  if (errors.length === 0) {
    console.log('\n🔗 Validating cross-references...');
    try {
      const input: CrossReferenceInput = {
        candidates: candidateResults,
        parties: partyResults,
        constituencies: constituencyResults,
        roasts: roastResults,
        partyRoasts: partyRoastResults,
      };
      validateCrossReferences(input);
      console.log('   ✅ All cross-references valid');
    } catch (err) {
      if (err instanceof CrossReferenceError) {
        for (const issue of err.issues) {
          errors.push(issue.message);
        }
        console.log(`   ❌ ${err.issues.length} cross-reference error(s) found`);
      } else {
        errors.push(`Cross-reference validation failed: ${String(err)}`);
        console.log('   ❌ Cross-reference validation failed');
      }
    }
  } else {
    console.log('\n⏭️  Skipping cross-reference validation due to loading errors');
  }

  // Phase 3: Report results
  console.log('\n' + '='.repeat(60));

  if (errors.length > 0) {
    console.log(`\n❌ Validation failed with ${errors.length} error(s):\n`);
    for (const error of errors) {
      console.log(`  • ${error}`);
    }
    console.log('');
    process.exit(1);
  }

  console.log('\n✅ All content files are valid!');
  console.log(`\n  Constituencies: ${constituencyResults.length}`);
  console.log(`  Parties:        ${partyResults.length}`);
  console.log(`  Candidates:     ${candidateResults.length}`);
  console.log(`  Roasts:         ${roastResults.length}`);
  console.log(`  Party roasts:   ${partyRoastResults.length}`);
  console.log('');
  process.exit(0);
}

main().catch((err) => {
  console.error('\n💥 Unexpected error during validation:\n');
  console.error(err);
  process.exit(1);
});
