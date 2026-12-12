import { activities, industries, examples } from './risk-catalog.mjs';

const maxLength = 2000;
const concepts = [...industries, ...activities];
const boundary = /[,;.!?\n]|\b(?:but|however|instead|although)\b/i;
const uncertain = /\b(?:no|never|neither|without|none|zero|0|not|no longer|except|exclud(?:e|es|ing|ed)|formerly|may|might|possibly|plans? to|considering|unknown|unclear|unsure|doesn['’]t|don['’]t|isn['’]t|aren['’]t|won['’]t|can['’]t)\b/i;
const after = /^\s*(?:[:=-]\s*)?(?:(?:is|are|were|was|have been|has been)\s+)?(?:none|no|never|unknown|unclear|excluded|discontinued|not|0)\b/i;

// A disputed or qualified mention is kept for the reviewer, but excluded from scoring.
function matchConcept(text, { pattern, ...concept }) {
  const evidence = [];
  let qualified = false;
  for (const match of text.matchAll(pattern)) {
    const start = match.index;
    const end = start + match[0].length;
    const prefix = text.slice(0, start).split(boundary).at(-1);
    const suffix = text.slice(end);
    const check = uncertain.test(prefix) || after.test(suffix) || /^[^,;.!?\n]*\?/.test(suffix);
    qualified ||= check;
    evidence.push({ text: match[0], start, end, qualified: check });
  }
  return evidence.length ? { ...concept, evidence, qualified } : null;
}

function extract(text) {
  const matches = concepts.map(c => matchConcept(text, c)).filter(Boolean);
  const valid = new Set(matches.filter(m => !m.qualified).map(m => m.id));
  return {
    matches,
    // The shared industry has weight 2; each operation has weight 1.
    vector: concepts.map(c => valid.has(c.id) ? (c.naics ? 2 : 1) : 0)
  };
}

function unit(vector) {
  if (!Array.isArray(vector) || !vector.length || vector.length > 4096) throw new TypeError('Invalid dimensions');
  let max = 0;
  for (const x of vector) {
    if (!Number.isFinite(x)) throw new TypeError('Invalid vector element');
    max = Math.max(max, Math.abs(x));
  }
  if (!max) throw new TypeError('Zero vector');
  const scaled = vector.map(x => x / max);
  const norm = Math.sqrt(scaled.reduce((sum, x) => sum + x * x, 0));
  return scaled.map(x => x / norm);
}

const nonEmpty = x => typeof x === 'string' && x.trim() && x.length <= 128;

// Bring your own embeddings. Callers must scope the reference set to the authorized tenant.
// Only IDs and similarity leave this function, never example documents or their vectors.
export function rankSimilarBusinesses(query, references, limit = 3) {
  if (!nonEmpty(query?.model) || !Array.isArray(references) || references.length > 10000 ||
      !Number.isInteger(limit) || limit < 1 || limit > 20) throw new TypeError('Invalid similarity request');
  const q = unit(query.vector);
  const seen = new Set();
  const results = [];
  for (const ref of references) {
    if (!nonEmpty(ref?.id) || seen.has(ref.id) || ref.model !== query.model || ref.vector?.length !== q.length) {
      throw new TypeError('Invalid or duplicate reference, model or dimension mismatch');
    }
    seen.add(ref.id);
    const similarity = unit(ref.vector).reduce((sum, x, i) => sum + x * q[i], 0);
    if (similarity > 0) results.push({ id: ref.id, similarity: Math.min(1, similarity) });
  }
  return results.sort((a, b) => b.similarity - a.similarity ||
    (a.id < b.id ? -1 : 1)).slice(0, limit);
}

const model = 'pagesignal-commercial-concepts-v1';
const library = examples.map(({ id, label, description }) => ({
  id, label, description, model, vector: extract(description).vector
}));

function result(reason) {
  return { schemaVersion: '1.0', model, status: 'needs_review', reason,
    industries: [], activities: [], qualified: [], similar: [], sources: [] };
}

export function analyzeBusiness(description) {
  if (typeof description !== 'string' || description.length > maxLength) {
    throw new TypeError('Provide a description of up to 2,000 characters');
  }
  if (!description.trim()) return result('missing_description');
  const { matches, vector } = extract(description);
  const review = result(null);
  for (const item of matches) {
    if (item.qualified) review.qualified.push(item);
    else if (item.naics) review.industries.push(item);
    else review.activities.push(item);
  }
  if (!review.industries.length) review.reason = 'unknown_industry';
  if (review.industries.length > 1) review.reason = 'multiple_industries';
  if (vector.some(Boolean)) {
    review.similar = rankSimilarBusinesses({ model, vector }, library).map(hit => {
      const ref = library.find(r => r.id === hit.id);
      const shared = concepts.filter((c, i) => vector[i] && ref.vector[i]).map(c => c.label);
      return { ...hit, label: ref.label, description: ref.description, shared, synthetic: true };
    });
  }
  return review;
}

// Accept the existing prepareCommercialSubmission result. Keep review guidance out of handoffs.
export function reviewBusinessDescription(submission) {
  const fields = submission?.fields;
  if (!fields || typeof fields !== 'object' || Array.isArray(fields) || !Array.isArray(submission.findings)) {
    throw new TypeError('Expected a prepared commercial submission');
  }
  if (!Object.hasOwn(fields, 'businessDescription')) return result('missing_description');
  const field = fields.businessDescription;
  if (!Array.isArray(field?.sources)) {
    throw new TypeError('Expected a prepared commercial submission');
  }
  const findings = submission.findings.filter(f => f.field === 'businessDescription');
  const { value, sources } = field;
  if (findings.some(f => f.reason === 'conflict') || new Set(sources.map(s => s.value?.trim())).size > 1) {
    return result('conflicting_description');
  }
  if (typeof value !== 'string' || !value.trim()) return result('missing_description');
  if (value.length > maxLength) return result('description_too_long');
  const supported = sources.filter(s => s.value?.trim() === value && s.excerpt?.trim() &&
    typeof s.documentId === 'string' && s.documentId.trim() && Number.isSafeInteger(s.page) && s.page > 0);
  if (findings.length || !supported.length) return result('missing_evidence');
  const review = analyzeBusiness(value);
  review.sources = supported.map(({ documentId, page, excerpt }) => ({ documentId, page, excerpt }));
  return review;
}
