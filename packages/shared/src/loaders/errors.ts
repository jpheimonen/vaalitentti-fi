/**
 * Custom error types for YAML content loading and validation.
 *
 * All errors include file path context and human-readable descriptions
 * so that content authors can quickly fix issues.
 */

/** Base class for all content loading errors. */
export class ContentError extends Error {
  constructor(
    message: string,
    public readonly filePath: string,
  ) {
    super(message);
    this.name = 'ContentError';
  }
}

/** Thrown when a YAML file cannot be found at the specified path. */
export class FileNotFoundError extends ContentError {
  constructor(filePath: string) {
    super(`File not found: ${filePath}`, filePath);
    this.name = 'FileNotFoundError';
  }
}

/** Thrown when a YAML file contains invalid syntax. */
export class YamlSyntaxError extends ContentError {
  constructor(
    filePath: string,
    public readonly originalError: unknown,
  ) {
    super(`Invalid YAML syntax in ${filePath}: ${String(originalError)}`, filePath);
    this.name = 'YamlSyntaxError';
  }
}

/** Thrown when a required field is missing from a content file. */
export class MissingFieldError extends ContentError {
  constructor(
    filePath: string,
    public readonly fieldName: string,
    public readonly entityType: string,
  ) {
    super(
      `Missing required field "${fieldName}" in ${entityType} file: ${filePath}`,
      filePath,
    );
    this.name = 'MissingFieldError';
  }
}

/** Thrown when a field has an unexpected type. */
export class InvalidFieldTypeError extends ContentError {
  constructor(
    filePath: string,
    public readonly fieldName: string,
    public readonly expectedType: string,
    public readonly actualType: string,
    public readonly entityType: string,
  ) {
    super(
      `Invalid type for field "${fieldName}" in ${entityType} file ${filePath}: expected ${expectedType}, got ${actualType}`,
      filePath,
    );
    this.name = 'InvalidFieldTypeError';
  }
}

/** A single cross-reference validation error. */
export interface CrossReferenceIssue {
  /** The file path containing the broken reference. */
  filePath: string;
  /** The entity type that contains the reference (e.g. "candidate"). */
  sourceType: string;
  /** The slug of the source entity. */
  sourceSlug: string;
  /** The field name containing the broken reference. */
  field: string;
  /** The referenced slug that could not be found. */
  referencedSlug: string;
  /** The entity type being referenced (e.g. "party"). */
  targetType: string;
  /** Human-readable description of the issue. */
  message: string;
}

/** Thrown when cross-reference validation fails. */
export class CrossReferenceError extends Error {
  constructor(public readonly issues: CrossReferenceIssue[]) {
    const summary = issues
      .map((i) => `  - ${i.message}`)
      .join('\n');
    super(`Cross-reference validation failed with ${issues.length} issue(s):\n${summary}`);
    this.name = 'CrossReferenceError';
  }
}
