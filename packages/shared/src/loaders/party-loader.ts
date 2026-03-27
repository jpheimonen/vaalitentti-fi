/**
 * Party YAML content loader.
 *
 * Loads and validates party YAML files into typed Party objects.
 */

import type { Party } from '../types/index.js';
import { readYamlFile, listYamlFiles } from './yaml-utils.js';
import { requireString, optionalRecord } from './validation.js';

const ENTITY_TYPE = 'party';

/**
 * Load a single party YAML file and validate it into a typed Party object.
 *
 * @param filePath - Path to the party YAML file.
 * @returns A validated Party object.
 * @throws {FileNotFoundError} If the file does not exist.
 * @throws {YamlSyntaxError} If the file is not valid YAML.
 * @throws {MissingFieldError} If a required field is missing.
 * @throws {InvalidFieldTypeError} If a field has the wrong type.
 */
export async function loadParty(filePath: string): Promise<Party> {
  const data = await readYamlFile(filePath);

  return {
    name: requireString(data, 'name', filePath, ENTITY_TYPE),
    abbreviation: requireString(data, 'abbreviation', filePath, ENTITY_TYPE),
    slug: requireString(data, 'slug', filePath, ENTITY_TYPE),
    metadata: optionalRecord(data, 'metadata', filePath, ENTITY_TYPE) as
      | Record<string, unknown>
      | undefined,
  };
}

/**
 * Load all party YAML files from a directory and return typed Party objects.
 *
 * @param dirPath - Path to the directory containing party YAML files.
 * @returns Array of validated Party objects.
 */
export async function loadAllParties(dirPath: string): Promise<Party[]> {
  const files = await listYamlFiles(dirPath);
  const parties = await Promise.all(files.map((file) => loadParty(file)));
  return parties;
}
