import { Submission } from './dist/engine.mjs';

export class VersionConflict extends Error {
  code = 'VERSION_CONFLICT';
  constructor() {
    super('The submission changed. Read its latest version before editing.');
    this.name = 'VersionConflict';
  }
}

function nonempty(value) {
  return typeof value === 'string' && value.trim().length > 0;
}

// The only mutable engine is private. Neither imported objects nor the returned
// snapshots share references with the state used to authorize a reviewed export.
export class ReviewSession {
  #engine = new Submission();
  #version = 0;

  constructor(documents) {
    if (documents !== undefined) this.replace(documents, 0);
  }

  #check(expectedVersion) {
    if (expectedVersion !== this.#version) throw new VersionConflict();
  }

  snapshot() {
    const { revision, documents, result, pending, history, signoff } = this.#engine;
    return structuredClone({ version: this.#version, revision, documents, result, pending, history, signoff });
  }

  replace(documents, expectedVersion) {
    this.#check(expectedVersion);
    if (!Array.isArray(documents)) throw new TypeError('Expected a document array.');
    this.#engine.change(structuredClone(documents));
    this.#version++;
    return this.snapshot();
  }

  decide(id, decision, expectedVersion) {
    this.#check(expectedVersion);
    if (!nonempty(id) || !nonempty(decision?.reviewer) || !nonempty(decision?.note)) {
      throw new TypeError('Supply a finding ID, reviewer and note.');
    }
    const { action, index, reviewer, note } = decision;
    if (action === 'select' && !Number.isSafeInteger(index)) throw new TypeError('Choose a source index.');
    if (action === 'reopen' && !this.#engine.decisions.has(id)) throw new Error('Finding is already open.');
    this.#engine.decide(id, { action, index, reviewer, note });
    this.#version++;
    return this.snapshot();
  }

  approve(reviewer, expectedVersion) {
    this.#check(expectedVersion);
    if (!nonempty(reviewer)) throw new TypeError('Specify a reviewer.');
    if (this.#engine.signoff) throw new Error('This revision was already reviewed.');
    this.#engine.approveReview(reviewer);
    this.#version++;
    return this.snapshot();
  }

  requests() { return this.#engine.requests(); }
  exportReviewed() { return this.#engine.exportReviewed(); }
}
