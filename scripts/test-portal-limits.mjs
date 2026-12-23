import assert from 'node:assert/strict';
import {
  PORTAL_LIMITS,
  sanitizeFilename,
  validateUploadFile,
  validateHttpUrl,
  validateTextLength,
  validateGradeScore,
  validatePaymentInput,
  formatFileSize,
} from '../src/lib/portal/limits.ts';

console.log('Running Phase 2 portal 4 MB inbound guardrails & validator tests...');

// 1. Exact 4 MB constant
assert.equal(PORTAL_LIMITS.MAX_FILE_SIZE_BYTES, 4 * 1024 * 1024);
assert.equal(PORTAL_LIMITS.MAX_FILE_SIZE_LABEL, '4 MB');

// 2. Filename sanitization
assert.equal(sanitizeFilename('../../etc/passwd/My Final_Report (v2).PDF'), 'my-final_report-v2.pdf');
assert.equal(sanitizeFilename('C:\\Users\\student\\capstone <script>.zip'), 'capstone-script.zip');
assert.ok(sanitizeFilename('a'.repeat(120) + '.pdf').length <= 80);

// 3. File upload bounds (4 MB exact pass, 4 MB + 1 byte fail, 0 bytes fail)
const exact4MB = validateUploadFile({
  name: 'capstone-spec.pdf',
  size: 4 * 1024 * 1024,
  type: 'application/pdf',
});
assert.equal(exact4MB.ok, true);
assert.equal(exact4MB.sanitizedName, 'capstone-spec.pdf');

const over4MB = validateUploadFile({
  name: 'too-big.zip',
  size: 4 * 1024 * 1024 + 1,
  type: 'application/zip',
});
assert.equal(over4MB.ok, false);
assert.match(over4MB.error, /4 MB/i);

const emptyFile = validateUploadFile({
  name: 'empty.pdf',
  size: 0,
  type: 'application/pdf',
});
assert.equal(emptyFile.ok, false);

// 4. Disallowed extensions & MIME types rejected
for (const bad of [
  { name: 'payload.exe', size: 1024, type: 'application/octet-stream' },
  { name: 'video.mp4', size: 1024, type: 'video/mp4' },
  { name: 'vector.svg', size: 1024, type: 'image/svg+xml' },
  { name: 'shell.sh', size: 1024, type: 'text/x-shellscript' },
  { name: 'spoof.pdf', size: 1024, type: 'application/x-msdownload' },
]) {
  const res = validateUploadFile(bad);
  assert.equal(res.ok, false, `Expected ${bad.name} (${bad.type}) to be rejected`);
}

// Allowed markdown with blank browser MIME type succeeds
const mdBlankMime = validateUploadFile({
  name: 'README.md',
  size: 2048,
  type: '',
});
assert.equal(mdBlankMime.ok, true);

// 5. URL validation (HTTP/HTTPS only, <= 500 chars)
assert.equal(validateHttpUrl('https://github.com/Alqaasimee-jr2/nit7er', { required: true }).ok, true);
assert.equal(validateHttpUrl('', { required: false }).ok, true);
assert.equal(validateHttpUrl('', { required: true }).ok, false);
assert.equal(validateHttpUrl('javascript:alert(1)', { required: true }).ok, false);
assert.equal(validateHttpUrl('data:text/html,<h1>x</h1>', { required: true }).ok, false);
assert.equal(validateHttpUrl('https://example.com/' + 'a'.repeat(500), { required: true }).ok, false);

// 6. Text length bounds
assert.equal(validateTextLength('Clean brief', 160, 'Title', { required: true }).ok, true);
assert.equal(validateTextLength('   ', 160, 'Title', { required: true }).ok, false);
assert.equal(validateTextLength('x'.repeat(161), 160, 'Title', { required: true }).ok, false);

// 7. Numeric grade validation
assert.equal(validateGradeScore(0, 100).ok, true);
assert.equal(validateGradeScore(100, 100).ok, true);
assert.equal(validateGradeScore(-1, 100).ok, false);
assert.equal(validateGradeScore(101, 100).ok, false);
assert.equal(validateGradeScore(92.5, 100).ok, false);
assert.equal(validateGradeScore(Number.NaN, 100).ok, false);

// 8. Formatting helper
assert.equal(formatFileSize(512), '512 B');
assert.equal(formatFileSize(1536), '1.5 KB');
assert.equal(formatFileSize(4 * 1024 * 1024), '4.00 MB');

// 9. Payment ledger input validation
const validPaid = validatePaymentInput({
  paymentStatus: 'paid',
  amountPaidNgn: 20000,
  paymentNote: 'GTBank transfer ref #8821 via WhatsApp',
});
assert.equal(validPaid.ok, true);
assert.equal(validPaid.paymentStatus, 'paid');
assert.equal(validPaid.amountPaidNgn, 20000);
assert.equal(validPaid.paymentNote, 'GTBank transfer ref #8821 via WhatsApp');

const defaultUnpaid = validatePaymentInput({});
assert.equal(defaultUnpaid.ok, true);
assert.equal(defaultUnpaid.paymentStatus, 'unpaid');
assert.equal(defaultUnpaid.amountPaidNgn, 0);
assert.equal(defaultUnpaid.paymentNote, null);

assert.equal(validatePaymentInput({ paymentStatus: 'freebie' }).ok, false);
assert.equal(validatePaymentInput({ paymentStatus: 'paid', amountPaidNgn: -500 }).ok, false);
assert.equal(validatePaymentInput({ paymentStatus: 'paid', amountPaidNgn: 20000.5 }).ok, false);
assert.equal(validatePaymentInput({ paymentStatus: 'paid', amountPaidNgn: 99_000_000 }).ok, false);
assert.equal(validatePaymentInput({ paymentStatus: 'paid', paymentNote: 'x'.repeat(301) }).ok, false);

console.log('PASS: All 4 MB upload limits, filename sanitization, URL validation, grade bounds, and payment validators verified.');
