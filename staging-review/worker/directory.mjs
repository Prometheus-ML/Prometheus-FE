// Do not forward stored URLs, sharing parameters or non-Drive hosts to the browser.
export function driveImageId(url) {
  return url?.match(/^https:\/\/drive\.google\.com\/file\/d\/([A-Za-z0-9_-]{10,128})\/view(?:\?[^\s#]*)?$/)?.[1] ?? null;
}

function projectImage(url, width) {
  const id = driveImageId(url);
  return id ? 'https://lh3.googleusercontent.com/d/' + id + '=w' + width : null;
}

function externalLink(value) {
  if (!value || !URL.canParse(value)) return null;
  const url = new URL(value);
  return url.protocol === 'https:' && !url.username && !url.password ? url.href : null;
}

// Public project IDs support deep links. Member IDs stay inside the object.
export function directory(sql) {
  const people = new Map();
  const works = new Map();
  const members = [];
  const projects = [];

  for (const row of sql.exec(`SELECT id, name, gen, school, major, profile_image_url FROM member
      WHERE status != 'blacklist' ORDER BY gen DESC, name, id`)) {
    people.set(row.id, members.length);
    members.push({
      title: row.name, gen: row.gen, description: [row.school, row.major].filter(Boolean).join(' / '),
      photoId: driveImageId(row.profile_image_url), related: [],
    });
  }
  for (const row of sql.exec(`SELECT p.id, p.title, p.gen, p.description, p.keywords, p.status,
      p.github_url, p.demo_url, p.thumbnail_url, p.panel_url, count(l.project_id) AS like_count
      FROM project p LEFT JOIN project_like l ON l.project_id = p.id
      GROUP BY p.id ORDER BY p.id`)) {
    works.set(row.id, projects.length);
    const keywords = JSON.parse(row.keywords || '[]');
    projects.push({
      id: row.id, title: row.title, gen: row.gen, description: row.description || '',
      keywords: Array.isArray(keywords) ? keywords.filter(word => typeof word === 'string') : [],
      status: row.status, like_count: row.like_count,
      github_url: externalLink(row.github_url), demo_url: externalLink(row.demo_url),
      thumbnail_url: projectImage(row.thumbnail_url, 640), panel_url: projectImage(row.panel_url, 1200),
      related: [], team: [],
    });
  }
  for (const row of sql.exec('SELECT project_id, member_id, role, contribution FROM project_member')) {
    const m = people.get(row.member_id);
    const p = works.get(row.project_id);
    if (m === undefined || p === undefined) continue;
    projects[p].team.push({
      id: m, member_name: members[m].title, member_gen: members[m].gen,
      role: row.role, contribution: row.contribution,
    });
    members[m].related.push(p);
  }
  for (const project of projects) {
    project.team.sort((a, b) => a.id - b.id);
    project.related = project.team.map(m => m.id);
  }
  return { members, projects };
}

const headers = {
  'Cache-Control': 'private, no-store',
  'X-Content-Type-Options': 'nosniff',
  'X-Robots-Tag': 'noindex, nofollow',
};
const deny = status => new Response(null, { status, headers });

export default {
  async fetch(request, env) {
    if (request.url !== 'https://prometheus-web-staging.pages.dev/review-data') return deny(404);
    if (request.method !== 'GET') return deny(405);
    const authorization = request.headers.get('Authorization');
    if (!/^Bearer \S+$/.test(authorization || '')) return deny(401);
    try {
      const auth = await env.AUTH.fetch('https://prometheus-api-staging.qksksk785.workers.dev/api/v1/auth/verify', {
        headers: { Authorization: authorization }, redirect: 'manual',
      });
      if (auth.status !== 200) return deny([401, 403].includes(auth.status) ? auth.status : 503);
      const user = await auth.json();
      if (!user.id || !['Administrator', 'Super', 'Root'].includes(user.grant)) return deny(403);
      const store = env.STORE.getByName('prometheus');
      return Response.json(await store.directory(), { headers });
    } catch {
      return deny(503);
    }
  },
};
