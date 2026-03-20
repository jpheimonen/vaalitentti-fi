/**
 * Generic validation utilities for parsed YAML content.
 *
 * Provides a builder-style API for validating that raw parsed objects
 * match the expected shape of domain types. Produces clear, actionable
 * error messages pointing to the exact file and field.
 */

import { InvalidFieldTypeError, MissingFieldError } from './errors.js';

/**
 * Assert that a required string field exists and is a string.
 */
export function requireString(
  data: Record<string, unknown>,
  field: string,
  filePath: string,
  entityType: string,
): string {
  const value = data[field];
  if (value === undefined || value === null) {
    throw new MissingFieldError(filePath, field, entityType);
  }
  if (typeof value !== 'string') {
    throw new InvalidFieldTypeError(filePath, field, 'string', typeof value, entityType);
  }
  return value;
}

/**
 * Assert that a required boolean field exists and is a boolean.
 */
export function requireBoolean(
  data: Record<string, unknown>,
  field: string,
  filePath: string,
  entityType: string,
): boolean {
  const value = data[field];
  if (value === undefined || value === null) {
    throw new MissingFieldError(filePath, field, entityType);
  }
  if (typeof value !== 'boolean') {
    throw new InvalidFieldTypeError(filePath, field, 'boolean', typeof value, entityType);
  }
  return value;
}

/**
 * Assert that a required number field exists and is a number.
 */
export function requireNumber(
  data: Record<string, unknown>,
  field: string,
  filePath: string,
  entityType: string,
): number {
  const value = data[field];
  if (value === undefined || value === null) {
    throw new MissingFieldError(filePath, field, entityType);
  }
  if (typeof value !== 'number') {
    throw new InvalidFieldTypeError(filePath, field, 'number', typeof value, entityType);
  }
  return value;
}

/**
 * Assert that a required array field exists and is an array.
 */
export function requireArray(
  data: Record<string, unknown>,
  field: string,
  filePath: string,
  entityType: string,
): unknown[] {
  const value = data[field];
  if (value === undefined || value === null) {
    throw new MissingFieldError(filePath, field, entityType);
  }
  if (!Array.isArray(value)) {
    throw new InvalidFieldTypeError(filePath, field, 'array', typeof value, entityType);
  }
  return value;
}

/**
 * Read an optional string field. Returns undefined if not present.
 * Throws if present but not a string.
 */
export function optionalString(
  data: Record<string, unknown>,
  field: string,
  filePath: string,
  entityType: string,
): string | undefined {
  const value = data[field];
  if (value === undefined || value === null) {
    return undefined;
  }
  if (typeof value !== 'string') {
    throw new InvalidFieldTypeError(filePath, field, 'string', typeof value, entityType);
  }
  return value;
}

/**
 * Read an optional number field. Returns undefined if not present.
 * Throws if present but not a number.
 */
export function optionalNumber(
  data: Record<string, unknown>,
  field: string,
  filePath: string,
  entityType: string,
): number | undefined {
  const value = data[field];
  if (value === undefined || value === null) {
    return undefined;
  }
  if (typeof value !== 'number') {
    throw new InvalidFieldTypeError(filePath, field, 'number', typeof value, entityType);
  }
  return value;
}

/**
 * Read an optional array field. Returns undefined if not present.
 * Throws if present but not an array.
 */
export function optionalArray(
  data: Record<string, unknown>,
  field: string,
  filePath: string,
  entityType: string,
): unknown[] | undefined {
  const value = data[field];
  if (value === undefined || value === null) {
    return undefined;
  }
  if (!Array.isArray(value)) {
    throw new InvalidFieldTypeError(filePath, field, 'array', typeof value, entityType);
  }
  return value;
}

/**
 * Read an optional object (record) field. Returns undefined if not present.
 * Throws if present but not an object.
 */
export function optionalRecord(
  data: Record<string, unknown>,
  field: string,
  filePath: string,
  entityType: string,
): Record<string, unknown> | undefined {
  const value = data[field];
  if (value === undefined || value === null) {
    return undefined;
  }
  if (typeof value !== 'object' || Array.isArray(value)) {
    throw new InvalidFieldTypeError(filePath, field, 'object', typeof value, entityType);
  }
  return value as Record<string, unknown>;
}

/**
 * Assert a value is a string or number (for VaalikoneAnswer.answer).
 */
export function requireStringOrNumber(
  data: Record<string, unknown>,
  field: string,
  filePath: string,
  entityType: string,
): string | number {
  const value = data[field];
  if (value === undefined || value === null) {
    throw new MissingFieldError(filePath, field, entityType);
  }
  if (typeof value !== 'string' && typeof value !== 'number') {
    throw new InvalidFieldTypeError(
      filePath,
      field,
      'string | number',
      typeof value,
      entityType,
    );
  }
  return value;
}
