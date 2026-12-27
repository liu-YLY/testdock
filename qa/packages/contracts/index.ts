/** JSON data only. Raw request bytes and decoded text have separate DTOs below. */
export type JsonValue =
  | null
  | boolean
  | number
  | string
  | JsonValue[]
  | { [key: string]: JsonValue };

export type Verifier = 'none' | 'tm-timestamp-sha256-v1';
export type VerificationMode = 'observe' | 'enforce';
export type VerificationStatus =
  | 'not_enabled'
  | 'passed'
  | 'missing_headers'
  | 'invalid_format'
  | 'mismatch'
  | 'config_error'
  | 'verification_error';

/** All *At fields below are Unix epoch milliseconds, never ISO date strings. */
export interface Inbox {
  id: string;
  name: string;
  enabled: boolean;
  verifier: Verifier;
  verificationMode: VerificationMode;
  createdAt: number;
  updatedAt: number;
  requestCount: number;
  /** Physical retained content, including expired rows pending cleanup. */
  retainedBytes?: number;
}

/** Receipt-time evidence. keyVersion is an identifier, never the secret value. */
export interface VerificationResult {
  verifier: Verifier;
  mode: VerificationMode;
  status: VerificationStatus;
  templateVersion: string;
  keyVersion: string | null;
  checkedAt: number;
  /** Exact Timestamp header value, without trim or numeric conversion. */
  timestamp: string | null;
  message: string;
}

export interface RequestSummary {
  id: string;
  inboxId: string;
  sequence: number;
  receivedAt: number;
  expiresAt: number;
  method: string;
  path: string;
  contentType: string | null;
  bodySizeBytes: number;
  responseStatus: number;
  verification: VerificationResult;
}

/** Lists preserve duplicate query/header names when the runtime exposes them. */
export interface NameValueEntry {
  name: string;
  value: string;
  redacted?: true;
}

export interface RawBody {
  encoding: 'base64';
  data: string;
}

/** null means the complete original bytes could not be decoded as UTF-8. */
export interface DecodedBody {
  encoding: 'utf-8';
  text: string;
}

/** A valid JSON null remains distinguishable from an unparsed request. */
export type ParsedBody =
  | { status: 'json'; value: JsonValue }
  | { status: 'not_json'; reason: string }
  | { status: 'not_attempted'; reason: string };

export interface RequestDetail extends RequestSummary {
  headers: NameValueEntry[];
  query: NameValueEntry[];
  rawBody: RawBody;
  decodedBody: DecodedBody | null;
  parsedBody: ParsedBody;
}

/** Serializable public error. It never carries credentials or request content. */
export interface ApiError {
  code: string;
  message: string;
  requestId: string;
}

export interface ApiErrorResponse {
  error: ApiError;
}

export interface InboxInput {
  name: string;
  enabled?: boolean;
  verifier?: Verifier;
  verificationMode?: VerificationMode;
}

export interface InboxListResponse { inboxes: Inbox[] }
export interface InboxResponse { inbox: Inbox }
export interface RequestDetailResponse { request: RequestDetail }
export interface RequestListResponse {
  requests: RequestSummary[];
  page: {
    limit: number;
    order: 'asc' | 'desc';
    hasMore: boolean;
    nextBefore: number | null;
    nextAfter: number;
  };
}
export interface ClearResponse {
  /** Continuations send ?clearId=...; fence is informational and server-stored. */
  clearId: string;
  fence: number;
  deleted: number;
  remaining: number;
  done: boolean;
}
export interface CleanupResponse { deleted: number; remaining: number }
export interface HooksStatusResponse {
  version: '1';
  now: number;
  management: { configured: true };
  verification: { tmSecretConfigured: boolean; keyVersion: string | null; templateVersion: string };
  usage: { requestCount: number; retainedBytes: number };
  pendingCleanup: { requestCount: number };
  limits: {
    maxInboxes: number;
    bodyBytes: number;
    metadataBytes: number;
    configBodyBytes: number;
    retentionDays: number;
    perInboxRequests: number;
    globalRequests: number;
    globalRetainedBytes: number;
    clearBatch: number;
    cleanupBatch: number;
    defaultPageSize: number;
    maxPageSize: number;
  };
}

/** Text stays in browser memory. It is never an URL or persistent-storage value. */
export interface ToolHandoff {
  target: 'schema' | 'diff';
  source: 'fixtures' | 'webhook';
  left: string;
  right?: string;
  schema?: string;
  private: boolean;
  label: string;
}
