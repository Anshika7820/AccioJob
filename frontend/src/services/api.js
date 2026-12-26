const API_BASE = (import.meta.env.VITE_API_URL || '').replace(/\/+$/, '');

async function request(path, { method = 'GET', body, token } = {}) {
  const headers = {};
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(`${API_BASE}${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || `Request failed (${res.status})`);
    err.status = res.status;
    err.data = data;
    throw err;
  }
  return data;
}

export const api = {
  health: () => request('/api/health'),
  signup: (payload) => request('/api/auth/signup', { method: 'POST', body: payload }),
  login: (payload) => request('/api/auth/login', { method: 'POST', body: payload }),
  me: (token) => request('/api/auth/me', { token }),
  getMatches: () => request('/api/matches'),
  getMatchDetail: (matchId) => request(`/api/matches/${encodeURIComponent(matchId)}`),
  getBallsSince: (matchId, since = 0) =>
    request(`/api/matches/${encodeURIComponent(matchId)}/balls?since=${since}`),
  placePrediction: (matchId, payload, token) =>
    request(`/api/matches/${encodeURIComponent(matchId)}/predictions`, {
      method: 'POST',
      body: payload,
      token,
    }),
  getMyPredictions: (matchId, token) =>
    request(`/api/matches/${encodeURIComponent(matchId)}/predictions/me`, { token }),
  getLeaderboard: (matchId) =>
    request(`/api/matches/${encodeURIComponent(matchId)}/leaderboard`),
  getChat: (matchId) =>
    request(`/api/matches/${encodeURIComponent(matchId)}/chat`),
  sendChat: (matchId, text, token) =>
    request(`/api/matches/${encodeURIComponent(matchId)}/chat`, {
      method: 'POST',
      body: { text },
      token,
    }),
  askMatch: (matchId, question, token) =>
    request(`/api/matches/${encodeURIComponent(matchId)}/ask`, {
      method: 'POST',
      body: { question },
      token,
    }),
  simulate: (matchId, payload, token) =>
    request(`/api/matches/${encodeURIComponent(matchId)}/simulate`, {
      method: 'POST',
      body: payload,
      token,
    }),
  getAdminOverview: (token, matchId = 'demo') =>
    request(`/api/admin/overview?matchId=${encodeURIComponent(matchId)}`, { token }),
  deleteChatMessage: (messageId, token) =>
    request(`/api/admin/chat/${encodeURIComponent(messageId)}`, {
      method: 'DELETE',
      token,
    }),
  updateUserRole: (userId, role, token) =>
    request(`/api/admin/users/${encodeURIComponent(userId)}/role`, {
      method: 'PATCH',
      body: { role },
      token,
    }),
};
