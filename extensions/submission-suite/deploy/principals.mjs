// Only the deployment environment supplies identities. The API separately
// validates the token format, uniqueness and names when creating its handler.
export function configuredPrincipals(env) {
  const { PAGESIGNAL_TOKEN: token, PAGESIGNAL_TENANT: tenant, PAGESIGNAL_ACTOR: actor,
    PAGESIGNAL_PRINCIPALS_JSON: list, CRON_SECRET: cron } = env;
  if (list === undefined) {
    if (token && token === cron) throw new Error('Use a separate cron secret.');
    return [{ tenant, actor, token }];
  }
  if ([token, tenant, actor].some(value => value !== undefined)) {
    throw new Error('Configure either the reviewer list or a single identity.');
  }

  let principals;
  try {
    principals = JSON.parse(list);
  } catch {
    // Native parse errors may include fragments of the input secret.
    throw new Error('Invalid reviewer list JSON.');
  }
  if (!Array.isArray(principals) || !principals.length) throw new Error('Expected a nonempty reviewer list.');
  const seen = new Set();
  for (const entry of principals) {
    if (!entry || typeof entry !== 'object' ||
        Object.keys(entry).some(key => !['actor', 'tenant', 'token', 'readOnly'].includes(key)) ||
        typeof entry.readOnly !== 'boolean' || typeof entry.token !== 'string' || entry.token === cron ||
        typeof entry.actor !== 'string' || entry.actor !== entry.actor.trim() ||
        typeof entry.tenant !== 'string' || entry.tenant !== entry.tenant.trim()) {
      throw new Error('Each reviewer needs a tenant, actor, separate token and explicit readOnly boolean.');
    }
    const identity = JSON.stringify([entry.tenant, entry.actor]);
    if (seen.has(identity)) throw new Error('Duplicate reviewer in tenant.');
    seen.add(identity);
  }
  return principals;
}
