// @vaalitentti/shared
// Domain types, constants, and utilities shared across all packages.

// --- Domain types ---
export type {
  VaalikoneAnswer,
  Candidate,
  SocialLinks,
  Party,
  Constituency,
  Roast,
  PartyRoast,
  TenttiSession,
  FinalizationReason,
  ChatMessage,
  MessageRole,
  AuthContext,
  AuthProviderType,
} from './types/index.js';

// --- Constants ---
export {
  SESSION_STATES,
  SESSION_STATE_VALUES,
  type SessionState,
  SUPPORTED_LANGUAGES,
  DEFAULT_LANGUAGE,
  type SupportedLanguage,
  type LanguageDefinition,
} from './constants/index.js';

// --- Content loaders ---
export {
  // YAML utilities
  readYamlFile,
  listYamlFiles,
  // Entity loaders
  loadCandidate,
  loadAllCandidates,
  loadParty,
  loadAllParties,
  loadConstituency,
  loadAllConstituencies,
  loadRoast,
  loadAllRoasts,
  loadPartyRoast,
  loadAllPartyRoasts,
  // Cross-reference validation
  validateCrossReferences,
  type CrossReferenceInput,
  // Error types
  ContentError,
  FileNotFoundError,
  YamlSyntaxError,
  MissingFieldError,
  InvalidFieldTypeError,
  CrossReferenceError,
  type CrossReferenceIssue,
} from './loaders/index.js';
