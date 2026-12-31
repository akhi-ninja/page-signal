import { createHostedHandler } from '../service/index.mjs';
import { store, cleanup } from '../blob.mjs';
import { configuredPrincipals } from '../principals.mjs';

const { CRON_SECRET } = process.env;
const handle = createHostedHandler({ principals: configuredPrincipals(process.env) }, store);

export default async function handler(req, res) {
  const url = new URL(req.url, 'https://localhost');
  if (url.pathname === '/internal/expire') {
    res.setHeader('Cache-Control', 'no-store');
    if (req.method !== 'GET' || !CRON_SECRET || req.headers.authorization !== 'Bearer ' + CRON_SECRET) {
      res.writeHead(401).end();
      return;
    }
    try {
      const deleted = await cleanup();
      res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify({ deleted }));
    } catch (error) {
      const failed = Number.isSafeInteger(error?.failed) ? error.failed : 1;
      const deleted = Number.isSafeInteger(error?.archived) ? error.archived : 0;
      res.writeHead(503, { 'Content-Type': 'application/json' }).end(JSON.stringify({ deleted, failed }));
    }
    return;
  }
  return handle(req, res);
}
