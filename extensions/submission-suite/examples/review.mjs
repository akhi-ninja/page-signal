// Interactive, fictional packet only. No files or credentials leave the machine.
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { createInterface } from 'node:readline';
import { exampleFiles, importDocuments } from '@pagesignal/submission';
import { createSubmissionServer } from '@pagesignal/submission-api';
import { createSubmissionClient } from '@pagesignal/submission-client';

const reviewer = 'Demo reviewer';

async function httpReview() {
  const token = randomUUID();
  const server = createSubmissionServer({ principals: [{ token, tenant: 'demo', actor: reviewer }] });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const client = createSubmissionClient({ baseUrl: 'http://127.0.0.1:' + server.address().port, token });
  try {
    const initial = await client.create(exampleFiles());
    const { id } = initial;
    return {
      initial,
      choose: (version, finding, decision) => client.decide(id, version, finding, decision),
      async approve(version) {
        await client.approve(id, version);
        return client.exportReviewed(id);
      },
      close: () => server.close()
    };
  } catch (error) {
    server.close();
    throw error;
  }
}

async function graphReview() {
  const { MemorySaver } = await import('@langchain/langgraph');
  const { createSubmissionWorkflow } = await import('@pagesignal/submission-langgraph');
  const workflow = createSubmissionWorkflow({ checkpointer: new MemorySaver() });
  const thread = randomUUID();
  const opened = await workflow.start(thread, await importDocuments(exampleFiles()));
  return {
    initial: opened.snapshot,
    async choose(expectedVersion, id, decision) {
      const state = await workflow.resume(thread, {
        type: 'decide', expectedVersion, id, decision: { ...decision, reviewer }
      });
      return state.snapshot;
    },
    async approve(expectedVersion) {
      return (await workflow.resume(thread, { type: 'approve', expectedVersion, reviewer })).exported;
    }
  };
}

async function run(mode) {
  if (!['rest', 'langgraph'].includes(mode)) throw new Error('Choose rest or langgraph.');
  const review = await (mode === 'rest' ? httpReview() : graphReview());
  const input = createInterface({ input: process.stdin, output: process.stderr });
  const answers = input[Symbol.asyncIterator]();
  async function ask(prompt) {
    process.stderr.write(prompt + ' ');
    return (await answers.next()).value?.trim();
  }
  try {
    let view = review.initial;
    console.error(view.result.count, 'locations,', view.result.total, 'USD cents,', view.pending.length, 'discrepancies');
    while (view.pending.length) {
      const issue = view.pending[0];
      console.error(issue.title);
      for (const i of issue.allowed) {
        const source = issue.sources[i];
        console.error(i + 1, source.document, source.cell ?? 'page ' + source.page, source.evidence);
      }
      const index = Number(await ask('Choose a source number or press Enter to cancel.')) - 1;
      if (!issue.allowed.includes(index)) return;
      const note = await ask('Record the reason for this decision.');
      if (!note) return;
      view = await review.choose(view.version, issue.id, { action: 'select', index, note });
    }
    if (await ask('Type REVIEWED to sign off and export this fictional submission.') === 'REVIEWED') {
      console.log(JSON.stringify(await review.approve(view.version), null, 2));
    }
  } finally {
    input.close();
    review.close?.();
  }
}

await run(process.argv[2] ?? 'rest');
