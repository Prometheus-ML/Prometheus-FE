export function onRequestGet({ request, params }) {
  const destination = new URL('/project-detail', request.url);
  destination.searchParams.set('id', params.id);
  return Response.redirect(destination, 301);
}
