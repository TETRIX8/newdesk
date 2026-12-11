/* Данные с сервера: загрузка, перевод ответов API в формат экранов, действия.
   Экраны читают кэш S.db синхронно; любое изменение идёт через API,
   после ответа кэш обновляется из ответа сервера и экран перерисовывается. */
import { api, all, blob, tokens, setOnExpired, ApiError } from './api.js';
import { S, STATUS, rerender, go, toast } from './core.js';

export { ApiError };

export const emptyDb = () => ({ users: [], locations: [], categories: [], tickets: [], notifications: [], seq: 0 });

/* ---------- сессия ---------- */
function mapMe(u) {
  return { id: u.id, name: u.full_name || u.email, email: u.email, phone: u.phone || '', roles: u.role_codes || [], status: u.status };
}
function setMe(u) {
  S.me = mapMe(u);
  upUser({ id: u.id, email: u.email, full_name: u.full_name, role_codes: u.role_codes, status: u.status, phone: u.phone });
}

setOnExpired(() => {
  if (!S.me) return;
  S.me = null; resetCache();
  sessionStorage.setItem('desk.flash', 'Сессия завершилась. Войдите снова — введённые данные черновика сохранены.');
  go('/login', true);
});

/* восстановить вход после перезагрузки страницы */
export async function boot() {
  if (!tokens.get()) return false;
  try { setMe(await api('/auth/me/')); return true; } catch (e) {
    tokens.set(null);
    if (e?.code === 'SESSION_EXPIRED') sessionStorage.setItem('desk.flash', 'Сессия завершилась. Войдите снова.');
    return false;
  }
}

export async function login(email, password) {
  const d = await api('/auth/login/', { method: 'POST', body: { email, password }, auth: false });
  tokens.set({ access: d.access, refresh: d.refresh });
  resetCache();
  setMe(d.user);
  return S.me;
}

export async function logout() {
  const t = tokens.get();
  try { if (t) await api('/auth/logout/', { method: 'POST', body: { refresh: t.refresh } }); } catch { /* всё равно выходим */ }
  tokens.set(null); S.me = null; resetCache();
  go('/login');
}

export const register = data => api('/auth/register/', { method: 'POST', body: data, auth: false });
export const consent = () => api('/consent/current/', { auth: false });

/* ---------- перевод ответов API ---------- */
const ICONS = { plumbing: 'droplet', electricity: 'zap', furniture: 'armchair', cleaning: 'spray-can', it: 'wifi', hvac: 'wind', doors: 'door-open' };
let L2S = null; /* «Новая» → new; считаем при первом обращении (циклический импорт с core.js) */
const label2status = v => (L2S ||= Object.fromEntries(Object.entries(STATUS).map(([k, x]) => [x, k])))[v];

/* пользователь из вложенного объекта {id, email, full_name}. Заявителю служба приходит без id — по роли. */
export function upUser(u) {
  if (!u) return null;
  const id = u.id ?? 'role:' + (u.full_name || 'Служба');
  let x = S.db.users.find(y => y.id === id);
  if (!x) { x = { id, name: '', email: '', phone: '', roles: [], status: 'active', hidden: u.id == null }; S.db.users.push(x); }
  x.name = u.full_name || u.email || x.name || '—';
  if (u.email) x.email = u.email;
  if (u.phone !== undefined) x.phone = u.phone || '';
  if (u.role_codes) x.roles = u.role_codes;
  if (u.status) x.status = u.status;
  return id;
}

function mapCategory(c) {
  return { id: c.id, name: c.name, slug: c.slug, parent: c.parent ?? null, active: c.is_active !== false, icon: c.parent ? undefined : ICONS[c.slug] || 'wrench' };
}
const mapLocation = l => ({ id: l.id, building: l.building, floor: l.floor, zone: l.zone, name: l.name, active: l.is_active !== false });

function mapEvent(e) {
  const st = v => (e.action === 'status_changed' ? label2status(v) || v : v);
  return { id: e.id, at: e.created_at, actor: upUser(e.actor), action: e.action, field: e.field_display || e.field, fieldCode: e.field,
    old: st(e.old_value), new: st(e.new_value), comment: e.comment, internal: e.is_internal, raw: true };
}

function mapTicket(d) {
  let t = S.db.tickets.find(x => x.id === d.id);
  if (!t) { t = { comments: [], history: [], attachments: [], links: [], detail: false, description: '', resolution: '', rating: null, rating_comment: '', reopen_count: 0, cancel_reason: '', completed_at: null, closed_at: null, started_at: null }; S.db.tickets.push(t); }
  Object.assign(t, {
    id: d.id, number: d.number, title: d.title, status: d.status, priority: d.priority,
    category: d.category ?? -1, category_name: d.category_name, location: d.location, location_name: d.location_name, location_detail: d.location_detail || '',
    applicant: upUser(d.applicant), assignee: upUser(d.assignee),
    created_at: d.created_at, reaction_due_at: d.reaction_due_at, due_at: d.due_at, reacted_at: d.reacted_at,
    is_overdue: d.is_overdue, is_reaction_overdue: d.is_reaction_overdue,
  });
  if (!t.detail) t.assigned_at = d.reacted_at;
  if ('description' in d) {
    Object.assign(t, {
      detail: true, description: d.description, resolution: d.resolution || '', rating: d.rating, reopen_count: d.reopen_count,
      cancel_reason: d.cancel_reason || '', assigned_at: d.assigned_at || d.reacted_at, completed_at: d.completed_at, closed_at: d.closed_at, updated_at: d.updated_at,
      comments: d.comments.map(c => ({ id: c.id, author: upUser(c.author), text: c.text, internal: c.is_internal, at: c.created_at })),
      attachments: d.attachments.map(a => ({ id: a.id, kind: a.kind, name: a.original_name, size: a.size, type: a.content_type, by: upUser(a.uploaded_by), at: a.created_at, dl: a.download_url, url: thumbs.get(a.id) || '' })),
      links: d.links.map(k => ({ id: k.id, target: k.target, kind: k.kind, number: k.target_number, title: k.target_title })),
      started_at: [...(d.history || [])].reverse().find(h => h.to_status === 'in_progress')?.created_at || null,
    });
    const closing = [...(d.history || [])].reverse().find(h => h.to_status === 'closed');
    if (closing?.comment) t.rating_comment = closing.comment;
  }
  return t;
}

/* ---------- загрузка ---------- */
const loaded = new Map(); // что и когда загружено: справочники держим всю сессию
const fresh = (k, ms) => loaded.has(k) && Date.now() - loaded.get(k) < ms;
export const has = k => loaded.has(k);
/* S.rev растёт, только когда ответ сервера отличается от прошлого — по нему решаем, перерисовывать ли экран */
const sigs = new Map();
/* новый вход или выход: всё, что знали о данных, забываем целиком */
function resetCache() { S.db = emptyDb(); loaded.clear(); sigs.clear(); S.unread = 0; S.rev++; }
function changed(key, data) {
  const sig = JSON.stringify(data);
  if (sigs.get(key) === sig) return false;
  sigs.set(key, sig); S.rev++;
  return true;
}

export async function ensureRefs(force = false) {
  if (!force && fresh('refs', 10 * 60e3)) return;
  const [cats, locs] = await Promise.all([all('/categories/'), all('/locations/')]);
  changed('refs', [cats, locs]);
  S.db.categories = [...cats.map(mapCategory), { id: -1, name: 'Другое', parent: null, icon: 'ellipsis', active: true, virtual: true }];
  S.db.locations = locs.map(mapLocation);
  loaded.set('refs', Date.now());
}

export async function ensureUsers(force = false) {
  if (!isStaffViewer() || (!force && fresh('users', 60e3))) return;
  const list = await all('/users/');
  changed('users', list);
  for (const u of list) upUser(u);
  loaded.set('users', Date.now());
}
const isStaffViewer = () => S.me?.roles.some(r => ['admin', 'dispatcher', 'manager'].includes(r));

/* Все доступные роли заявки. Бэкенд сам ограничивает видимость по роли. */
let ticketsInFlight = null;
export async function loadTickets({ maxAge = 3000 } = {}) {
  if (fresh('tickets', maxAge)) return;
  if (ticketsInFlight) return ticketsInFlight; // параллельные вызовы ждут один запрос
  ticketsInFlight = loadTicketsNow().finally(() => { ticketsInFlight = null; });
  return ticketsInFlight;
}
async function loadTicketsNow() {
  const list = await all('/tickets/', { ordering: '-created_at' });
  if (!changed('tickets', list) && S.db.tickets.length >= list.length) { loaded.set('tickets', Date.now()); return; }
  const ids = new Set(list.map(d => d.id));
  S.db.tickets = S.db.tickets.filter(t => ids.has(t.id));
  list.forEach(mapTicket);
  loaded.set('tickets', Date.now());
}

export async function loadTicket(id) {
  const [d, events] = await Promise.all([api(`/tickets/${id}/`), api(`/tickets/${id}/history/`)]);
  changed('t' + id, [d, events]);
  const t = mapTicket(d);
  t.history = events.map(mapEvent);
  return t;
}

export async function loadUnread() {
  try { const n = (await api('/notifications/unread-count/')).unread; if (n !== S.unread) { S.unread = n; S.rev++; } } catch { /* счётчик не критичен */ }
}

export async function loadNotifications() {
  const list = await all('/notifications/');
  changed('notifications', list);
  S.db.notifications = list.map(n => ({ id: n.id, user: S.me.id, type: n.type, ticket: n.ticket, number: n.ticket_number, title: n.title, body: n.body, actor: n.actor_name, at: n.created_at, read: n.is_read }));
  S.unread = S.db.notifications.filter(n => !n.read).length;
}

export async function loadPrefs() {
  const p = await api('/notifications/preferences/');
  S.me.prefs = { email: p.email, off: p.email_disabled_types || [], quiet: p.quiet_mode, qs: (p.quiet_start || '22:00').slice(0, 5), qe: (p.quiet_end || '08:00').slice(0, 5) };
}

/* ---------- вложения: миниатюры и скачивание через токен ---------- */
const thumbs = new Map();
export async function thumbUrl(att) {
  if (thumbs.has(att.id)) return thumbs.get(att.id);
  const url = URL.createObjectURL(await blob(att.dl));
  thumbs.set(att.id, url); att.url = url;
  return url;
}
export async function download(att) {
  const url = URL.createObjectURL(await blob(att.dl));
  Object.assign(document.createElement('a'), { href: url, download: att.name || 'file' }).click();
  setTimeout(() => URL.revokeObjectURL(url), 30e3);
}

/* ---------- действия с заявкой: каждое возвращает свежую заявку ---------- */
const post = (id, action, body) => api(`/tickets/${id}/${action}/`, { method: 'POST', body: body ?? {} });
const after = async (id, d) => { loaded.delete('tickets'); if (d) mapTicket(d); return loadTicket(id).catch(() => null); };

export const actions = {
  async create(d, files = []) {
    const t = mapTicket(await api('/tickets/', { method: 'POST', body: {
      title: d.title, description: d.description, location: d.location, location_detail: d.location_detail || '',
      category: d.category && d.category !== -1 ? d.category : null,
    } }));
    const failed = await uploadAll(t.id, 'before', files);
    return { t, failed };
  },
  edit: (t, patch) => api(`/tickets/${t.id}/`, { method: 'PATCH', body: patch }).then(d => after(t.id, d)),
  assign: (t, assigneeId) => post(t.id, 'assign', { assignee_id: assigneeId }).then(d => after(t.id, d)),
  start: t => post(t.id, 'start').then(d => after(t.id, d)),
  async complete(t, resolution, files = []) {
    const failed = await uploadAll(t.id, 'after', files);
    const d = await post(t.id, 'complete', { resolution });
    return { t: await after(t.id, d), failed };
  },
  reject: (t, reason) => post(t.id, 'reject', { reason }).then(d => { mapTicket(d); return d; }),
  confirm: (t, rating, comment) => post(t.id, 'confirm', { rating, comment }).then(d => after(t.id, d)),
  reopen: (t, reason) => post(t.id, 'reopen', { reason }).then(d => after(t.id, d)),
  cancel: (t, reason) => post(t.id, 'cancel', { reason }).then(d => after(t.id, d)),
  comment: (t, text, internal) => api(`/tickets/${t.id}/comments/`, { method: 'POST', body: { text, is_internal: !!internal } }).then(() => after(t.id)),
  link: (t, target, kind) => api(`/tickets/${t.id}/links/`, { method: 'POST', body: { target_id: target.id, kind } }).then(() => after(t.id)),
  async attach(t, kind, files) { const failed = await uploadAll(t.id, kind, files); await after(t.id); return failed; },
};

async function uploadAll(id, kind, files) {
  const failed = [];
  for (const f of files) {
    const form = new FormData();
    form.append('file', f.file || f, f.name);
    form.append('kind', kind);
    try { await api(`/tickets/${id}/attachments/`, { method: 'POST', form }); }
    catch (e) { failed.push(`«${f.name}»: ${e.text}`); }
  }
  return failed;
}

/* ---------- уведомления, профиль, пользователи, справочники ---------- */
export const notif = {
  read: n => api(`/notifications/${n.id}/read/`, { method: 'POST' }).then(() => { n.read = true; S.unread = Math.max(0, (S.unread || 1) - 1); }),
  readAll: () => api('/notifications/read-all/', { method: 'POST' }).then(() => { S.db.notifications.forEach(n => (n.read = true)); S.unread = 0; }),
};

export const profile = {
  save: data => api('/auth/me/', { method: 'PATCH', body: data }).then(setMe),
  savePrefs: p => api('/notifications/preferences/', { method: 'PATCH', body: {
    email: p.email, email_disabled_types: p.off, quiet_mode: p.quiet, quiet_start: p.quiet ? p.qs : null, quiet_end: p.quiet ? p.qe : null,
  } }).then(loadPrefs),
};

const ROLE_SET = ['employee', 'executor', 'admin'];
export const users = {
  approve: (u, role) => api(`/users/${u.id}/approve/`, { method: 'POST', body: { role } }).then(upUser),
  block: u => api(`/users/${u.id}/block/`, { method: 'POST' }).then(upUser),
  /* одна рабочая роль из трёх; «Сотрудник» (employee) остаётся у всех — по нему бэкенд разрешает подавать заявки */
  async setRole(u, role) {
    let last = null;
    if (!u.roles.includes(role)) last = await api(`/users/${u.id}/roles/`, { method: 'POST', body: { role } });
    for (const r of u.roles) if (r !== role && r !== 'employee' && ROLE_SET.concat(['dispatcher', 'manager']).includes(r)) last = await api(`/users/${u.id}/roles/${r}/`, { method: 'DELETE' });
    if (role !== 'employee' && !u.roles.includes('employee') && !(last?.role_codes || []).includes('employee')) last = await api(`/users/${u.id}/roles/`, { method: 'POST', body: { role: 'employee' } });
    if (last) upUser(last);
  },
};

/* ---------- отчёты с сервера ---------- */
/* период отчёта → date_from/date_to для API */
export function reportPeriod(q) {
  const p = ['7', '30', '90', 'all'].includes(q.p) ? q.p : '30';
  if (p === 'all') return {};
  const d = new Date(Date.now() - (+p - 1) * 864e5);
  return { date_from: d.toLocaleDateString('sv-SE') };
}


export async function loadReports(query) {
  const [summary, sla, cats, locs, execs] = await Promise.all(
    ['summary', 'sla', 'categories', 'locations', 'executors'].map(k => api(`/reports/${k}/`, { query }))
  );
  return { summary, sla, cats, locs, execs };
}
export async function exportCsv(query) {
  const r = await api('/reports/export/', { query, raw: true });
  const url = URL.createObjectURL(await r.blob());
  Object.assign(document.createElement('a'), { href: url, download: `zayavki-${new Date().toISOString().slice(0, 10)}.csv` }).click();
  setTimeout(() => URL.revokeObjectURL(url), 30e3);
}

/* общий обработчик ошибки действия: тост + true, если это сессия (форма уже уйдёт на вход) */
export function failToast(e) {
  if (e?.code === 'SESSION_EXPIRED') return true;
  toast(e instanceof ApiError ? e.text : 'Что-то пошло не так. Попробуйте ещё раз.');
  return false;
}
export { rerender };
