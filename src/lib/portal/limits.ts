export const PORTAL_LIMITS = {
  MAX_FILE_SIZE_BYTES: 4 * 1024 * 1024, // 4 MB
  MAX_FILE_SIZE_LABEL: '4 MB',
  MAX_FILENAME_LENGTH: 80,
  MAX_URL_LENGTH: 500,
  MAX_TITLE_LENGTH: 160,
  MAX_NOTES_LENGTH: 2000,
  MAX_BODY_LENGTH: 8000,
  MAX_FEEDBACK_LENGTH: 2000,
  MAX_PAYMENT_AMOUNT_NGN: 10_000_000,
  MAX_PAYMENT_NOTE_LENGTH: 300,
  VALID_PAYMENT_STATUSES: ['unpaid', 'partial', 'paid', 'scholarship'] as readonly string[],
  ALLOWED_EXTENSIONS: [
    '.pdf',
    '.zip',
    '.png',
    '.jpg',
    '.jpeg',
    '.webp',
    '.md',
    '.txt',
    '.docx',
  ] as readonly string[],
  ALLOWED_MIME_TYPES: [
    'application/pdf',
    'application/zip',
    'application/x-zip-compressed',
    'image/png',
    'image/jpeg',
    'image/webp',
    'text/markdown',
    'text/plain',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  ] as readonly string[],
  BLANK_MIME_SAFE_EXTENSIONS: ['.md', '.txt', '.zip'] as readonly string[],
  STORAGE_BUCKET: 'portal-submissions',
} as const;

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function extractExtension(rawName: string): string {
  const base = rawName.split(/[\\/]/).pop() || '';
  const lastDot = base.lastIndexOf('.');
  if (lastDot <= 0 || lastDot === base.length - 1) return '';
  return base.slice(lastDot).toLowerCase();
}

export function sanitizeFilename(rawName: string): string {
  const base = (rawName || '').split(/[\\/]/).pop() || 'upload';
  const ext = extractExtension(base);
  const stemRaw = ext ? base.slice(0, -ext.length) : base;
  const cleanedStem = stemRaw
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^[-_]+|[-_]+$/g, '');

  const safeStem = cleanedStem || 'submission';
  const maxStemLen = Math.max(8, PORTAL_LIMITS.MAX_FILENAME_LENGTH - ext.length);
  const truncatedStem = safeStem.slice(0, maxStemLen).replace(/[-_]+$/g, '') || 'submission';
  return `${truncatedStem}${ext}`;
}

export interface FileValidationResult {
  ok: boolean;
  error?: string;
  sanitizedName?: string;
  normalizedMime?: string;
}

export function validateUploadFile(file: {
  name: string;
  size: number;
  type?: string;
}): FileValidationResult {
  if (!file || !file.name) {
    return { ok: false, error: 'Missing attachment filename.' };
  }

  if (!Number.isFinite(file.size) || file.size <= 0) {
    return { ok: false, error: 'Attachment file cannot be empty.' };
  }

  if (file.size > PORTAL_LIMITS.MAX_FILE_SIZE_BYTES) {
    return {
      ok: false,
      error: `File exceeds the ${PORTAL_LIMITS.MAX_FILE_SIZE_LABEL} maximum limit (${formatFileSize(file.size)} provided).`,
    };
  }

  const ext = extractExtension(file.name);
  if (!ext || !PORTAL_LIMITS.ALLOWED_EXTENSIONS.includes(ext)) {
    return {
      ok: false,
      error: `File type "${ext || 'unknown'}" is not allowed. Accepted types: ${PORTAL_LIMITS.ALLOWED_EXTENSIONS.join(', ')}.`,
    };
  }

  const normalizedMime = (file.type || '').trim().toLowerCase();
  if (normalizedMime) {
    if (!PORTAL_LIMITS.ALLOWED_MIME_TYPES.includes(normalizedMime)) {
      return {
        ok: false,
        error: `MIME type "${normalizedMime}" is not permitted for student portal uploads.`,
      };
    }
  } else if (!PORTAL_LIMITS.BLANK_MIME_SAFE_EXTENSIONS.includes(ext)) {
    return {
      ok: false,
      error: `Could not verify MIME type for "${ext}" attachment.`,
    };
  }

  const fallbackMimeMap: Record<string, string> = {
    '.md': 'text/markdown',
    '.txt': 'text/plain',
    '.zip': 'application/zip',
    '.pdf': 'application/pdf',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.webp': 'image/webp',
    '.docx':
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  };

  return {
    ok: true,
    sanitizedName: sanitizeFilename(file.name),
    normalizedMime: normalizedMime || fallbackMimeMap[ext] || 'application/octet-stream',
  };
}

export interface TextValidationResult {
  ok: boolean;
  value: string;
  error?: string;
}

export function validateHttpUrl(
  rawUrl: string | null | undefined,
  options: { required?: boolean; label?: string } = {}
): TextValidationResult {
  const label = options.label || 'URL';
  const trimmed = (rawUrl || '').trim();

  if (!trimmed) {
    if (options.required) {
      return { ok: false, value: '', error: `${label} is required.` };
    }
    return { ok: true, value: '' };
  }

  if (trimmed.length > PORTAL_LIMITS.MAX_URL_LENGTH) {
    return {
      ok: false,
      value: trimmed,
      error: `${label} must be ${PORTAL_LIMITS.MAX_URL_LENGTH} characters or fewer.`,
    };
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return {
        ok: false,
        value: trimmed,
        error: `${label} must use https:// or http://.`,
      };
    }
    return { ok: true, value: parsed.toString() };
  } catch {
    return {
      ok: false,
      value: trimmed,
      error: `${label} must be a valid URL starting with https://.`,
    };
  }
}

export function validateTextLength(
  rawValue: string | null | undefined,
  maxLength: number,
  label: string,
  options: { required?: boolean } = {}
): TextValidationResult {
  const trimmed = (rawValue || '').trim();

  if (!trimmed) {
    if (options.required) {
      return { ok: false, value: '', error: `${label} is required.` };
    }
    return { ok: true, value: '' };
  }

  if (trimmed.length > maxLength) {
    return {
      ok: false,
      value: trimmed,
      error: `${label} must be ${maxLength} characters or fewer (currently ${trimmed.length}).`,
    };
  }

  return { ok: true, value: trimmed };
}

export function validateGradeScore(
  score: number,
  maxScore: number
): { ok: boolean; error?: string } {
  if (typeof score !== 'number' || !Number.isFinite(score) || !Number.isInteger(score)) {
    return { ok: false, error: 'Score must be a whole number.' };
  }
  if (score < 0 || score > maxScore) {
    return {
      ok: false,
      error: `Score must be between 0 and ${maxScore}.`,
    };
  }
  return { ok: true };
}

export interface PaymentValidationResult {
  ok: boolean;
  paymentStatus: 'unpaid' | 'partial' | 'paid' | 'scholarship';
  amountPaidNgn: number;
  paymentNote: string | null;
  error?: string;
}

export function validatePaymentInput(input: {
  paymentStatus?: unknown;
  amountPaidNgn?: unknown;
  paymentNote?: unknown;
}): PaymentValidationResult {
  const rawStatus =
    typeof input.paymentStatus === 'string' && input.paymentStatus.trim()
      ? input.paymentStatus.trim().toLowerCase()
      : 'unpaid';

  if (!PORTAL_LIMITS.VALID_PAYMENT_STATUSES.includes(rawStatus)) {
    return {
      ok: false,
      paymentStatus: 'unpaid',
      amountPaidNgn: 0,
      paymentNote: null,
      error: `Payment status must be one of: ${PORTAL_LIMITS.VALID_PAYMENT_STATUSES.join(', ')}.`,
    };
  }

  let amount = 0;
  if (
    input.amountPaidNgn !== undefined &&
    input.amountPaidNgn !== null &&
    input.amountPaidNgn !== ''
  ) {
    const parsed = Number(input.amountPaidNgn);
    if (!Number.isFinite(parsed) || !Number.isInteger(parsed)) {
      return {
        ok: false,
        paymentStatus: 'unpaid',
        amountPaidNgn: 0,
        paymentNote: null,
        error: 'Amount paid (NGN) must be a whole number.',
      };
    }
    if (parsed < 0 || parsed > PORTAL_LIMITS.MAX_PAYMENT_AMOUNT_NGN) {
      return {
        ok: false,
        paymentStatus: 'unpaid',
        amountPaidNgn: 0,
        paymentNote: null,
        error: `Amount paid must be between 0 and ${PORTAL_LIMITS.MAX_PAYMENT_AMOUNT_NGN.toLocaleString('en-US')} NGN.`,
      };
    }
    amount = parsed;
  }

  const noteCheck = validateTextLength(
    typeof input.paymentNote === 'string' ? input.paymentNote : '',
    PORTAL_LIMITS.MAX_PAYMENT_NOTE_LENGTH,
    'Payment note',
    { required: false }
  );
  if (!noteCheck.ok) {
    return {
      ok: false,
      paymentStatus: 'unpaid',
      amountPaidNgn: 0,
      paymentNote: null,
      error: noteCheck.error,
    };
  }

  return {
    ok: true,
    paymentStatus: rawStatus as 'unpaid' | 'partial' | 'paid' | 'scholarship',
    amountPaidNgn: amount,
    paymentNote: noteCheck.value || null,
  };
}
