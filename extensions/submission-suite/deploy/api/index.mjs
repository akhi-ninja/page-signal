import { createHostedHandler } from '../service/index.mjs';
import { store, cleanup } from '../blob.mjs';

const { PAGESIGNAL_TOKEN, PAGESIGNAL_TENANT, PAGESIGNAL_ACTOR, CRON_SECRET } = process.env;
const handle = createHostedHandler({
  principals: [{ tenant: PAGESIGNAL_TENANT, actor: PAGESIGNAL_ACTOR, token: PAGESIGNAL_TOKEN }]
}, store);

export default async function handler(req, res) {
  const url = new URL(req.url, 'https://localhost');
  if (url.pathname === '/internal/expire') {
    res.setHeader('Cache-Control', 'no-store');
    if (req.method !== 'GET' || !CRON_SECRET || req.headers.authorization !== 'Bearer ' + CRON_SECRET) {
      res.writeHead(401).end();
      return;
    }
    const deleted = await cleanup();
    res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify({ deleted }));
    return;
  }
  return handle(req, res);
}
