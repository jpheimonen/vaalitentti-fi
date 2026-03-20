/**
 * Roast YAML content loader.
 *
 * Loads and validates roast YAML files into typed Roast objects.
 * Also handles PartyRoast loading.
 */

import type { Roast, PartyRoast } from '../types/index.js';
import { readYamlFile, listYamlFiles } from './yaml-utils.js';
import { requireString, optionalNumber } from './validation.js';

const ROAST_ENTITY_TYPE = 'roast';
const PARTY_ROAST_ENTITY_TYPE = 'party-roast';

/**
 * Load a single roast YAML file and validate it into a typed Roast object.
 *
 * @param filePath - Path to the roast YAML file.
 * @returns A validated Roast object.
 * @throws {FileNotFoundError} If the file does not exist.
 * @throws {YamlSyntaxError} If the file is not valid YAML.
 * @throws {MissingFieldError} If a required field is missing.
 * @throws {InvalidFieldTypeError} If a field has the wrong type.
 */
export async function loadRoast(filePath: string): Promise<Roast> {
  const data = await readYamlFile(filePath);

  return {
    candidateSlug: requireString(data, 'candidateSlug', filePath, ROAST_ENTITY_TYPE),
    content: requireString(data, 'content', filePath, ROAST_ENTITY_TYPE),
    generatedAt: requireString(data, 'generatedAt', filePath, ROAST_ENTITY_TYPE),
    modelId: requireString(data, 'modelId', filePath, ROAST_ENTITY_TYPE),
    spiciness: optionalNumber(data, 'spiciness', filePath, ROAST_ENTITY_TYPE),
  };
}

/**
 * Load all roast YAML files from a directory and return typed Roast objects.
 *
 * @param dirPath - Path to the directory containing roast YAML files.
 * @returns Array of validated Roast objects.
 */
export async function loadAllRoasts(dirPath: string): Promise<Roast[]> {
  const files = await listYamlFiles(dirPath);
  const roasts = await Promise.all(files.map((file) => loadRoast(file)));
  return roasts;
}

/**
 * Load a single party roast YAML file and validate it into a typed PartyRoast object.
 *
 * @param filePath - Path to the party roast YAML file.
 * @returns A validated PartyRoast object.
 */
export async function loadPartyRoast(filePath: string): Promise<PartyRoast> {
  const data = await readYamlFile(filePath);

  return {
    partySlug: requireString(data, 'partySlug', filePath, PARTY_ROAST_ENTITY_TYPE),
    content: requireString(data, 'content', filePath, PARTY_ROAST_ENTITY_TYPE),
    generatedAt: requireString(data, 'generatedAt', filePath, PARTY_ROAST_ENTITY_TYPE),
    modelId: requireString(data, 'modelId', filePath, PARTY_ROAST_ENTITY_TYPE),
  };
}

/**
 * Load all party roast YAML files from a directory and return typed PartyRoast objects.
 *
 * @param dirPath - Path to the directory containing party roast YAML files.
 * @returns Array of validated PartyRoast objects.
 */
export async function loadAllPartyRoasts(dirPath: string): Promise<PartyRoast[]> {
  const files = await listYamlFiles(dirPath);
  const roasts = await Promise.all(files.map((file) => loadPartyRoast(file)));
  return roasts;
}
