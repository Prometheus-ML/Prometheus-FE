import assert from 'node:assert/strict';
import test from 'node:test';
import { sanitize } from './sanitize.mjs';

const id = 'QA_drive-1234567890';
const drive = 'https://drive.google.com/file/d/' + id + '/view';
const cdn = 'https://lh3.googleusercontent.com/d/' + id;

test('credentials, identifiers and metadata never reach the response', () => {
  const data = { items: [{
    id: 3, attendance_code: 'private', has_attendance_code: true, is_attendance_code_required: false,
    qr_code: 'private', qrUrl: 'private', auth_code: 'private', client_secret: 'private',
    profile: { google_id: 'private', appleId: 'private', password_hash: 'private',
      accessToken: 'private', refresh_token: 'private', meta: { internal: 'private' }, gen: 1 },
  }], total: 1 };
  const original = structuredClone(data);
  for (const mask of [true, false]) {
    assert.deepEqual(sanitize(data, { mask }), { items: [{
      id: 3, has_attendance_code: true, is_attendance_code_required: false, profile: { gen: 1 },
    }], total: 1 });
  }
  assert.deepEqual(data, original);
});

test('masking keeps contact fields and the shape of nullable lists', () => {
  const row = {
    email: 'qa@example.org', student_id: 'A1234', birthdate: '2001-01-01', phone: '010-0000-0000',
    requester_kakao_id: 'ka', recipient_instagram_id: 'ig', history: ['team'], active_gens: [1, 2],
  };
  assert.deepEqual(sanitize([null, row, { phone: null }]), [null, {
    email: '**@*******.***', student_id: '*****', birthdate: '****-**-**', phone: '***-****-****',
    requester_kakao_id: '**', recipient_instagram_id: '**', history: ['team'], active_gens: [1, 2],
  }, { phone: null }]);
  assert.deepEqual(sanitize(row, { mask: false }), row);
});

test('profile and project images get fixed sizes without sharing parameters', () => {
  const data = {
    members: [{ profile_image_url: drive + '?usp=sharing&resourcekey=private' }],
    projects: [{ thumbnail_url: drive, panel_url: cdn + '=s800-c' }],
    items: [{ project: { thumbnail_url: drive } }],
  };
  const output = {
    members: [{ profile_image_url: cdn + '=s128-c' }],
    projects: [{ thumbnail_url: cdn + '=w640', panel_url: cdn + '=w1200' }],
    items: [{ project: { thumbnail_url: cdn + '=w640' } }],
  };
  assert.deepEqual(sanitize(data), output);
  assert.deepEqual(sanitize(output), output);
});

test('extra images are opt-in independently from contact masking', () => {
  const data = {
    groups: [{ name: 'group', thumbnail_url: drive }], group_thumbnail_url: drive,
    image_url: drive, logo_url: cdn + '=s800-c', images: [null, drive, 'https://other.invalid/b'],
    sender_profile_image: cdn, file_url: drive,
  };
  assert.deepEqual(sanitize(data, { mask: false }), {
    groups: [{ name: 'group', thumbnail_url: null }], group_thumbnail_url: null,
    image_url: null, logo_url: null, images: [], sender_profile_image: cdn + '=s128-c', file_url: null,
  });
  assert.deepEqual(sanitize(data, { extraImages: true }), {
    groups: [{ name: 'group', thumbnail_url: cdn + '=w640' }], group_thumbnail_url: cdn + '=w640',
    image_url: cdn + '=w800', logo_url: cdn + '=w320', images: [cdn + '=w640'], sender_profile_image: cdn + '=s128-c', file_url: null,
  });
});

test('image hosts, paths, IDs and input types must match the supported formats', () => {
  for (const url of [42, {}, [drive], '', 'data:image/png,foo', 'javascript:alert(1)',
    drive.replace('https:', 'http:'), drive.replace('.com', '.com.invalid'), drive.replace('.com', '.com@evil.invalid'),
    drive.replace(id, 'short'), drive.replace(id, 'a'.repeat(129)), drive.replace(id, '../' + id),
    drive.replace(id, id + '%2Fextra'), drive + '/edit', drive + '#fragment',
    cdn.replace('lh3.', 'other.'), cdn + '=s120-c/extra', cdn + '?key=private']) {
    assert.deepEqual(sanitize({ profile_image_url: url, panel_url: url, images: [url] }, { extraImages: true }),
      { profile_image_url: null, panel_url: null, images: [] });
  }
});

test('external links allow ordinary HTTPS and exclude credentials', () => {
  assert.deepEqual(sanitize({
    github_url: 'https://example.org/project', demo_url: 'javascript:alert(1)',
    url: 'https://user:private@example.org', github: 'https://example.org/?access_token=private',
  }), { github_url: 'https://example.org/project', demo_url: null, url: null, github: null });
});
