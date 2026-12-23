import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { onRequest } from './functions/review-data.js';
import worker, { directory, driveImageId } from './worker/directory.mjs';

const origin = 'https://prometheus-web-staging.pages.dev';
const url = origin + '/review-data';
const auth = { Authorization: 'Bearer qa-token' };
const forward = { headers: auth, redirect: 'manual' };

test('Drive images only accept a file link and discard its query string', () => {
  const id = 'QA_drive-1234567890';
  const link = 'https://drive.google.com/file/d/' + id + '/view';
  assert.equal(driveImageId(link), id);
  assert.equal(driveImageId(link + '?usp=sharing&resourcekey=private'), id);
  for (const bad of [null, '', link.replace('https:', 'http:'), link.replace('.com', '.com.invalid'),
    link.replace('.com', '.com@other.invalid'), link.replace(id, '../file'), link + '/edit']) {
    assert.equal(driveImageId(bad), null);
  }
});

test('directory selects only required fields and links visible records by position in both directions', t => {
  const db = new DatabaseSync(':memory:');
  t.after(() => db.close());
  db.exec(`
    CREATE TABLE member(id, name, gen, school, major, status, email, profile_image_url);
    INSERT INTO member VALUES ('m17','A',1,'X','Y','active','private',NULL),
      ('m19','B',2,'Z',NULL,'active','private','https://drive.google.com/file/d/QA_1234567890/view?usp=drive_link'),
      ('m22','Hidden',3,NULL,NULL,'blacklist','private','https://drive.google.com/file/d/QA_9876543210/view');
    CREATE TABLE project(id, title, gen, description, keywords, status,
      github_url, demo_url, thumbnail_url, panel_url, secret);
    INSERT INTO project VALUES
      (99,'Q',2,'Text',NULL,'active','https://user:private@example.invalid/repo','http://example.invalid',
       'https://other.invalid/file/d/QA_1234567890/view','https://drive.google.com/file/d/bad/view','private'),
      (77,'P',1,NULL,'["tag",5]','completed','https://github.com/qa/project','https://example.invalid/demo',
       'https://drive.google.com/file/d/QA_thumb-12345/view?resourcekey=private',
       'https://drive.google.com/file/d/QA_panel-12345/view?usp=sharing','private');
    CREATE TABLE project_like(project_id, member_id);
    INSERT INTO project_like VALUES (77,'m17'), (77,'m19');
    CREATE TABLE project_member(project_id, member_id, role, contribution, secret);
    INSERT INTO project_member VALUES (77,'m19','Lead','API','private'), (99,'m17','Design',NULL,'private'),
      (99,'m19','Dev','UI','private'), (77,'m22','Hidden','private','private'), (123,'m19',NULL,NULL,'private');
  `);
  const columns = [];
  const storage = { exec(sql) {
    const rows = db.prepare(sql).all();
    columns.push(Object.keys(rows[0]).sort());
    return rows;
  } };
  const data = directory(storage);
  assert.deepEqual(columns, [
    ['gen', 'id', 'major', 'name', 'profile_image_url', 'school'],
    ['demo_url', 'description', 'gen', 'github_url', 'id', 'keywords', 'like_count', 'panel_url', 'status', 'thumbnail_url', 'title'],
    ['contribution', 'member_id', 'project_id', 'role'],
  ]);
  for (const member of data.members) member.related.sort();
  assert.deepEqual(data, {
    members: [
      { title: 'B', gen: 2, description: 'Z', photoId: 'QA_1234567890', related: [0, 1] },
      { title: 'A', gen: 1, description: 'X / Y', photoId: null, related: [1] },
    ],
    projects: [
      {
        id: 77, title: 'P', gen: 1, description: '', status: 'completed', keywords: ['tag'],
        github_url: 'https://github.com/qa/project', demo_url: 'https://example.invalid/demo',
        thumbnail_url: 'https://lh3.googleusercontent.com/d/QA_thumb-12345=w640',
        panel_url: 'https://lh3.googleusercontent.com/d/QA_panel-12345=w1200',
        like_count: 2, related: [0],
        team: [{ id: 0, member_name: 'B', member_gen: 2, role: 'Lead', contribution: 'API' }],
      },
      {
        id: 99, title: 'Q', gen: 2, description: 'Text', status: 'active', keywords: [],
        github_url: null, demo_url: null, thumbnail_url: null, panel_url: null,
        like_count: 0, related: [0, 1],
        team: [
          { id: 0, member_name: 'B', member_gen: 2, role: 'Dev', contribution: 'UI' },
          { id: 1, member_name: 'A', member_gen: 1, role: 'Design', contribution: null },
        ],
      },
    ],
  });
  for (const bad of ['javascript:alert(1)', 'https://user@example.invalid/', '//example.invalid/', null]) {
    db.prepare('UPDATE project SET github_url = ?, demo_url = ?').run(bad, bad);
    const [project] = directory(storage).projects;
    assert.equal(project.github_url, null);
    assert.equal(project.demo_url, null);
  }
});

test('Pages rejects invalid requests before forwarding only the authorization header', async () => {
  const calls = [];
  const env = { REVIEW: { fetch(...args) { calls.push(args); return new Response(null, { status: 204 }); } } };
  for (const [status, path, headers, method] of [
    [404, url + '?x', auth], [405, url, auth, 'POST'], [401, url, {}],
    [403, url, { ...auth, Origin: 'https://other.invalid' }],
    [403, url, { ...auth, 'Sec-Fetch-Site': 'cross-site' }],
  ]) {
    const response = await onRequest({ request: new Request(path, { headers, method }), env });
    assert.equal(response.status, status);
    assert.equal(response.headers.get('cache-control'), 'private, no-store');
  }
  assert.equal(calls.length, 0);
  const headers = { ...auth, Origin: origin, 'Sec-Fetch-Site': 'same-origin', Cookie: 'private' };
  assert.equal((await onRequest({ request: new Request(url, { headers }), env })).status, 204);
  assert.deepEqual(calls, [[url, forward]]);
});

test('Worker accesses storage only for verified admins and never returns account details', async () => {
  const calls = [];
  const data = { members: [], projects: [] };
  let verified, reads = 0;
  const env = {
    AUTH: { fetch(...args) { calls.push(args); return verified; } },
    STORE: { getByName() { reads++; return { directory: () => data }; } },
  };
  const request = (headers = auth, method = 'GET', path = url) =>
    worker.fetch(new Request(path, { headers, method }), env);
  assert.equal((await request(auth, 'GET', url + '/')).status, 404);
  assert.equal((await request(auth, 'POST')).status, 405);
  assert.equal((await request({ Authorization: 'Basic QA' })).status, 401);
  assert.equal(calls.length, 0);
  for (const [status, user, expected] of [
    [200, { id: 'qa', grant: 'Member' }, 403], [200, { grant: 'Root' }, 403],
    [401, {}, 401], [403, {}, 403], [302, {}, 503], [500, {}, 503],
  ]) {
    verified = Response.json(user, { status });
    const response = await request();
    assert.equal(response.status, expected);
    assert.equal(await response.text(), '');
    assert.equal(response.headers.get('cache-control'), 'private, no-store');
  }
  assert.equal(reads, 0);
  for (const grant of ['Administrator', 'Super', 'Root']) {
    verified = Response.json({ id: 'qa', grant });
    const response = await request({ ...auth, Cookie: 'private' });
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('cache-control'), 'private, no-store');
    assert.deepEqual(await response.json(), data);
  }
  assert.equal(reads, 3);
  assert.equal(calls.length, 9);
  for (const args of calls) assert.deepEqual(args, [
    'https://prometheus-api-staging.qksksk785.workers.dev/api/v1/auth/verify', forward,
  ]);
});
