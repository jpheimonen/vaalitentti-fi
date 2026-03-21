/**
 * Candidate YAML content loader.
 *
 * Loads and validates candidate YAML files into typed Candidate objects.
 */

import type { Candidate, SocialLinks, VaalikoneAnswer } from '../types/index.js';
import { readYamlFile, listYamlFiles } from './yaml-utils.js';
import {
  requireString,
  requireBoolean,
  requireArray,
  optionalString,
  optionalArray,
  optionalRecord,
  requireStringOrNumber,
} from './validation.js';
import { InvalidFieldTypeError } from './errors.js';

const ENTITY_TYPE = 'candidate';

/**
 * Validate a single VaalikoneAnswer object from parsed YAML.
 */
function validateVaalikoneAnswer(raw: unknown, index: number, filePath: string): VaalikoneAnswer {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    throw new InvalidFieldTypeError(
      filePath,
      `vaalikoneAnswers[${index}]`,
      'object',
      typeof raw,
      ENTITY_TYPE,
    );
  }

  const data = raw as Record<string, unknown>;

  return {
    questionText: requireString(
      data,
      'questionText',
      filePath,
      `${ENTITY_TYPE}.vaalikoneAnswers[${index}]`,
    ),
    answer: requireStringOrNumber(
      data,
      'answer',
      filePath,
      `${ENTITY_TYPE}.vaalikoneAnswers[${index}]`,
    ),
    justification: optionalString(
      data,
      'justification',
      filePath,
      `${ENTITY_TYPE}.vaalikoneAnswers[${index}]`,
    ),
  };
}

/**
 * Validate and coerce social links from parsed YAML.
 */
function validateSocialLinks(raw: Record<string, unknown>, filePath: string): SocialLinks {
  const result: SocialLinks = {};
  for (const [key, value] of Object.entries(raw)) {
    if (typeof value !== 'string') {
      throw new InvalidFieldTypeError(
        filePath,
        `socialLinks.${key}`,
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
 * Load a single candidate YAML file and validate it into a typed Candidate object.
 *
 * @param filePath - Path to the candidate YAML file.
 * @returns A validated Candidate object.
 * @throws {FileNotFoundError} If the file does not exist.
 * @throws {YamlSyntaxError} If the file is not valid YAML.
 * @throws {MissingFieldError} If a required field is missing.
 * @throws {InvalidFieldTypeError} If a field has the wrong type.
 */
export async function loadCandidate(filePath: string): Promise<Candidate> {
  const data = await readYamlFile(filePath);

  // Validate simple required fields first for better error reporting
  const firstName = requireString(data, 'firstName', filePath, ENTITY_TYPE);
  const lastName = requireString(data, 'lastName', filePath, ENTITY_TYPE);
  const slug = requireString(data, 'slug', filePath, ENTITY_TYPE);
  const partySlug = requireString(data, 'partySlug', filePath, ENTITY_TYPE);
  const constituencySlug = requireString(data, 'constituencySlug', filePath, ENTITY_TYPE);
  const incumbent = requireBoolean(data, 'incumbent', filePath, ENTITY_TYPE);

  // Validate complex fields
  const vaalikoneAnswersRaw = requireArray(data, 'vaalikoneAnswers', filePath, ENTITY_TYPE);
  const vaalikoneAnswers = vaalikoneAnswersRaw.map((item, index) =>
    validateVaalikoneAnswer(item, index, filePath),
  );

  // Optional fields
  const photoUrl = optionalString(data, 'photoUrl', filePath, ENTITY_TYPE);
  const campaignWebsite = optionalString(data, 'campaignWebsite', filePath, ENTITY_TYPE);
  const politicalHistory = optionalString(data, 'politicalHistory', filePath, ENTITY_TYPE);
  const votingRecord = optionalString(data, 'votingRecord', filePath, ENTITY_TYPE);

  const socialLinksRaw = optionalRecord(data, 'socialLinks', filePath, ENTITY_TYPE);
  const socialLinks = socialLinksRaw ? validateSocialLinks(socialLinksRaw, filePath) : undefined;

  const committeeMembershipsRaw = optionalArray(
    data,
    'committeeMemberships',
    filePath,
    ENTITY_TYPE,
  );
  let committeeMemberships: string[] | undefined;
  if (committeeMembershipsRaw) {
    committeeMemberships = committeeMembershipsRaw.map((item, index) => {
      if (typeof item !== 'string') {
        throw new InvalidFieldTypeError(
          filePath,
          `committeeMemberships[${index}]`,
          'string',
          typeof item,
          ENTITY_TYPE,
        );
      }
      return item;
    });
  }

  return {
    firstName,
    lastName,
    slug,
    photoUrl,
    partySlug,
    constituencySlug,
    incumbent,
    socialLinks,
    campaignWebsite,
    politicalHistory,
    committeeMemberships,
    votingRecord,
    vaalikoneAnswers,
  };
}

/**
 * Load all candidate YAML files from a directory and return typed Candidate objects.
 *
 * @param dirPath - Path to the directory containing candidate YAML files.
 * @returns Array of validated Candidate objects.
 */
export async function loadAllCandidates(dirPath: string): Promise<Candidate[]> {
  const files = await listYamlFiles(dirPath);
  const candidates = await Promise.all(files.map((file) => loadCandidate(file)));
  return candidates;
}
