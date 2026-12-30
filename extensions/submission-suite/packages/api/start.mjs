import { createSubmissionServer } from './index.mjs';

const { PORT = '8787', PAGESIGNAL_TOKEN, PAGESIGNAL_TENANT, PAGESIGNAL_ACTOR } = process.env;
const port = Number(PORT);
if (!Number.isInteger(port) || port < 1 || port > 65535) throw Error('Set PORT to a valid port number.');
const server = createSubmissionServer({
  principals: [{ token: PAGESIGNAL_TOKEN, tenant: PAGESIGNAL_TENANT, actor: PAGESIGNAL_ACTOR }]
});
server.listen(port, '127.0.0.1', () => console.log('PageSignal submission API listening on http://127.0.0.1:' + port));
