export function onRequest({ request, next }) {
  const url = new URL(request.url);
  if (url.hostname !== 'www.prometheus-ai.net') return next();

  url.protocol = 'https:';
  url.hostname = 'prometheus-ai.net';
  url.port = '';
  return Response.redirect(url, 301);
}
