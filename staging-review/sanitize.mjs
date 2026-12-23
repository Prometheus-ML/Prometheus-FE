// Keep only the file ID from the Drive and CDN formats emitted by useImage.
function image(value, size) {
  if (typeof value !== 'string') return null;
  const id = value.match(/^https:\/\/drive\.google\.com\/file\/d\/([A-Za-z0-9_-]{10,128})\/view(?:\?[^\s#]*)?$/)?.[1]
    ?? value.match(/^https:\/\/lh3\.googleusercontent\.com\/d\/([A-Za-z0-9_-]{10,128})(?:=[sw]\d{1,4}(?:-c)?)?$/)?.[1];
  return id ? 'https://lh3.googleusercontent.com/d/' + id + size : null;
}

const secret = /token|secret|password|privatekey|apikey|authorization|cookie|(?:google|apple)(?:user)?id|oauth|^qr|^(?:meta|metadata|blacklistreason|auth|authurl|nonce|jwt|code|authcode|verificationcode|attendancecode)$/;
const contact = /(?:email|emailaddress|phone|phonenumber|mobile|studentid|studentnumber|birthdate|birthday|dateofbirth|kakaoid|instagramid|contact)$/;
const links = new Set(['url', 'githuburl', 'demourl', 'github', 'notion', 'figma']);

function externalLink(value) {
  if (typeof value !== 'string' || !URL.canParse(value)) return null;
  const url = new URL(value);
  if (url.protocol !== 'https:' || url.username || url.password) return null;
  for (const key of url.searchParams.keys()) {
    if (secret.test(key.replace(/[_-]/g, '').toLowerCase())) return null;
  }
  return url.href;
}

export function sanitize(data, { mask = true, extraImages = false } = {}) {
  function visit(item, container) {
    if (Array.isArray(item)) return item.map(row => visit(row, container));
    if (!item || typeof item !== 'object') return item;

    // Group and project responses both have thumbnail_url.
    const project = container === 'projects' || container === 'project'
      || Object.hasOwn(item, 'panel_url') || (Object.hasOwn(item, 'title') && Object.hasOwn(item, 'gen'));
    const out = {};
    for (const [key, value] of Object.entries(item)) {
      const field = key.replace(/[_-]/g, '').toLowerCase();
      if (key === '__proto__' || secret.test(field)) continue;
      if (value == null) {
        out[key] = value;
      } else if (mask && contact.test(field)) {
        out[key] = typeof value === 'string' ? value.replace(/[^@.()-]/gu, '*') : null;
      } else if (links.has(field)) {
        out[key] = externalLink(value);
      } else if (/^(?:sender|member|author)?profileimage(?:url)?$/.test(field)) {
        out[key] = image(value, '=s128-c');
      } else if (field === 'panelurl') {
        out[key] = image(value, '=w1200');
      } else if (field === 'thumbnailurl' || field === 'groupthumbnailurl') {
        out[key] = extraImages || (field === 'thumbnailurl' && project) ? image(value, '=w640') : null;
      } else if (field === 'logourl' || field === 'imageurl') {
        out[key] = extraImages ? image(value, field === 'logourl' ? '=w320' : '=w800') : null;
      } else if (field === 'images') {
        out[key] = extraImages && !item.is_deleted && Array.isArray(value)
          ? value.map(url => image(url, '=w640')).filter(Boolean) : [];
      } else if (/(?:image|photo|avatar|logo|thumbnail|picture|panel)(?:url|link|src)?$|^fileurl$|^src$/.test(field)) {
        out[key] = null;
      } else {
        out[key] = visit(value, field);
      }
    }
    return out;
  }
  return visit(data);
}
