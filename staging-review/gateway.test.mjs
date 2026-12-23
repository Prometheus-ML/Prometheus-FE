import assert from 'node:assert/strict';
import test from 'node:test';
import { onRequest } from './gateway.mjs';

const site = 'https://prometheus-web-staging.pages.dev';
const auth = { Authorization: 'Bearer qa' };
function call(path, options = {}, env = {}, host = site) {
  return onRequest({ request: new Request(host + '/review-api' + path, options), env });
}

test('anonymous, wrong origin, preview host and writes fail before dispatch', async () => {
  assert.equal((await call('/members/me')).status, 401);
  assert.equal((await call('/projects', { headers: { ...auth, Origin: 'https://example.org' } })).status, 403);
  assert.equal((await call('/projects', { headers: auth }, {}, 'https://preview.pages.dev')).status, 404);
  for (const path of ['/storage/image', '/_migration/snapshot', '/auth/temp/login', '/chat/ws/1']) {
    assert.equal((await call(path, { headers: auth })).status, 404);
  }
  for (const method of ['POST','PUT','PATCH','DELETE']) {
    assert.equal((await call('/admin/members', { method, headers: auth })).status, 405);
  }
});

test('verified actor must be an admin and is the sole source of identity', async () => {
  let grant = 'Member';
  let forwarded;
  const env = {
    AUTH: { fetch: async () => Response.json({ id: 'A', email: 'qa@example.org', grant }) },
    REVIEW: { fetch: async (url, options) => { forwarded = options.headers; return Response.json({ url, secret: 'hidden' }); } },
  };
  const headers = { ...auth, Cookie: 'x=y', 'X-Review-Email': 'spoof' };
  assert.equal((await call('/members/me', { headers }, env)).status, 403);
  assert.equal(forwarded, undefined);
  grant = 'Administrator';
  const result = await call('/members/me', { headers }, env);
  assert.equal(result.headers.get('Cache-Control'), 'private, no-store');
  assert.deepEqual(forwarded, { 'X-Review-Email': 'qa%40example.org' });
  assert.deepEqual(await result.json(), { url: 'https://review.internal/api/v1/members/me' });
});

test('only login and refresh can POST to the staging auth service', async () => {
  const env = { AUTH: { fetch: async (url, { method }) => Response.json({ url, method }) } };
  for (const path of ['/auth/google/callback', '/auth/refresh']) {
    const result = await call(path, { method: 'POST', body: '{}' }, env);
    assert.deepEqual(await result.json(), { url: 'https://prometheus-api-staging.qksksk785.workers.dev/api/v1' + path, method: 'POST' });
  }
  assert.equal((await call('/auth/verify-access-token', { method: 'POST' }, env)).status, 405);
});

test('staging serves the original visible images without exposing contacts or deleted attachments', async () => {
  const drive = 'https://drive.google.com/file/d/review_QA-12345/view?usp=sharing&resourcekey=omit';
  const cdn = 'https://lh3.googleusercontent.com/d/review_QA-12345';
  const env = {
    AUTH: { fetch: async () => Response.json({ id: 'A', email: 'qa@example.org', grant: 'Root' }) },
    REVIEW: { fetch: async () => Response.json({
      logo_url: drive, image_url: drive, group_thumbnail_url: drive, phone: '123',
      items: [{ images: [drive, 'https://example.org/img.jpg'] }, { is_deleted: true, images: [drive] }],
    }) },
  };
  const response = await call('/landing/sponsors', { headers: auth }, env);
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), {
    logo_url: cdn + '=w320', image_url: cdn + '=w800', group_thumbnail_url: cdn + '=w640', phone: '***',
    items: [{ images: [cdn + '=w640'] }, { is_deleted: true, images: [] }],
  });
});
