import { Annotation, Command, END, START, StateGraph, interrupt } from '@langchain/langgraph';
import { ReviewSession } from '@pagesignal/review';

const State = Annotation.Root({
  initial: Annotation(),
  actions: Annotation(),
  snapshot: Annotation(),
  exported: Annotation()
});

// Replay the inputs through the SDK. Never restore decisions or signoff from a caller's snapshot.
function apply(session, action) {
  const { expectedVersion } = action;
  switch (action.type) {
    case 'decide': return session.decide(action.id, action.decision, expectedVersion);
    case 'replace': return session.replace(action.documents, expectedVersion);
    case 'approve': return session.approve(action.reviewer, expectedVersion);
    default: throw new TypeError('Unknown review command.');
  }
}

function replay({ initial, actions }) {
  const session = new ReviewSession(initial);
  for (const action of actions) apply(session, action);
  return session;
}

// SDK replay creates fresh timestamps. Retain the original event times on both
// the history and each still-active decision, including the final export.
function preserveTimes(record, history) {
  const events = record.history;
  const latest = new Map();
  for (const [i, event] of events.entries()) {
    if (i < history.length) event.at = history[i].at;
    if (event.id) latest.set(event.id, event.at);
  }
  const findings = (record.result ?? record).findings;
  for (const finding of findings) {
    if (finding.decision) finding.decision.at = latest.get(finding.id);
  }
  if (record.pending) record.pending = findings.filter(f => f.status !== 'resolved');
  if (record.reviewed) record.reviewed.at = events.at(-1).at;
  return record;
}

function route({ snapshot }) {
  if (snapshot.signoff) return END;
  return snapshot.pending.length ? 'resolve' : 'approve';
}

function waitForReviewer(state) {
  // Only routing metadata is included in interrupt notifications.
  const action = interrupt({
    step: route(state), version: state.snapshot.version, pending: state.snapshot.pending.length
  });
  const session = replay(state);
  apply(session, action);
  // A single node update keeps signoff and its export in the same checkpoint.
  const snapshot = preserveTimes(session.snapshot(), state.snapshot.history);
  return {
    actions: [...state.actions, action],
    snapshot,
    exported: snapshot.signoff ? preserveTimes(session.exportReviewed(), snapshot.history) : null
  };
}

function build(checkpointer) {
  return new StateGraph(State)
    .addNode('reconcile', ({ initial }) => ({
      snapshot: new ReviewSession(initial).snapshot(), actions: [], exported: null
    }))
    .addNode('resolve', waitForReviewer)
    .addNode('approve', waitForReviewer)
    .addEdge(START, 'reconcile')
    .addConditionalEdges('reconcile', route, ['resolve', 'approve'])
    .addConditionalEdges('resolve', route, ['resolve', 'approve'])
    .addConditionalEdges('approve', route, ['resolve', 'approve', END])
    .compile({ checkpointer });
}

function result(values) {
  const { snapshot } = values;
  // Recover older checkpoints interrupted between signoff and the export node.
  // Revalidate the recorded commands without accepting another approval.
  const exported = snapshot.signoff
    ? values.exported ?? preserveTimes(replay(values).exportReviewed(), snapshot.history)
    : null;
  const status = exported ? 'reviewed' : snapshot.pending.length ? 'needs_review' : 'awaiting_approval';
  return structuredClone({ status, snapshot, exported });
}

// One writer per thread within this process. A distributed host must serialize
// commands across workers too, using an application-owned lock or transaction.
const writers = new WeakMap();

export function createSubmissionWorkflow({ checkpointer } = {}) {
  if (!checkpointer || typeof checkpointer.getTuple !== 'function' || typeof checkpointer.put !== 'function') {
    throw new TypeError('A LangGraph checkpointer is required.');
  }
  const graph = build(checkpointer);
  if (!writers.has(checkpointer)) writers.set(checkpointer, new Set());
  const busy = writers.get(checkpointer);

  async function run(threadId, fn) {
    if (typeof threadId !== 'string' || !/^[A-Za-z0-9_-]{1,128}$/.test(threadId)) {
      throw new TypeError('Use a unique opaque thread ID of 1–128 letters, digits, underscores or hyphens.');
    }
    if (busy.has(threadId)) throw Error('A review operation is already in progress.');
    busy.add(threadId);
    try {
      const config = { configurable: { thread_id: 'pagesignal-submission:' + threadId } };
      const state = (await graph.getState(config)).values;
      return await fn(config, state);
    } finally {
      busy.delete(threadId);
    }
  }

  return {
    async start(threadId, documents) {
      const initial = structuredClone(documents);
      return run(threadId, async (config, state) => {
        if (state.initial) throw Error('This submission thread already exists.');
        if (!Array.isArray(initial) || !initial.length) throw Error('Provide submission documents.');
        // Reject bad input before it can leave a failed checkpoint.
        new ReviewSession(initial);
        return result(await graph.invoke({ initial }, config));
      });
    },
    async inspect(threadId) {
      return run(threadId, (_, state) => {
        if (!state.snapshot) throw Error('Unknown submission thread.');
        return result(state);
      });
    },
    async resume(threadId, command) {
      const action = structuredClone(command);
      return run(threadId, async (config, state) => {
        if (!state.snapshot) throw Error('Unknown submission thread.');
        if (state.snapshot.signoff) throw Error('This submission thread is complete.');
        if (action?.expectedVersion !== state.snapshot.version) {
          throw Object.assign(Error('Review version conflict.'), { code: 'VERSION_CONFLICT' });
        }
        // An invalid resume must not consume the pending interrupt. Validate
        // against current evidence before LangGraph persists the command.
        apply(replay(state), action);
        return result(await graph.invoke(new Command({ resume: action }), config));
      });
    }
  };
}
