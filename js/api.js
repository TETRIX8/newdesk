/* HTTP-клиент: токены JWT, автообновление access по refresh, единый формат ошибок.
   Ошибки бэкенда приходят в формате Problem Details (RFC 7807): {status, code, detail, errors}. */
import { API_BASE } from './config.js';

const KEY = 'desk.auth';
let auth = null;
try { auth = JSON.parse(localStorage.getItem(KEY)); } catch { auth = null; }

export const tokens = {
  get: () => auth,
  set(value) {
    auth = value;
    if (value) localStorage.setItem(KEY, JSON.stringify(value));
    else localStorage.removeItem(KEY);
  },
};

export class ApiError extends Error {
  constructor(status, body = {}) {
    super(body.detail || messageFor(status));
    this.status = status;
    this.code = body.code || '';
    this.errors = body.errors || null;
  }
  /* первая ошибка поля — для подсказки рядом с полем */
  field(name) {
    const v = this.errors?.[name];
    return Array.isArray(v) ? String(v[0]) : v ? String(v) : '';
  }
  /* текст для пользователя: ошибки полей, если есть, иначе detail */
  get text() {
    if (this.errors && typeof this.errors === 'object') {
      const parts = Object.values(this.errors).flat().map(String).filter(Boolean);
      if (parts.length) return parts.join(' ');
    }
    return this.message;
  }
}

function messageFor(status) {
  if (status === 0) return 'Нет связи с сервером. Проверьте интернет и попробуйте ещё раз.';
  if (status === 403) return 'Недостаточно прав для этого действия.';
  if (status === 404) return 'Не нашли — возможно, запись удалена или ссылка устарела.';
  if (status === 429) return 'Слишком много попыток. Подождите минуту и попробуйте снова.';
  if (status >= 500) return 'Сервер сейчас не отвечает. Попробуйте чуть позже.';
  return 'Не удалось выполнить запрос.';
}

let onExpired = () => {};
export const setOnExpired = fn => { onExpired = fn; };

let refreshing = null;
function refresh() {
  if (!auth?.refresh) return Promise.resolve(false);
  refreshing ||= fetch(API_BASE + '/auth/refresh/', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ refresh: auth.refresh }),
    signal: AbortSignal.timeout(30e3),
  })
    .then(async r => {
      if (!r.ok) return false;
      const d = await r.json();
      tokens.set({ ...auth, access: d.access, refresh: d.refresh || auth.refresh });
      return true;
    })
    .catch(() => false)
    .finally(() => setTimeout(() => { refreshing = null; }));
  return refreshing;
}

/* api('/tickets/', { method, body, form, query, auth }) */
export async function api(path, { method = 'GET', body, form, query, auth: withAuth = true, raw = false } = {}) {
  /* '/api/v1/…' (так бэкенд отдаёт download_url) — от корня сервера API, остальное — от API_BASE */
  const url = path.startsWith('http') ? new URL(path) : path.startsWith('/api/') ? new URL(path, API_BASE) : new URL(API_BASE + path);
  for (const [k, v] of Object.entries(query || {})) if (v !== undefined && v !== null && v !== '') url.searchParams.set(k, v);

  /* сервер может подвиснуть — не ждём бесконечно: 30 с на запрос, 2 мин на загрузку файла */
  const limit = form ? 120e3 : 30e3;
  const send = () => {
    const headers = { Accept: 'application/json' };
    if (withAuth && auth?.access) headers.Authorization = 'Bearer ' + auth.access;
    let payload;
    if (form) payload = form;
    else if (body !== undefined) { headers['Content-Type'] = 'application/json'; payload = JSON.stringify(body); }
    return fetch(url, { method, headers, body: payload, signal: AbortSignal.timeout(limit) });
  };
  const netError = e => new ApiError(0, e?.name === 'TimeoutError'
    ? { code: 'TIMEOUT', detail: method === 'GET' ? 'Сервер долго не отвечает. Попробуйте ещё раз.' : 'Сервер долго не отвечает. Обновите страницу и проверьте, сохранилось ли действие.' }
    : {});

  let r;
  try { r = await send(); } catch (e) { throw netError(e); }

  if (r.status === 401 && withAuth && auth?.refresh && await refresh()) {
    try { r = await send(); } catch (e) { throw netError(e); }
  }
  if (r.status === 401 && withAuth) {
    tokens.set(null);
    onExpired();
    throw new ApiError(401, { code: 'SESSION_EXPIRED', detail: 'Сессия завершилась. Войдите снова.' });
  }
  if (!r.ok) {
    let data = null;
    try { data = await r.json(); } catch { /* не JSON */ }
    throw new ApiError(r.status, data || {});
  }
  if (raw) return r;
  if (r.status === 204 || r.status === 205) return null;
  const type = r.headers.get('content-type') || '';
  return type.includes('json') ? r.json() : r.text();
}

/* Все страницы списка DRF ({count, next, results}). Остальные страницы — параллельно. */
export async function all(path, query = {}) {
  const first = await api(path, { query });
  if (!first || !Array.isArray(first.results)) return Array.isArray(first) ? first : [];
  const per = first.results.length || 1, pages = Math.ceil(first.count / per);
  const rest = await Promise.all(
    Array.from({ length: Math.max(0, pages - 1) }, (_, i) => api(path, { query: { ...query, page: i + 2 } }))
  );
  return first.results.concat(...rest.map(p => p.results));
}

/* Файл с авторизацией (скачивание вложений) → Blob */
export async function blob(path) {
  const r = await api(path, { raw: true });
  return r.blob();
}
