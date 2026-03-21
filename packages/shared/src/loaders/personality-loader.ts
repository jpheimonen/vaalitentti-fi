/**
 * AI personality configuration loader.
 *
 * Loads and validates personality config files (YAML) into typed
 * AIPersonalityConfig objects. Follows the same read → parse → validate
 * pattern established by the entity loaders.
 *
 * The personality config is the core extension point for sister projects:
 * swap the config file and the AI behaves differently.
 */

import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stat } from 'node:fs/promises';
import type {
  AIPersonalityConfig,
  GrillingRule,
  Guardrail,
  ToneParameters,
} from '../types/index.js';
import { readYamlFile } from './yaml-utils.js';
import { MissingFieldError, InvalidFieldTypeError, FileNotFoundError } from './errors.js';
import { requireString, requireArray } from './validation.js';

const ENTITY_TYPE = 'personality-config';

/**
 * Expected placeholder markers that must appear in the system prompt template.
 * These are filled in by the backend at runtime with candidate-specific data.
 */
const REQUIRED_PLACEHOLDERS = [
  '{{candidateName}}',
  '{{vaalikoneAnswers}}',
  '{{candidateMetadata}}',
] as const;

/**
 * Path to the default personality config file that ships with the project.
 */
const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
export const DEFAULT_PERSONALITY_CONFIG_PATH = resolve(
  __dirname,
  '../../config/default-personality.yml',
);

/**
 * Validate the tone parameters section.
 */
function validateTone(
  data: Record<string, unknown>,
  filePath: string,
): ToneParameters {
  const toneRaw = data['tone'];
  if (toneRaw === undefined || toneRaw === null) {
    throw new MissingFieldError(filePath, 'tone', ENTITY_TYPE);
  }
  if (typeof toneRaw !== 'object' || Array.isArray(toneRaw)) {
    throw new InvalidFieldTypeError(filePath, 'tone', 'object', typeof toneRaw, ENTITY_TYPE);
  }

  const tone = toneRaw as Record<string, unknown>;

  // Require the three core tone fields
  const style = requireString(tone, 'style', filePath, ENTITY_TYPE);
  const formality = requireString(tone, 'formality', filePath, ENTITY_TYPE);
  const directness = requireString(tone, 'directness', filePath, ENTITY_TYPE);

  // Build result with core + any additional fields
  const result: ToneParameters = { style, formality, directness };
  for (const [key, value] of Object.entries(tone)) {
    if (key === 'style' || key === 'formality' || key === 'directness') continue;
    if (typeof value !== 'string') {
      throw new InvalidFieldTypeError(
        filePath,
        `tone.${key}`,
        'string',
        typeof value,
        ENTITY_TYPE,
      );
    }
    result[key] = value;
  }

  return result;
}

/**
 * Validate a single grilling rule object.
 */
function validateGrillingRule(
  raw: unknown,
  index: number,
  filePath: string,
): GrillingRule {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    throw new InvalidFieldTypeError(
      filePath,
      `grillingRules[${index}]`,
      'object',
      typeof raw,
      ENTITY_TYPE,
    );
  }

  const data = raw as Record<string, unknown>;
  return {
    id: requireString(data, 'id', filePath, `${ENTITY_TYPE}.grillingRules[${index}]`),
    description: requireString(
      data,
      'description',
      filePath,
      `${ENTITY_TYPE}.grillingRules[${index}]`,
    ),
  };
}

/**
 * Validate a single guardrail object.
 */
function validateGuardrail(
  raw: unknown,
  index: number,
  filePath: string,
): Guardrail {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    throw new InvalidFieldTypeError(
      filePath,
      `guardrails[${index}]`,
      'object',
      typeof raw,
      ENTITY_TYPE,
    );
  }

  const data = raw as Record<string, unknown>;
  return {
    id: requireString(data, 'id', filePath, `${ENTITY_TYPE}.guardrails[${index}]`),
    description: requireString(
      data,
      'description',
      filePath,
      `${ENTITY_TYPE}.guardrails[${index}]`,
    ),
  };
}

/**
 * Validate that the system prompt template contains all required placeholders.
 *
 * @throws {Error} If any required placeholder is missing from the template.
 */
function validatePromptTemplate(
  template: string,
  filePath: string,
): void {
  const missingPlaceholders = REQUIRED_PLACEHOLDERS.filter(
    (placeholder) => !template.includes(placeholder),
  );

  if (missingPlaceholders.length > 0) {
    throw new Error(
      `System prompt template in ${filePath} is missing required placeholder(s): ${missingPlaceholders.join(', ')}. ` +
        `The template must include all of: ${REQUIRED_PLACEHOLDERS.join(', ')}`,
    );
  }
}

/**
 * Load an AI personality configuration from a YAML file.
 *
 * Reads, parses, and validates the file into a typed AIPersonalityConfig object.
 * Validates that all required sections are present and that the system prompt
 * template contains the expected placeholder markers.
 *
 * @param filePath - Path to the personality config YAML file.
 * @returns A validated AIPersonalityConfig object.
 * @throws {FileNotFoundError} If the file does not exist.
 * @throws {YamlSyntaxError} If the file contains invalid YAML.
 * @throws {MissingFieldError} If a required section is missing.
 * @throws {InvalidFieldTypeError} If a section has the wrong type.
 * @throws {Error} If the prompt template is missing required placeholders.
 */
export async function loadPersonalityConfig(
  filePath: string,
): Promise<AIPersonalityConfig> {
  const data = await readYamlFile(filePath);

  const name = requireString(data, 'name', filePath, ENTITY_TYPE);
  const description = requireString(data, 'description', filePath, ENTITY_TYPE);
  const systemPromptTemplate = requireString(
    data,
    'systemPromptTemplate',
    filePath,
    ENTITY_TYPE,
  );

  // Validate prompt template has required placeholders
  validatePromptTemplate(systemPromptTemplate, filePath);

  // Validate tone parameters
  const tone = validateTone(data, filePath);

  // Validate grilling rules
  const grillingRulesRaw = requireArray(data, 'grillingRules', filePath, ENTITY_TYPE);
  const grillingRules = grillingRulesRaw.map((item, index) =>
    validateGrillingRule(item, index, filePath),
  );

  // Validate guardrails
  const guardrailsRaw = requireArray(data, 'guardrails', filePath, ENTITY_TYPE);
  const guardrails = guardrailsRaw.map((item, index) =>
    validateGuardrail(item, index, filePath),
  );

  return {
    name,
    description,
    systemPromptTemplate,
    tone,
    grillingRules,
    guardrails,
  };
}

/**
 * Resolve which personality config to use.
 *
 * Checks for an override config path and falls back to the default config
 * if no override is provided. This is the hook point for sister projects:
 * set the override path (via VAALITENTTI_PERSONALITY_CONFIG env var or
 * explicit parameter) and the AI behaves differently.
 *
 * @param overridePath - Optional explicit path to a personality config file.
 *   If not provided, checks the VAALITENTTI_PERSONALITY_CONFIG environment variable.
 *   If neither is set, falls back to the default config.
 * @returns A validated AIPersonalityConfig object.
 * @throws {FileNotFoundError} If an override path is specified but the file does not exist.
 */
export async function resolvePersonalityConfig(
  overridePath?: string,
): Promise<AIPersonalityConfig> {
  const configPath = overridePath ?? process.env.VAALITENTTI_PERSONALITY_CONFIG;

  if (configPath) {
    // Override path was explicitly provided — it MUST exist
    const absolutePath = resolve(configPath);
    try {
      await stat(absolutePath);
    } catch {
      throw new FileNotFoundError(absolutePath);
    }
    return loadPersonalityConfig(absolutePath);
  }

  // No override — use the default config
  return loadPersonalityConfig(DEFAULT_PERSONALITY_CONFIG_PATH);
}
