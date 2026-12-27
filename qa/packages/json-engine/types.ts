import type { JsonValue } from '../contracts/index.ts';

export const JSON_TOOL_VERSION = '0.1.0';
export const DATA_BYTE_LIMIT = 2 * 1024 * 1024;
export const SCHEMA_BYTE_LIMIT = 256 * 1024;
export const JSON_DEPTH_LIMIT = 100;
export const FORMAT_OUTPUT_BYTE_LIMIT = 8 * 1024 * 1024;
export const JOB_TIMEOUT_MS = 5_000;
export const DIFF_ENTRY_LIMIT = 10_000;
export const DIFF_REPORT_BYTE_LIMIT = 8 * 1024 * 1024;
export const DIFF_CONFIG_BYTE_LIMIT = 64 * 1024;
export const NUMBER_NOTICE = '普通非整数采用 JavaScript Number 精度；大整数标识符请使用字符串。';

export interface JsonIssue {
  kind: 'syntax' | 'resource';
  code: string;
  message: string;
  offset: number;
  byteOffset: number;
  line: number;
  column: number;
}
export type ParseResult = { ok: true; value: JsonValue; bytes: number } | { ok: false; issue: JsonIssue };
export type SchemaDraft = '2020-12' | 'draft-07';
export type InputName = 'data' | 'schema' | 'left' | 'right';
export type IncompleteReason = 'canceled' | 'timeout' | 'resource' | 'internal' | 'private_reset';
export interface IncompleteResult {
  status: 'incomplete';
  reason: IncompleteReason;
  message: string;
  input?: InputName;
  issue?: JsonIssue;
}
export interface SyntaxResult {
  status: 'json_error';
  input: InputName;
  issue: JsonIssue;
}
export interface SchemaIssue {
  instancePath: string;
  schemaPath: string;
  keyword: string;
  message: string;
}
export type SchemaResult =
  | { status: 'valid'; draft: SchemaDraft; draftSource: 'declared' | 'selected'; message: string }
  | { status: 'invalid_data'; draft: SchemaDraft; draftSource: 'declared' | 'selected'; issue: SchemaIssue }
  | { status: 'invalid_schema'; message: string }
  | SyntaxResult
  | IncompleteResult;

export interface ArrayKeyRule { array: string; key: string }
export interface DiffOptions { ignore: string[]; arrayKey?: ArrayKeyRule }
export type DifferenceKind = 'added' | 'removed' | 'modified' | 'moved';
export interface Difference {
  kind: DifferenceKind;
  leftPath: string | null;
  rightPath: string | null;
  before?: JsonValue;
  after?: JsonValue;
}
export interface IgnoreMatch {
  pointer: string;
  leftPath: string | null;
  rightPath: string | null;
  leftCount: number;
  rightCount: number;
  key?: string | number;
  status: 'matched' | 'unhit';
}
export interface DiffReport {
  tool: { name: 'local'; version: string; engine: 'jsondiffpatch 0.7.7'; numberPrecision: string };
  conditions: DiffOptions;
  ignores: IgnoreMatch[];
  differences: Difference[];
  complete: boolean;
  outcome: 'identical' | 'equal_under_ignore' | 'changed' | 'incomplete';
}
export type DiffResult =
  | { status: 'identical' | 'equal_under_ignore' | 'changed'; report: DiffReport }
  | { status: 'config_error'; message: string }
  | SyntaxResult
  | (IncompleteResult & { report?: DiffReport });

export type FormatIndent = 0 | 2 | 4 | '\t';
export interface FormattedResult {
  status: 'formatted'; text: string; bytes: number; lines: number; indent: FormatIndent;
}
export type FormatResult = FormattedResult | SyntaxResult | IncompleteResult | { status: 'config_error'; message: string };

export type JsonTask =
  | { kind: 'format'; data: string; indent: FormatIndent }
  | { kind: 'schema'; data: string; schema: string; draft: SchemaDraft }
  | { kind: 'diff'; left: string; right: string; options: DiffOptions };
export type JsonTaskResult = SchemaResult | DiffResult | FormatResult;
export interface JsonWorkerRequest { jobId: number; task: JsonTask }
export interface JsonWorkerResponse { jobId: number; result: JsonTaskResult }
