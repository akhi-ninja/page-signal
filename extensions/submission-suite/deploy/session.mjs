import { ReviewSession } from '@pagesignal/review';

// Only called with private server records. Replay the latest revision through
// the SDK. Prior revisions retain their audit entries without keeping old files.
export function restore({ documents, history }) {
  const start = history.findLastIndex(entry => entry.action === 'files');
  if (start < 0) throw Error('Invalid review history.');
  const session = new ReviewSession(documents);
  const prior = history.slice(0, start);
  const offset = history[start].revision - 1;
  for (let i = start + 1; i < history.length; i++) {
    const event = history[i];
    if (event.action === 'reviewed') session.approve(event.reviewer, i - start);
    else session.decide(event.id, event, i - start);
  }

  function project(view) {
    for (const [i, event] of view.history.entries()) {
      event.revision += offset;
      if (history[start + i]) event.at = history[start + i].at;
    }
    view.history = [...prior, ...view.history];
    view.revision += offset;
    if (view.version != null) view.version += start;
    const signed = view.signoff ?? view.reviewed;
    if (signed) Object.assign(signed, view.history.at(-1));
    const events = new Map(view.history.filter(e => e.id).map(e => [e.id, e]));
    const findings = (view.result ?? view).findings;
    for (const finding of findings) {
      if (finding.decision) {
        const event = events.get(finding.id);
        finding.decision.at = event.at;
        finding.decision.revision = event.revision;
      }
    }
    if (view.pending) view.pending = findings.filter(f => f.status !== 'resolved');
    return view;
  }

  return {
    snapshot: () => project(session.snapshot()),
    requests: () => session.requests(),
    exportReviewed: () => project(session.exportReviewed()),
    decide: (id, decision, version) => project(session.decide(id, decision, version - start)),
    replace: (docs, version) => project(session.replace(docs, version - start)),
    approve: (actor, version) => project(session.approve(actor, version - start))
  };
}
