const test = require('node:test');
const assert = require('node:assert/strict');
const { ProjectApi } = require('../dist/index.cjs');

test('project lists distinguish one generation from all earlier generations', async () => {
  const paths = [];
  const api = new ProjectApi({ get: async path => paths.push(path) });
  await api.list({ gen: 4 });
  await api.list({ page: 2, size: 15, max_gen: 4, search: 'QA' });
  assert.deepEqual(paths, [
    '/projects?gen=4',
    '/projects?page=2&size=15&max_gen=4&search=QA',
  ]);
});
