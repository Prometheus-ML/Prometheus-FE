const test = require('node:test');
const assert = require('node:assert/strict');
const { ApiClient } = require('../dist/index.cjs');

test('401 without a successful refresh is not retried', async () => {
  let requests = 0;
  global.fetch = async () => { requests++; return new Response('', { status: 401 }); };
  const client = new ApiClient({ baseUrl: '' }, { onUnauthorized: async () => false });
  await assert.rejects(client.get('/private'), (error) => error.status === 401);
  assert.equal(requests, 1);
});

test('a successful refresh retries once with the new access token', async () => {
  let token = 'expired';
  const headers = [];
  global.fetch = async (_url, options) => {
    headers.push(options.headers.Authorization);
    return headers.length === 1
      ? new Response('', { status: 401 })
      : Response.json({ ok: true });
  };
  const client = new ApiClient({ baseUrl: '' }, {
    getAccessToken: () => token,
    onUnauthorized: async () => { token = 'renewed'; return true; },
  });
  assert.deepEqual(await client.get('/private'), { ok: true });
  assert.deepEqual(headers, ['Bearer expired', 'Bearer renewed']);
});

test('a failed refresh request does not recursively refresh', async () => {
  const urls = [];
  global.fetch = async (url) => { urls.push(url); return new Response('', { status: 401 }); };
  let client;
  client = new ApiClient({ baseUrl: '' }, {
    onUnauthorized: async () => {
      try { await client.post('/auth/refresh', {}); } catch {}
      return false;
    },
  });
  await assert.rejects(client.get('/private'), (error) => error.status === 401);
  assert.deepEqual(urls, ['/private', '/auth/refresh']);
});

test('a rejected retry is not refreshed again', async () => {
  let requests = 0;
  let refreshes = 0;
  let failures = 0;
  global.fetch = async () => { requests++; return new Response('', { status: 401 }); };
  const client = new ApiClient({ baseUrl: '' }, {
    onUnauthorized: async () => { refreshes++; return true; },
    onRefreshFailed: () => { failures++; },
  });
  await assert.rejects(client.get('/private'), (error) => error.status === 401);
  assert.equal(requests, 2);
  assert.equal(refreshes, 1);
  assert.equal(failures, 1);
});
