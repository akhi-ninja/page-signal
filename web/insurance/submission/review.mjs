import { reconcile } from './reconcile.mjs';
import { maxFiles } from './files.mjs';

function reviewerName(value) {
  if (!value?.trim() || value.length > 80) throw Error('Enter the reviewer’s name or initials.');
  return value.trim();
}

// Revisions are local to this tab. Prior actions remain in history only.
export class Submission {
  documents = [];
  revision = 0;
  history = [];
  result = reconcile([]);
  decisions = new Map();
  signoff = null;

  change(documents) {
    if (documents.length > maxFiles) throw Error('Up to 10 files per submission.');
    const names = new Set(documents.map(d => d.name.trim().toLowerCase()));
    if (names.size !== documents.length) throw Error('Duplicate file name. Use Replace or choose distinct names.');
    const result = reconcile(documents);
    this.revision++;
    this.documents = documents;
    this.result = result;
    this.decisions.clear();
    this.signoff = null;
    this.history.push({ revision: this.revision, action: 'files', at: new Date().toISOString(),
      documents: documents.map(d => d.name) });
  }

  decide(id, { action, index, reviewer, note }) {
    const issue = this.result.findings.find(f => f.id === id);
    if (!issue || !['select', 'request', 'reopen'].includes(action) ||
        (action === 'select' && !issue.allowed.includes(index))) throw Error('Choose a current source.');
    if (!note?.trim() || note.length > 500) throw Error('Record a reason or a correction request.');
    const entry = { revision: this.revision, action, id, title: issue.title, at: new Date().toISOString(),
      reviewer: reviewerName(reviewer), note: note.trim() };
    if (action === 'select') {
      entry.index = index;
      entry.selected = issue.sources[index];
    }
    const next = new Map(this.decisions);
    if (action === 'reopen') next.delete(id);
    else next.set(id, { ...entry, sources: issue.sources });
    const result = reconcile(this.documents, next);
    // A different component can change a calculated TIV and reopen a previously settled total.
    this.decisions = new Map(result.findings.filter(f => f.decision).map(f => [f.id, f.decision]));
    this.signoff = null;
    this.result = result;
    this.history.push(entry);
  }

  get pending() {
    return this.result.findings.filter(f => f.status !== 'resolved');
  }

  approveReview(reviewer) {
    if (!this.documents.length || this.pending.length || this.result.total === null) {
      throw Error('Resolve every discrepancy and complete the statement of values first.');
    }
    this.signoff = { revision: this.revision, action: 'reviewed', reviewer: reviewerName(reviewer),
      at: new Date().toISOString() };
    this.history.push(this.signoff);
  }

  exportReviewed() {
    if (!this.signoff || this.pending.length || this.signoff.revision !== this.revision) {
      throw Error('Complete the review of this revision before export.');
    }
    return structuredClone({
      schema: 'pagesignal.property-review/2.1-preview', status: 'reviewed', currency: 'USD',
      amountUnit: 'cents', revision: this.revision, documents: this.documents,
      ...this.result, reviewed: this.signoff, history: this.history
    });
  }

  requests() {
    return this.pending.filter(f => f.status === 'requested')
      .map(f => f.title + ' — ' + f.decision.note).join('\n');
  }
}
