const test = require('node:test');
const assert = require('node:assert/strict');
const { GroupApi } = require('../dist/index.cjs');

test('owner and administrator use distinct group deletion routes', async () => {
  const calls = [];
  const group = new GroupApi({
    delete: async path => {
      calls.push(path);
      return { message: 'deleted' };
    },
  });
  assert.deepEqual(await group.deleteGroup(42), { message: 'deleted' });
  assert.deepEqual(await group.deleteGroupAdmin(43), { message: 'deleted' });
  assert.deepEqual(calls, ['/group/groups/42', '/admin/groups/43']);
});
