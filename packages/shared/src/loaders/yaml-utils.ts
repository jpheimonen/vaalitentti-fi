/**
 * Low-level YAML file reading and parsing utilities.
 *
 * This is the foundation that all entity-specific loaders build on.
 * Handles file I/O errors and YAML syntax errors with clear, actionable messages.
 */

import { readFile, readdir, stat } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import yaml from 'js-yaml';
import { FileNotFoundError, YamlSyntaxError } from './errors.js';

/**
 * Read a YAML file from disk and parse it into a raw JavaScript object.
 *
 * @param filePath - Absolute or relative path to the YAML file.
 * @returns The parsed YAML content as a record.
 * @throws {FileNotFoundError} If the file does not exist.
 * @throws {YamlSyntaxError} If the file contains invalid YAML.
 */
export async function readYamlFile(filePath: string): Promise<Record<string, unknown>> {
  const absolutePath = resolve(filePath);

  let content: string;
  try {
    content = await readFile(absolutePath, 'utf-8');
  } catch (err: unknown) {
    if (err && typeof err === 'object' && 'code' in err && err.code === 'ENOENT') {
      throw new FileNotFoundError(absolutePath);
    }
    throw err;
  }

  let parsed: unknown;
  try {
    parsed = yaml.load(content);
  } catch (err: unknown) {
    throw new YamlSyntaxError(absolutePath, err);
  }

  if (parsed === null || parsed === undefined || typeof parsed !== 'object') {
    throw new YamlSyntaxError(
      absolutePath,
      'Expected a YAML mapping (object) but got a scalar or empty document',
    );
  }

  return parsed as Record<string, unknown>;
}

/**
 * List all YAML files (`.yml` or `.yaml`) in a directory.
 *
 * @param dirPath - Path to the directory to scan.
 * @returns Array of absolute file paths to YAML files, sorted alphabetically.
 * @throws If the directory does not exist or is not a directory.
 */
export async function listYamlFiles(dirPath: string): Promise<string[]> {
  const absoluteDir = resolve(dirPath);

  let dirStat;
  try {
    dirStat = await stat(absoluteDir);
  } catch {
    throw new Error(`Directory not found: ${absoluteDir}`);
  }

  if (!dirStat.isDirectory()) {
    throw new Error(`Not a directory: ${absoluteDir}`);
  }

  const entries = await readdir(absoluteDir);
  const yamlFiles = entries
    .filter((name) => name.endsWith('.yml') || name.endsWith('.yaml'))
    .sort()
    .map((name) => join(absoluteDir, name));

  return yamlFiles;
}
