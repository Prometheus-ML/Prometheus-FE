import test from 'node:test';
import assert from 'node:assert/strict';
import { webcrypto } from 'node:crypto';
import { startGoogleOAuth, consumeGoogleOAuthState } from '../src/lib/googleOAuthState.ts';

function storage() {
  const values = new Map();
  return { setItem: (k, v) => values.set(k, v), getItem: k => values.get(k) ?? null, removeItem: k => values.delete(k) };
}

test('OAuth state is random and accepted only once in the originating session', () => {
  const first = storage();
  const second = storage();
  const state = startGoogleOAuth(first, webcrypto);
  assert.equal(state.length, 64);
  assert.notEqual(state, startGoogleOAuth(second, webcrypto));
  assert.equal(consumeGoogleOAuthState(first, state), true);
  assert.equal(consumeGoogleOAuthState(first, state), false);
});

test('missing or mismatched OAuth state fails closed and is consumed', () => {
  for (const value of [null, '', 'attacker-state']) {
    const session = storage();
    const state = startGoogleOAuth(session, webcrypto);
    assert.equal(consumeGoogleOAuthState(session, value), false);
    assert.equal(consumeGoogleOAuthState(session, state), false);
  }
  assert.equal(consumeGoogleOAuthState(storage(), 'attacker-state'), false);
});
