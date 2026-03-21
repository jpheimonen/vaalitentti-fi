/**
 * AI personality configuration types.
 *
 * Defines the shape of a pluggable AI personality — the system prompt template,
 * tone parameters, grilling rules, and guardrails. This is the core extension
 * point for sister projects: swap the config file and the AI behaves differently.
 */

/** Tone/style parameters describing the AI's communication style. */
export interface ToneParameters {
  /** Overall style descriptor (e.g. "aggressive", "sarcastic", "formal"). */
  style: string;

  /** Formality level (e.g. "informal", "formal", "mixed"). */
  formality: string;

  /** How directly the AI confronts the candidate (e.g. "direct", "indirect"). */
  directness: string;

  /** Any additional tone descriptors, keyed by name. */
  [key: string]: string;
}

/** A single grilling rule that instructs the AI how to behave. */
export interface GrillingRule {
  /** Short identifier for the rule (e.g. "find-contradictions"). */
  id: string;

  /** Human-readable description of what the AI should do. */
  description: string;
}

/** A single guardrail that constrains what the AI must NOT do. */
export interface Guardrail {
  /** Short identifier for the guardrail (e.g. "no-personal-attacks"). */
  id: string;

  /** Human-readable description of the prohibition. */
  description: string;
}

/**
 * Complete AI personality configuration.
 *
 * Loaded from a YAML config file. The system prompt template supports
 * placeholders for candidate-specific context that the backend fills
 * in at runtime.
 */
export interface AIPersonalityConfig {
  /** Human-readable name for this personality (e.g. "Aggressive Political Griller"). */
  name: string;

  /** Short description of this personality's purpose. */
  description: string;

  /**
   * The foundational system prompt template.
   *
   * May contain placeholder markers like {{candidateName}}, {{vaalikoneAnswers}},
   * {{candidateMetadata}} that the backend replaces with real data at runtime.
   */
  systemPromptTemplate: string;

  /** Tone and style parameters. */
  tone: ToneParameters;

  /** Rules governing how the AI grills candidates. */
  grillingRules: GrillingRule[];

  /** Safety guardrails — explicit prohibitions on AI behavior. */
  guardrails: Guardrail[];
}
