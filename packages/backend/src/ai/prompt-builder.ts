/**
 * System prompt construction for tentti sessions.
 *
 * Combines the AI personality config with candidate-specific data to produce
 * the complete system prompt. The construction is deterministic — same inputs
 * always produce the same output, making it straightforward to test.
 */

import type {
  AIPersonalityConfig,
  Candidate,
  SupportedLanguage,
  GrillingRule,
  Guardrail,
} from '@vaalitentti/shared';
import { SUPPORTED_LANGUAGES } from '@vaalitentti/shared';

/**
 * Context needed to build a system prompt for a tentti session.
 */
export interface PromptContext {
  /** The resolved AI personality configuration. */
  personality: AIPersonalityConfig;

  /** The candidate being grilled. */
  candidate: Candidate;

  /** The language chosen for this session. */
  language: SupportedLanguage;

  /** Whether this is the opening message (true) or a follow-up (false). */
  isOpening: boolean;
}

/**
 * Build the complete system prompt for a tentti session.
 *
 * Replaces all template placeholders in the personality config's system prompt
 * template with concrete candidate data, grilling rules, guardrails, and
 * language instructions.
 *
 * Deterministic: same inputs → same output.
 */
export function buildSystemPrompt(context: PromptContext): string {
  const { personality, candidate, language, isOpening } = context;

  let prompt = personality.systemPromptTemplate;

  // Replace candidate identity placeholders
  prompt = prompt.replace(
    /\{\{candidateName\}\}/g,
    `${candidate.firstName} ${candidate.lastName}`,
  );
  prompt = prompt.replace(
    /\{\{partyName\}\}/g,
    candidate.partySlug,
  );
  prompt = prompt.replace(
    /\{\{constituencyName\}\}/g,
    candidate.constituencySlug,
  );

  // Replace vaalikone answers placeholder
  prompt = prompt.replace(
    /\{\{vaalikoneAnswers\}\}/g,
    formatVaalikoneAnswers(candidate),
  );

  // Replace candidate metadata placeholder
  prompt = prompt.replace(
    /\{\{candidateMetadata\}\}/g,
    formatCandidateMetadata(candidate),
  );

  // Replace grilling rules placeholder
  prompt = prompt.replace(
    /\{\{grillingRules\}\}/g,
    formatGrillingRules(personality.grillingRules),
  );

  // Replace guardrails placeholder
  prompt = prompt.replace(
    /\{\{guardrails\}\}/g,
    formatGuardrails(personality.guardrails),
  );

  // Replace language placeholder
  const languageDef = SUPPORTED_LANGUAGES[language];
  prompt = prompt.replace(
    /\{\{language\}\}/g,
    languageDef.englishName,
  );

  // Append opening-specific instructions
  if (isOpening) {
    prompt += '\n\n' + getOpeningInstruction();
  }

  return prompt;
}

/**
 * Format a candidate's vaalikone answers into a readable text block.
 */
function formatVaalikoneAnswers(candidate: Candidate): string {
  if (!candidate.vaalikoneAnswers || candidate.vaalikoneAnswers.length === 0) {
    return 'No vaalikone answers available for this candidate.';
  }

  return candidate.vaalikoneAnswers
    .map((answer, index) => {
      let entry = `${index + 1}. Question: "${answer.questionText}"\n   Answer: ${answer.answer}`;
      if (answer.justification) {
        entry += `\n   Justification: "${answer.justification}"`;
      }
      return entry;
    })
    .join('\n\n');
}

/**
 * Format candidate metadata into a readable text block.
 *
 * Includes all available optional metadata: incumbent status, political history,
 * committee memberships, voting record, campaign website, and social links.
 */
function formatCandidateMetadata(candidate: Candidate): string {
  const parts: string[] = [];

  parts.push(`Name: ${candidate.firstName} ${candidate.lastName}`);
  parts.push(`Party: ${candidate.partySlug}`);
  parts.push(`Constituency: ${candidate.constituencySlug}`);
  parts.push(`Incumbent: ${candidate.incumbent ? 'Yes' : 'No'}`);

  if (candidate.politicalHistory) {
    parts.push(`Political history: ${candidate.politicalHistory}`);
  }

  if (candidate.committeeMemberships && candidate.committeeMemberships.length > 0) {
    parts.push(`Committee memberships: ${candidate.committeeMemberships.join(', ')}`);
  }

  if (candidate.votingRecord) {
    parts.push(`Voting record: ${candidate.votingRecord}`);
  }

  if (candidate.campaignWebsite) {
    parts.push(`Campaign website: ${candidate.campaignWebsite}`);
  }

  if (candidate.socialLinks) {
    const links = Object.entries(candidate.socialLinks)
      .map(([platform, url]) => `${platform}: ${url}`)
      .join(', ');
    parts.push(`Social media: ${links}`);
  }

  return parts.join('\n');
}

/**
 * Format grilling rules into a numbered list.
 */
function formatGrillingRules(rules: GrillingRule[]): string {
  return rules
    .map((rule, index) => `${index + 1}. [${rule.id}] ${rule.description}`)
    .join('\n');
}

/**
 * Format guardrails into a numbered list.
 */
function formatGuardrails(guardrails: Guardrail[]): string {
  return guardrails
    .map((guardrail, index) => `${index + 1}. [${guardrail.id}] ${guardrail.description}`)
    .join('\n');
}

/**
 * Get the opening instruction to append to the system prompt for the first message.
 */
function getOpeningInstruction(): string {
  return (
    'OPENING INSTRUCTION: This is the very beginning of the interview. ' +
    'Introduce yourself briefly and immediately ask a strong opening question ' +
    'based on the candidate\'s most notable, controversial, or contradictory ' +
    'vaalikone position. Do not ask a generic question — pick something specific ' +
    'from their answers that would put them on the defensive right away.'
  );
}
