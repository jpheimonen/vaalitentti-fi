/**
 * Constituency YAML content loader.
 *
 * Loads and validates constituency YAML files into typed Constituency objects.
 */

import type { Constituency } from '../types/index.js';
import { readYamlFile, listYamlFiles } from './yaml-utils.js';
import { requireString, optionalString } from './validation.js';

const ENTITY_TYPE = 'constituency';

/**
 * Load a single constituency YAML file and validate it into a typed Constituency object.
 *
 * @param filePath - Path to the constituency YAML file.
 * @returns A validated Constituency object.
 * @throws {FileNotFoundError} If the file does not exist.
 * @throws {YamlSyntaxError} If the file is not valid YAML.
 * @throws {MissingFieldError} If a required field is missing.
 * @throws {InvalidFieldTypeError} If a field has the wrong type.
 */
export async function loadConstituency(filePath: string): Promise<Constituency> {
  const data = await readYamlFile(filePath);

  return {
    name: requireString(data, 'name', filePath, ENTITY_TYPE),
    slug: requireString(data, 'slug', filePath, ENTITY_TYPE),
    region: optionalString(data, 'region', filePath, ENTITY_TYPE),
  };
}

/**
 * Load all constituency YAML files from a directory and return typed Constituency objects.
 *
 * @param dirPath - Path to the directory containing constituency YAML files.
 * @returns Array of validated Constituency objects.
 */
export async function loadAllConstituencies(dirPath: string): Promise<Constituency[]> {
  const files = await listYamlFiles(dirPath);
  const constituencies = await Promise.all(files.map((file) => loadConstituency(file)));
  return constituencies;
}
