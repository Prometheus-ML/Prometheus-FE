const url = 'https://prometheus-web-staging.pages.dev/review-data';

export async function onRequest({ request, env }) {
  const deny = status => new Response(null, { status, headers: { 'Cache-Control': 'private, no-store' } });
  if (request.url !== url || !env.REVIEW) return deny(404);
  if (request.method !== 'GET') return deny(405);
  const origin = request.headers.get('Origin');
  const site = request.headers.get('Sec-Fetch-Site');
  if ((origin && origin !== new URL(url).origin) || (site && site !== 'same-origin')) return deny(403);
  const authorization = request.headers.get('Authorization');
  if (!authorization) return deny(401);
  return env.REVIEW.fetch(url, { headers: { Authorization: authorization }, redirect: 'manual' });
}
