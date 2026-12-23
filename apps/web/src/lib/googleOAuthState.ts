const GOOGLE_OAUTH_STATE_KEY = 'google-oauth-state';

export function startGoogleOAuth(storage: Storage, crypto: Crypto): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  const state = Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
  storage.setItem(GOOGLE_OAUTH_STATE_KEY, state);
  return state;
}

export function consumeGoogleOAuthState(storage: Storage, state: string | null): boolean {
  const expected = storage.getItem(GOOGLE_OAUTH_STATE_KEY);
  storage.removeItem(GOOGLE_OAUTH_STATE_KEY);
  return !!expected && !!state && state === expected;
}
