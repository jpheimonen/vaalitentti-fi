/**
 * Content loaders — read YAML files and produce typed domain objects.
 *
 * Re-exports all entity loaders, validation utilities, and error types.
 */

// --- YAML utilities ---
export { readYamlFile, listYamlFiles } from './yaml-utils.js';

// --- Entity loaders ---
export { loadCandidate, loadAllCandidates } from './candidate-loader.js';
export { loadParty, loadAllParties } from './party-loader.js';
export { loadConstituency, loadAllConstituencies } from './constituency-loader.js';
export { loadRoast, loadAllRoasts, loadPartyRoast, loadAllPartyRoasts } from './roast-loader.js';

// --- Personality config loader ---
export {
  loadPersonalityConfig,
  resolvePersonalityConfig,
  DEFAULT_PERSONALITY_CONFIG_PATH,
} from './personality-loader.js';

// --- Cross-reference validation ---
export { validateCrossReferences, type CrossReferenceInput } from './cross-reference.js';

// --- Error types ---
export {
  ContentError,
  FileNotFoundError,
  YamlSyntaxError,
  MissingFieldError,
  InvalidFieldTypeError,
  CrossReferenceError,
  type CrossReferenceIssue,
} from './errors.js';
