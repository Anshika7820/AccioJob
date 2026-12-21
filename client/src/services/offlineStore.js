const MATCH_CACHE_PREFIX = 'krikbuzz_match_cache_';
const AUTH_STORAGE_KEY = 'krikbuzz_auth_v1';

export function saveAuth(authData) {
  try {
    if (!authData) {
      localStorage.removeItem(AUTH_STORAGE_KEY);
    } else {
      localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(authData));
    }
  } catch {
    // Ignore storage quota errors
  }
}

export function loadAuth() {
  try {
    const raw = localStorage.getItem(AUTH_STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function saveMatchCache(matchId, payload) {
  try {
    localStorage.setItem(
      `${MATCH_CACHE_PREFIX}${matchId}`,
      JSON.stringify({ ...payload, cachedAt: Date.now() })
    );
  } catch {
    // Ignore storage quota errors
  }
}

export function loadMatchCache(matchId) {
  try {
    const raw = localStorage.getItem(`${MATCH_CACHE_PREFIX}${matchId}`);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}
