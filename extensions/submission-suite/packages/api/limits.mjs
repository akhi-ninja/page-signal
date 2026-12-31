import { createHash } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';

export function opaqueId(...parts) {
  return createHash('sha256').update(JSON.stringify(parts)).digest('hex');
}

// The same bounded, per-tenant admission logic serves a single Node process
// and a shared store. A denied upload never reaches the parser.
export function tenantLimits(storage) {
  const local = new Map();
  async function update(tenant, edit) {
    const key = 'submission-quota-v1/' + opaqueId(tenant) + '.json';
    for (let attempt = 0; attempt < 8; attempt++) {
      const current = storage ? await storage.read(key) : local.get(key);
      const now = Date.now();
      const state = current ? structuredClone(current.value) : { requests: [], uploads: [], sessions: {} };
      state.requests = state.requests.filter(at => at > now - 60_000);
      state.uploads = state.uploads.filter(at => at > now - 60_000);
      for (const [id, until] of Object.entries(state.sessions)) {
        if (until <= now) delete state.sessions[id];
      }
      const denied = edit(state, now);
      if (denied) return denied;
      if (!storage) {
        local.set(key, { value: state });
        return;
      }
      if (await storage.write(key, state, current?.etag)) return;
      await delay(5 * (attempt + 1));
    }
    throw Error('Tenant admission temporarily unavailable.');
  }

  return {
    admit(tenant, { upload, id, maxSessions, requestsPerMinute, uploadsPerMinute }) {
      return update(tenant, (state, now) => {
        if (state.requests.length >= requestsPerMinute ||
            (upload && state.uploads.length >= uploadsPerMinute)) return 'RATE_LIMIT';
        if (id && Object.keys(state.sessions).length >= maxSessions) return 'CAPACITY';
        state.requests.push(now);
        if (upload) state.uploads.push(now);
        // Failed or interrupted uploads cannot permanently reserve capacity.
        if (id) state.sessions[id] = now + 90_000;
      });
    },
    activate(tenant, id, expires) {
      return update(tenant, (state, now) => {
        if (!state.sessions[id] || expires <= now) return 'CAPACITY';
        state.sessions[id] = expires;
      });
    },
    release(tenant, id) {
      return update(tenant, state => { delete state.sessions[id]; });
    }
  };
}
