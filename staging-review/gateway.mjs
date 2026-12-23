import { sanitize } from './sanitize.mjs';

const site = 'https://prometheus-web-staging.pages.dev';
const auth = 'https://prometheus-api-staging.qksksk785.workers.dev/api/v1';
const headers = {
  'Cache-Control': 'private, no-store',
  'X-Robots-Tag': 'noindex, nofollow',
  'X-Content-Type-Options': 'nosniff',
};
const deny = status => new Response(null, { status, headers });
const logins = new Map([
  ['/auth/google/url', 'GET'], ['/auth/google/callback', 'POST'],
  ['/auth/refresh', 'POST'], ['/auth/verify-access-token', 'GET'],
]);

export async function onRequest({ request, env }) {
  const url = new URL(request.url);
  const origin = request.headers.get('Origin');
  const source = request.headers.get('Sec-Fetch-Site');
  if (url.origin !== site || !url.pathname.startsWith('/review-api/')) return deny(404);
  if ((origin && origin !== site) || (source && source !== 'same-origin')) return deny(403);
  if (request.headers.has('Upgrade')) return deny(405);
  const path = url.pathname.slice('/review-api'.length);
  const authorization = request.headers.get('Authorization');
  try {
    // Only the original staging login and session refresh may submit a body.
    if (logins.has(path)) {
      if (request.method !== logins.get(path)) return deny(405);
      const response = await env.AUTH.fetch(auth + path + url.search, {
        method: request.method, redirect: 'manual', body: request.body,
        headers: { 'Content-Type': 'application/json', ...(authorization && { Authorization: authorization }) },
      });
      if (!response.ok) return deny(response.status >= 400 ? response.status : 502);
      const user = await response.json();
      if (path === '/auth/verify-access-token') {
        const { id, name, email, grant, status } = user;
        return Response.json({ id, name, email, grant, status }, { headers });
      }
      return Response.json(user, { headers });
    }

    if (request.method !== 'GET') return deny(405);
    if (!/^\/(members|landing|projects|community|event|group|chat|admin)(\/[\w/-]*)?$/.test(path)
        || path.includes('/ws/') || path.includes('//')) return deny(404);
    if (!/^Bearer \S+$/.test(authorization || '')) return deny(401);
    const check = await env.AUTH.fetch(auth + '/auth/verify', {
      headers: { Authorization: authorization }, redirect: 'manual',
    });
    if (check.status !== 200) return deny([401, 403].includes(check.status) ? check.status : 503);
    const actor = await check.json();
    if (!actor.id || !actor.email || !['Administrator', 'Super', 'Root'].includes(actor.grant)) return deny(403);

    // Build a new internal request. Client headers, bearer tokens and cookies stay out.
    const read = suffix => env.REVIEW.fetch('https://review.internal/api/v1' + suffix + url.search, {
      headers: { 'X-Review-Email': encodeURIComponent(actor.email) }, redirect: 'manual',
    });
    let response = await read(path);
    if (response.status === 307) response = await read(path.endsWith('/') ? path.slice(0, -1) : path + '/');
    if (!response.ok) return deny(response.status >= 400 ? response.status : 502);
    return Response.json(sanitize(await response.json(), { extraImages: true }), { headers });
  } catch {
    return deny(503);
  }
}
