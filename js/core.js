/* Ядро: состояние, права, сроки SLA, действия, диалоги, маршруты, оболочка, плавные переходы. */
import { ROLES, ZONES, BUILDINGS, PRIORITY } from './data.js';
import { logout as apiLogout } from './store.js';
export { ROLES, ZONES, BUILDINGS, PRIORITY };

/* Данные живут на сервере (store.js), в браузере — только настройки вида и черновики. */
const UIKEY = 'desk.ui';
export const S = { db: { users: [], locations: [], categories: [], tickets: [], notifications: [], seq: 0 }, me: null, unread: 0, rev: 0, ui: { bg: 'shore', motion: 'on', drafts: {} } };
export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];

/* ---------- хранение ---------- */
export function load() {
  try { Object.assign(S.ui, JSON.parse(localStorage.getItem(UIKEY)) || {}); } catch { /* пусто */ }
}
export const saveUi = () => localStorage.setItem(UIKEY, JSON.stringify(S.ui));

/* ---------- справочники ---------- */
export const user = id => S.db.users.find(u => u.id === id);
export const loc = id => S.db.locations.find(l => l.id === id);
export const cat = id => S.db.categories.find(c => c.id === id) || (id === -1 || id == null ? { id: -1, name: 'Другое', parent: null, icon: 'ellipsis' } : { id, name: 'Категория', parent: null });
export const rootCat = id => { const c = cat(id); return c?.parent ? cat(c.parent) : c; };
export const ticket = id => S.db.tickets.find(t => t.id === +id);
export const locLabel = l => l ? `${BUILDINGS[l.building]}, ${l.floor} этаж` : '';
export const catIcon = id => rootCat(id)?.icon || 'wrench';
/* цвет категории: у каждого раздела свой (токены --cat-* в desk.css); подкатегории — цвета родителя */
const CAT_COLORS = ['plumbing', 'electricity', 'furniture', 'cleaning', 'it', 'hvac', 'doors'];
export function catKey(id) {
  const c = rootCat(id);
  if (!c || c.id === -1) return 'other';
  return CAT_COLORS.includes(c.slug) ? c.slug : CAT_COLORS[Math.abs(c.id) % CAT_COLORS.length];
}
export const catStyle = id => `--cc:var(--cat-${catKey(id)})`;
/* значок категории в цветной плашке — для строк списков */
export const catBadge = id => `<span class="ci" style="${catStyle(id)}" aria-hidden="true">${ic(catIcon(id), 's')}</span>`;

/* ---------- текст и формат ---------- */
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const ic = (n, cls = '') => `<svg class="ic ${cls}" aria-hidden="true"><use href="#i-${n}"/></svg>`;
const pad = n => String(n).padStart(2, '0');
const sod = d => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; };
export const dayDiff = iso => Math.round((sod(iso) - sod(Date.now())) / 864e5);
export const hm = iso => { const d = new Date(iso); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };
export const dateShort = iso => new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'short' }).format(new Date(iso)).replace('.', '');
export function when(iso) {
  const k = dayDiff(iso);
  return `${k === 0 ? 'сегодня' : k === -1 ? 'вчера' : k === 1 ? 'завтра' : dateShort(iso)}, ${hm(iso)}`;
}
export function ago(iso) {
  const m = Math.round((Date.now() - Date.parse(iso)) / 60e3);
  if (m < 1) return 'только что';
  if (m < 60) return `${m} мин назад`;
  if (m < 24 * 60) return `${Math.floor(m / 60)} ч назад`;
  return when(iso);
}
export function dur(ms) {
  const m = Math.max(1, Math.round(Math.abs(ms) / 60e3)), d = Math.floor(m / 1440), h = Math.floor(m % 1440 / 60), mm = m % 60;
  return d ? `${d} д ${h} ч` : h ? `${h} ч${mm ? ` ${mm} мин` : ''}` : `${mm} мин`;
}
export const plural = (n, a, b, c) => { const t = n % 10, h = n % 100; return t === 1 && h !== 11 ? a : t >= 2 && t <= 4 && (h < 12 || h > 14) ? b : c; };
export const initials = n => String(n || '?').split(/\s+/).map(w => w[0]).slice(0, 2).join('').toUpperCase();
export const avatar = (u, cls = '') => `<span class="avatar ${cls}" aria-hidden="true">${esc(initials(u?.name))}</span>`;
/* «пилюля» выбранного пункта; data-flip связывает её старое и новое место, и при перерисовке она перетекает */
export const pill = name => `<span class="pill" aria-hidden="true" data-flip="${name}"></span>`;
export const firstName = u => String(u?.name || '').split(' ')[0];
export const fsize = b => b > 1e6 ? (b / 1e6).toFixed(1).replace('.', ',') + ' МБ' : Math.max(1, Math.round(b / 1e3)) + ' КБ';

/* ---------- статусы ---------- */
export const STATUS = { new: 'Новая', assigned: 'Назначена', in_progress: 'В работе', done: 'Выполнена', reopened: 'Переоткрыта', closed: 'Закрыта', cancelled: 'Отменена' };
export const ACTIVE = ['new', 'assigned', 'in_progress', 'reopened'];
export const STEPS = ['new', 'assigned', 'in_progress', 'done', 'closed'];
export const KIND = { before: 'Фото «до»', after: 'Фото «после»', extra: 'Документы службы' };
export const LINK_KIND = { duplicate: 'Дубликат', related: 'Связанная', blocked_by: 'Ждёт другую заявку' };
export const chipSt = s => `<span class="st st-${s}">${STATUS[s]}</span>`;
export function chipPr(p) {
  const lvl = PRIORITY[p].lvl;
  const bars = [1, 2, 3, 4].map(i => `<rect x="${(i - 1) * 3.6}" y="${12 - i * 3}" width="2.6" height="${i * 3}" rx="1" fill="currentColor" opacity="${i <= lvl ? 1 : .25}"/>`).join('');
  return `<span class="pr pr-${p}"><svg viewBox="0 0 14 12" aria-hidden="true">${bars}</svg>${PRIORITY[p].l}</span>`;
}

/* ---------- сроки ---------- */
export function slaOf(t) {
  const now = Date.now();
  const part = (due, doneAt, start, live) => {
    if (!due) return { state: 'off', text: '—' };
    const d = Date.parse(due);
    if (doneAt) { const late = Date.parse(doneAt) - d; return late <= 0 ? { state: 'met', cls: 'ok', text: 'Вовремя', due } : { state: 'missed', cls: 'bad', text: `С опозданием на ${dur(late)}`, due }; }
    if (!live) return { state: 'off', cls: '', text: '—', due };
    const left = d - now, win = d - Date.parse(start);
    if (left < 0) return { state: 'over', cls: 'bad', text: `Просрочено на ${dur(left)}`, due };
    return { state: 'run', cls: left < Math.min(3600e3, win * .25) ? 'warn' : 'ok', text: `Осталось ${dur(left)}`, due };
  };
  const live = ACTIVE.includes(t.status);
  const reacted = ['new', 'reopened'].includes(t.status) ? null : t.reacted_at || t.assigned_at;
  const reStart = t.history.filter(e => e.new === 'reopened').at(-1)?.at || t.created_at;
  return {
    reaction: part(t.reaction_due_at, reacted, reStart, live && !reacted),
    exec: part(t.due_at, ['done', 'closed'].includes(t.status) ? t.completed_at : null, reStart, live),
  };
}
export const isOverdue = t => ACTIVE.includes(t.status) && Date.parse(t.due_at) < Date.now();
export const isReactOverdue = t => ['new', 'reopened'].includes(t.status) && Date.parse(t.reaction_due_at) < Date.now();
/* ближайший срок для списков: то, что сейчас горит */
export function dueLine(t) {
  const s = slaOf(t);
  if (['new', 'reopened'].includes(t.status) && s.reaction.state !== 'off') return { ...s.reaction, k: 'Реакция' };
  if (ACTIVE.includes(t.status)) return { ...s.exec, k: 'Выполнение' };
  if (t.status === 'done') return { cls: 'calm', text: 'Ждёт оценки', k: '' };
  if (t.status === 'closed') return t.completed_at ? { cls: s.exec.state === 'missed' ? 'bad' : 'calm', text: s.exec.state === 'missed' ? 'Закрыта с опозданием' : 'Закрыта вовремя', k: '' } : { cls: 'calm', text: 'Закрыта', k: '' };
  return { cls: 'calm', text: 'Отменена', k: '' };
}
export function dueHtml(t) {
  const d = dueLine(t);
  const icn = d.cls === 'bad' ? 'circle-alert' : d.cls === 'warn' ? 'clock' : d.cls === 'ok' ? 'clock' : 'check';
  const txt = d.k ? `${d.k}: ${d.text.charAt(0).toLowerCase() + d.text.slice(1)}` : d.text;
  return `<span class="due ${d.cls || 'calm'}">${ic(icn, 's')}<span>${esc(txt)}</span></span>`;
}
export function nextStep(t) {
  const me = S.me?.id, ap = user(t.applicant);
  /* заявителю исполнитель показывается по роли, без имени — как в бэкенде */
  const a = t.assignee && isApplicant() ? { name: 'Исполнитель' } : user(t.assignee);
  const mine = id => id === me;
  switch (t.status) {
    case 'new': case 'reopened': return { what: 'Назначить исполнителя', who: 'Администратор', mine: can.assign() };
    case 'assigned': return { what: 'Взять в работу', who: a?.name, mine: mine(t.assignee) };
    case 'in_progress': return { what: 'Выполнить работы', who: a?.name, mine: mine(t.assignee) };
    case 'done': return { what: 'Работы выполнены, проверить и закрыть', who: 'Администратор', mine: can.assign() };
    case 'closed': return { what: t.rating ? `Закрыта с оценкой ${t.rating} из 5` : 'Заявка закрыта', who: '', mine: false };
    default: return { what: 'Заявка отменена', who: '', mine: false };
  }
}

/* ---------- права ---------- */
export const has = (...r) => !!S.me && r.some(x => S.me.roles.includes(x));
export function primaryRole(u = S.me) { for (const r of ['admin', 'dispatcher', 'manager', 'executor', 'employee', 'guest']) if (u?.roles.includes(r)) return r; return 'guest'; }
/* По ТЗ три роли: заявитель (employee), исполнитель (executor), администратор (admin).
   Заявитель только подаёт заявки и видит свои; исполнитель видит назначенные ему;
   администратор видит всё, но заявки не создаёт. */
export const isAdmin = () => has('admin', 'dispatcher', 'manager');
export const isExecutor = () => !isAdmin() && has('executor');
export const isApplicant = () => !isAdmin() && !isExecutor();
export const can = {
  create: () => isApplicant(),
  assign: () => isAdmin(),
  reports: () => isAdmin(),
  users: () => isAdmin(),
  manageUsers: () => isAdmin(),
  allTickets: () => isAdmin(),
  staff: () => isAdmin() || isExecutor(),
  priority: () => isAdmin(),
  notifications: () => isAdmin() || isExecutor(),
};
export const canSee = t => can.allTickets() || (isExecutor() ? t.assignee === S.me.id : t.applicant === S.me.id);
export const visibleTickets = () => S.db.tickets.filter(canSee);
export function actionsFor(t) {
  if (isApplicant()) {
    if (t.applicant !== S.me.id || t.status !== 'done') return [];
    const A = [{ key: 'confirm', label: 'Принять работу', icon: 'star', primary: true }];
    if (t.reopen_count < 1) A.push({ key: 'reopen', label: 'Переоткрыть', icon: 'rotate-ccw' });
    return A;
  }
  if (!isAdmin()) return [];
  const me = S.me.id, st = t.status, A = [], admin = true, disp = true;
  const mineApp = t.applicant === me, mineAs = t.assignee === me;
  if ((disp || admin) && ['new', 'reopened'].includes(st)) A.push({ key: 'assign', label: 'Назначить исполнителя', icon: 'user-plus', primary: true });
  if ((disp || admin) && st === 'assigned') A.push({ key: 'assign', label: 'Переназначить', icon: 'user-plus' });
  if ((mineAs || admin) && t.assignee && ['assigned', 'reopened'].includes(st)) A.push({ key: 'start', label: 'Взять в работу', icon: 'play', primary: true });
  if ((mineAs || admin) && st === 'in_progress') A.push({ key: 'complete', label: 'Завершить работы', icon: 'check', primary: true });
  if ((mineApp || admin) && st === 'done') A.push({ key: 'confirm', label: 'Принять и оценить', icon: 'star', primary: true });
  if ((mineApp || admin) && st === 'done' && t.reopen_count < 1) A.push({ key: 'reopen', label: 'Переоткрыть', icon: 'rotate-ccw' });
  if ((mineAs || admin) && t.assignee && ['assigned', 'in_progress'].includes(st)) A.push({ key: 'reject', label: 'Отказаться от заявки', icon: 'arrow-left' });
  if ((disp || admin) && ACTIVE.includes(st)) A.push({ key: 'edit', label: 'Изменить заявку', icon: 'pencil' });
  if (disp || admin) A.push({ key: 'link', label: 'Связать с заявкой', icon: 'link' });
  if ((mineApp || disp || admin) && ACTIVE.includes(st)) A.push({ key: 'cancel', label: 'Отменить заявку', icon: 'ban', danger: true });
  return A;
}
export const canComment = t => !['closed', 'cancelled'].includes(t.status) && (isAdmin() || t.assignee === S.me.id || t.applicant === S.me.id);

/* Кнопки-прямоугольники исполнителя: Новая → В работе → Готово, и Отмена.
   «Новая» — заявка назначена, но ещё не начата. */
export const EXEC_STEPS = [
  { key: 'assigned', label: 'Новая', icon: 'inbox', of: ['assigned', 'reopened'] },
  { key: 'in_progress', label: 'В работе', icon: 'play', of: ['in_progress'] },
  { key: 'done', label: 'Готово', icon: 'check', of: ['done', 'closed'] },
  { key: 'cancelled', label: 'Отмена', icon: 'ban', of: ['cancelled'] },
];
/* какое действие запускает нажатие на кнопку статуса, или null, если сейчас нельзя */
export function execMove(t, key) {
  if (!isExecutor() || t.assignee !== S.me.id) return null;
  const st = t.status;
  if (key === 'in_progress' && ['assigned', 'reopened'].includes(st)) return 'start';
  if (key === 'done' && st === 'in_progress') return 'complete';
  if (key === 'cancelled' && ['assigned', 'in_progress'].includes(st)) return 'exec_cancel';
  return null;
}
export function execSteps(t, { compact = false } = {}) {
  return `<div class="xsteps${compact ? ' sm' : ''}" role="group" aria-label="Статус заявки ${esc(t.number)}">${EXEC_STEPS.map(s => {
    const cur = s.of.includes(t.status), move = execMove(t, s.key);
    return `<button type="button" class="xstep x-${s.key}${cur ? ' cur' : ''}" ${move ? `data-x="${move}" data-t="${t.id}"` : 'disabled'} ${cur ? 'aria-pressed="true"' : 'aria-pressed="false"'}>${ic(s.icon, 's')}<span>${s.label}</span></button>`;
  }).join('')}</div>`;
}
export function uploadKind(t) {
  const st = t.status, me = S.me.id;
  if (['closed', 'cancelled'].includes(st)) return null;
  if (isAdmin()) return st === 'in_progress' ? 'after' : ['new', 'assigned', 'reopened'].includes(st) ? 'before' : 'extra';
  if (t.assignee === me && st === 'in_progress') return 'after';
  if (t.applicant === me && ['new', 'assigned', 'reopened'].includes(st)) return 'before';
  if (has('dispatcher')) return 'extra';
  return null;
}

/* ---------- файлы: проверка как в бэкенде ---------- */
export const ACCEPT = 'image/jpeg,image/png,image/webp,image/heic,application/pdf,video/mp4,video/quicktime,video/webm';
export function fileProblem(f) {
  const video = f.type.startsWith('video/');
  if (!ACCEPT.split(',').includes(f.type)) return `«${f.name}»: такой формат не принимаем. Подойдут фото, PDF или видео MP4, MOV, WebM.`;
  if (f.size > (video ? 100e6 : 10e6)) return `«${f.name}» больше ${video ? '100' : '10'} МБ.`;
  return '';
}
export const toFile = f => ({ file: f, name: f.name, size: f.size, type: f.type, url: f.type.startsWith('image/') && !/heic/.test(f.type) ? URL.createObjectURL(f) : '' });

/* ---------- отклик: тост, диалог, меню ---------- */
let toastT, toastOutT;
function hideToast() {
  const t = $('#toast'); if (t.hidden) return;
  t.classList.add('out');
  clearTimeout(toastOutT); toastOutT = setTimeout(() => { t.hidden = true; t.classList.remove('out'); }, reducedMotion() ? 0 : 240);
}
export function toast(msg, undo) {
  const t = $('#toast');
  clearTimeout(toastT); clearTimeout(toastOutT);
  t.innerHTML = `<span>${esc(msg)}</span>${undo ? '<button type="button" id="undoBtn">Отменить</button>' : ''}`;
  /* перезапуск анимации появления, если тост уже на экране */
  t.classList.remove('out'); t.hidden = true; void t.offsetWidth; t.hidden = false;
  if (undo) $('#undoBtn').onclick = () => { hideToast(); undo(); };
  toastT = setTimeout(hideToast, undo ? 6000 : 3500);
}
export function announce(msg) { const l = $('#live'); l.textContent = ''; setTimeout(() => { l.textContent = msg; }, 40); }

export function dialog({ title, body, ok = 'Сохранить', okIcon = '', danger = false, wide = false, cancel = 'Отмена', onMount, onSubmit }) {
  const opener = document.activeElement;
  const d = document.createElement('dialog');
  d.className = 'dlg' + (wide ? ' wide' : '');
  d.setAttribute('aria-labelledby', 'dlgT');
  d.innerHTML = `<form novalidate><div class="dh"><h2 id="dlgT">${esc(title)}</h2><button type="button" class="ibtn" data-close aria-label="Закрыть">${ic('x')}</button></div>
    <div class="db">${body}<p class="err" id="dlgErr" role="alert"></p></div>
    <div class="df"><button type="button" class="btn ghost" data-close>${esc(cancel)}</button><button type="submit" class="btn ${danger ? 'danger solid' : 'pri'}">${okIcon ? ic(okIcon) : ''}${esc(ok)}</button></div></form>`;
  document.body.append(d);
  /* закрытие с анимацией: окно уходит вниз и тает, затем убирается */
  const close = () => {
    if (d.classList.contains('out')) return;
    if (reducedMotion()) { d.close(); return; }
    d.classList.add('out'); setTimeout(() => d.close(), 200);
  };
  d.addEventListener('cancel', e => { e.preventDefault(); close(); });
  d.addEventListener('close', () => { d.remove(); if (opener?.isConnected) opener.focus(); });
  $$('[data-close]', d).forEach(b => (b.onclick = close));
  let busy = false;
  d.querySelector('form').onsubmit = async e => {
    e.preventDefault();
    if (busy) return;
    $('#dlgErr', d).textContent = '';
    let r = onSubmit?.(d);
    if (r && typeof r.then === 'function') {
      const btn = d.querySelector('button[type=submit]'), label = btn.innerHTML;
      busy = true; btn.disabled = true; btn.setAttribute('aria-busy', 'true'); btn.innerHTML = '<span class="spin" aria-hidden="true"></span>Сохраняем…';
      try { r = await r; } catch (err) { r = err?.code === 'SESSION_EXPIRED' ? true : (err?.text || err?.message || 'Не удалось сохранить. Попробуйте ещё раз.'); }
      busy = false; if (d.isConnected) { btn.disabled = false; btn.removeAttribute('aria-busy'); btn.innerHTML = label; }
    }
    if (r === false) return;
    if (typeof r === 'string') { $('#dlgErr', d).textContent = r; return; }
    close();
  };
  d.showModal();
  onMount?.(d);
  return d;
}
export function fieldErr(input, msg) {
  input.setAttribute('aria-invalid', 'true');
  let e = input.parentElement.querySelector('.err');
  if (!e) { e = document.createElement('p'); e.className = 'err'; input.after(e); }
  e.id ||= 'e' + Math.random().toString(36).slice(2, 7); e.textContent = msg;
  input.setAttribute('aria-describedby', e.id); input.focus();
  input.addEventListener('input', () => { input.removeAttribute('aria-invalid'); e.textContent = ''; }, { once: true });
  return false;
}

/* Меню: на компьютере — карточка у кнопки, на телефоне — нижняя шторка с затемнением.
   head — необязательная шапка (например, кто вошёл). */
export function menu(anchor, items, { head = '' } = {}) {
  $('.menu')?.remove(); $('.menu-backdrop')?.remove();
  const sheet = matchMedia('(max-width: 760px)').matches;
  const m = document.createElement('div');
  m.className = 'menu' + (sheet ? ' sheet' : ''); m.setAttribute('role', 'menu');
  m.innerHTML = (sheet ? '<span class="grab" aria-hidden="true"></span>' : '') + head
    + items.map((it, i) => it === '-' ? '<hr>' : `<button type="button" role="menuitem" data-i="${i}" class="${it.danger ? 'danger' : ''}${it.current ? ' cur' : ''}">${ic(it.icon || 'chevron-right')}<span>${esc(it.label)}</span>${it.badge ? `<span class="badge">${it.badge}</span>` : ''}</button>`).join('');
  let shade = null;
  if (sheet) { shade = document.createElement('div'); shade.className = 'menu-backdrop'; document.body.append(shade); }
  document.body.append(m);
  if (!sheet) {
    const r = anchor.getBoundingClientRect(), w = m.offsetWidth, h = m.offsetHeight;
    const left = Math.max(8, Math.min(innerWidth - w - 8, r.right - w < 8 ? r.left : r.right - w)), up = r.bottom + h + 8 > innerHeight;
    m.style.left = left + 'px';
    m.style.top = (up ? Math.max(8, r.top - h - 6) : r.bottom + 6) + 'px';
    /* меню раскрывается от кнопки, которая его открыла */
    m.style.setProperty('--origin', `${Math.abs(left - r.left) < 2 ? 'left' : 'right'} ${up ? 'bottom' : 'top'}`);
  }
  const close = (refocus = true) => { m.remove(); shade?.remove(); document.removeEventListener('pointerdown', out, true); document.removeEventListener('keydown', key, true); if (refocus) anchor.focus(); };
  const out = e => { if (!m.contains(e.target)) close(false); };
  const key = e => {
    const bs = $$('button', m), i = bs.indexOf(document.activeElement);
    if (e.key === 'Escape') { e.preventDefault(); close(); }
    if (e.key === 'ArrowDown') { e.preventDefault(); bs[(i + 1) % bs.length].focus(); }
    if (e.key === 'ArrowUp') { e.preventDefault(); bs[(i - 1 + bs.length) % bs.length].focus(); }
    if (e.key === 'Tab') close(false);
  };
  setTimeout(() => { document.addEventListener('pointerdown', out, true); document.addEventListener('keydown', key, true); });
  $$('button', m).forEach(b => (b.onclick = () => { close(false); items[+b.dataset.i].onClick(); }));
  $('button', m)?.focus();
}

/* ---------- фон ---------- */
export const BGS = { shore: 'Берег', forest: 'Лес', fog: 'Туманный лес', sunset: 'Закат', none: 'Без видео' };
/* Анимации — настройка сайта (Профиль → «Анимации»), а не prefers-reduced-motion:
   Windows в режиме «наилучшее быстродействие» сообщает reduce и погасил бы всю плавность. */
export function reducedMotion() { return S.ui.motion === 'off'; }
export function applyBackground() {
  const p = new URLSearchParams(location.search);
  if (p.has('bg') && BGS[p.get('bg')]) S.ui.bg = p.get('bg');
  document.documentElement.classList.toggle('still', reducedMotion());
  document.documentElement.classList.toggle('lite', lowPower());
  const name = S.ui.bg, cur = $('.bgvideo');
  if (cur?.dataset.bg === name + reducedMotion()) return;
  cur?.remove();
  document.body.classList.toggle('has-video', name !== 'none');
  if (name === 'none') return;
  if (name === 'custom') {
    const img = new Image(); img.className='bgvideo'; img.alt=''; img.src=localStorage.getItem('campus-photo') || ''; document.body.prepend(img); return;
  }
  const v = document.createElement('video');
  const live = !reducedMotion() && !lowPower();
  Object.assign(v, { className: 'bgvideo', muted: true, loop: true, playsInline: true, preload: live ? 'auto' : 'none', poster: `assets/bg/${name}.jpg` });
  v.dataset.bg = name + reducedMotion(); v.setAttribute('aria-hidden', 'true'); v.setAttribute('muted', '');
  if (live) { v.autoplay = true; v.src = `assets/bg/${name}.mp4`; }
  document.body.prepend(v);
}

/* Производительность фона. Стекло размывает то, что под ним, и при играющем видео
   размытие пересчитывается на каждом кадре — прокрутка проседала до ~7 к/с.
   Видео ставим на паузу во время прокрутки и в скрытой вкладке, на телефонах и слабых
   устройствах показываем его же первый кадр (poster) — вид тот же, нагрузки нет. */
export function lowPower() {
  const n = navigator, coarsePhone = matchMedia('(pointer: coarse)').matches && Math.min(innerWidth, innerHeight) <= 820;
  return coarsePhone || (n.hardwareConcurrency || 8) <= 4 || (n.deviceMemory || 8) <= 4 || !!n.connection?.saveData;
}
let resumeT = 0;
const bgVideo = () => { const v = $('video.bgvideo'); return v?.src ? v : null; };
function holdVideo(ms = 450) {
  const v = bgVideo(); if (!v) return;
  if (!v.paused) v.pause();
  clearTimeout(resumeT);
  resumeT = setTimeout(() => { if (!document.hidden && bgVideo() === v) v.play().catch(() => {}); }, ms);
}
addEventListener('scroll', () => holdVideo(), { capture: true, passive: true });
addEventListener('wheel', () => holdVideo(), { passive: true });
addEventListener('touchmove', () => holdVideo(700), { passive: true });
document.addEventListener('visibilitychange', () => { const v = bgVideo(); if (!v) return; if (document.hidden) v.pause(); else v.play().catch(() => {}); });

/* ---------- маршруты ---------- */
const routes = [];
export function route(path, view, opt = {}) {
  const keys = [];
  const re = new RegExp('^' + path.replace(/:(\w+)/g, (_, k) => { keys.push(k); return '([^/]+)'; }) + '/?$');
  routes.push({ path, re, keys, view, ...opt });
}
export function parseHash() {
  const h = decodeURI(location.hash.slice(1)) || '/';
  const [p, q = ''] = h.split('?');
  return { path: p || '/', query: Object.fromEntries(new URLSearchParams(q)) };
}
export function go(h, replace = false) {
  if (replace) { history.replaceState(null, '', '#' + h); rerender({ nav: true }); }
  else location.hash = h;
}
export function setQuery(q) {
  const { path } = parseHash();
  const s = new URLSearchParams(Object.entries(q).filter(([, v]) => v !== '' && v != null && v !== false)).toString();
  history.replaceState(null, '', '#' + path + (s ? '?' + s : ''));
}

/* ---------- оболочка ---------- */
const NAV = [
  { h: '/', l: 'Обзор', i: 'house', show: () => isAdmin() },
  { h: '/tickets', l: 'Заявки', i: 'clipboard-list' },
  { h: '/new', l: 'Создать', i: 'plus', show: () => can.create() },
  { h: '/map', l: 'Карта', i: 'map', show: () => isAdmin() },
  { h: '/reports', l: 'Отчёты', i: 'chart-column', show: () => can.reports() },
  { h: '/users', l: 'Пользователи', i: 'users', show: () => can.users(), badge: () => S.db.users.filter(u => u.status === 'pending_approval').length },
];
export const unread = () => S.unread || 0;
const navLink = (n, cur, pillName) => {
  const b = n.badge?.();
  return `<a class="nav" href="#${n.h}" ${cur ? 'aria-current="page"' : ''} title="${n.l}">${cur ? pill(pillName) : ''}${ic(n.i)}<span class="nav-l">${n.l}</span>${b ? `<span class="badge" aria-label="${b} ждут подтверждения">${b}</span>` : ''}</a>`;
};
const strip = s => String(s || '').replace(/<[^>]+>/g, '');
const wallHtml = () => `<section popover id="wall" aria-labelledby="wallH">
  <div class="wall-h"><h2 id="wallH">Оформление</h2><button type="button" class="ibtn" popovertarget="wall" popovertargetaction="hide" aria-label="Закрыть">${ic('x')}</button></div>
  <label for="glass-range">Прозрачность стекла <output id="glass-value" for="glass-range"></output></label><input id="glass-range" type="range" min="0" max="100" step="1">
  <h3>Фон</h3><div class="wall-grid">${Object.entries(BGS).map(([k, label]) => `<button type="button" data-wall="${k}" aria-pressed="${S.ui.bg === k}"><span style="${k === 'none' ? '' : `background-image:url(assets/bg/${k}.jpg)`}"></span>${label}</button>`).join('')}</div>
  <label class="wall-file">Загрузить своё фото — JPEG, PNG или WebP до 15 МБ<input id="wall-file" type="file" accept="image/jpeg,image/png,image/webp"></label>
</section>`;
function shellHtml(r, v, path) {
  const navs = NAV.filter(n => !n.show || n.show());
  const cur = r.nav || path;
  const isCur = h => h === '/' ? cur === '/' : cur.startsWith(h);
  const u = unread();
  /* нижняя панель телефона: основные разделы, «Создать» — первой; остальное — в «Ещё» (только если оно есть).
     Уведомления сюда не добавляем: колокольчик уже есть в шапке */
  const TAB_ORDER = ['/new', '/', '/tickets', '/map'];
  const tabs = navs.filter(n => TAB_ORDER.includes(n.h)).sort((a, b) => TAB_ORDER.indexOf(a.h) - TAB_ORDER.indexOf(b.h));
  const extra = navs.filter(n => !tabs.includes(n));
  const railOff = railHidden(), railL = railOff ? 'Развернуть меню' : 'Свернуть меню';
  const bell = can.notifications() ? `<a class="ibtn bell${isCur('/notifications') ? ' on' : ''}" href="#/notifications" aria-label="Уведомления${u ? `, ${u} непрочитанных` : ''}" title="Уведомления">${ic('bell')}${u ? `<span class="badge" aria-hidden="true">${u > 99 ? '99+' : u}</span>` : ''}</a>` : '';
  const meLabel = `${esc(S.me.name)} — профиль и настройки`;
  const title = strip(v.title); /* v.title — уже экранированный HTML */
  return `<a class="skip" href="#page">Перейти к содержимому</a>
  <div class="shell${railOff ? ' rail-off' : ''}">
    <aside class="rail" aria-label="Разделы" id="rail">
      <a class="brand" href="#/" aria-label="Campus Desk, на главную"><span class="logo" aria-hidden="true"><img src="assets/hd.svg?v=1" alt=""></span><span class="brand-t"><b>Campus Desk</b><small>Служба АХО кампуса</small></span></a>
      <nav class="navs" aria-label="Основные разделы">${navs.map(n => navLink(n, isCur(n.h), 'nav-pill')).join('')}</nav>
      <div class="rail-foot"><button type="button" class="me-card me-btn" aria-haspopup="menu" aria-label="${meLabel}">${avatar(S.me)}<span class="me-t"><b>${esc(S.me.name)}</b><small>${esc(ROLES[primaryRole()])}</small></span>${ic('chevron-down', 's')}</button></div>
    </aside>
    <div class="main">
      <header class="top">
        <button type="button" class="ibtn rail-btn" id="railBtn" aria-controls="rail" aria-expanded="${!railOff}" aria-label="${railL}" title="${railL}">${ic('panel-left')}</button>
        <a class="brand-m" href="#/" aria-label="Campus Desk, на главную"><span class="logo" aria-hidden="true"><img src="assets/hd.svg?v=1" alt=""></span></a>
        <div class="tb-path">${v.crumbs ? `<nav class="crumbs" aria-label="Путь">${v.crumbs}</nav>` : ''}${title ? `<span class="tb-title" aria-hidden="true">${v.crumbs ? ic('chevron-right', 's') : ''}<span>${title}</span></span>` : ''}</div>
        ${v.search === false ? '' : `<form class="search" role="search" id="gsearch"><label class="sr-only" for="gq">Найти заявку по номеру или теме</label>${ic('search', 's')}<input id="gq" type="search" placeholder="Номер или тема заявки" autocomplete="off" value="${esc(path === '/tickets' ? parseHash().query.q || '' : '')}"></form>`}
        <div class="top-tools">${v.search === false ? '' : `<button type="button" class="ibtn" id="searchBtn" aria-label="Поиск заявки">${ic('search')}</button>`}<button type="button" class="ibtn theme-toggle"></button>${bell}<button type="button" class="me-mini me-btn" aria-haspopup="menu" aria-label="${meLabel}">${avatar(S.me)}</button></div>
      </header>
      <main class="page${v.mbar ? ' has-mbar' : ''}" id="page" tabindex="-1">
        ${v.title || v.action ? `<header class="phead"><div class="phead-t"><h1 ${v.h1id ? `id="${v.h1id}" tabindex="-1"` : ''}>${v.title}</h1>${v.sub ? `<p class="sub">${v.sub}</p>` : ''}</div>${v.action ? `<div class="phead-a">${v.action}</div>` : ''}</header>` : ''}
        ${v.html}
      </main>
    </div>
  </div>
  ${v.mbar ? `<div class="mbar">${v.mbar}</div>` : ''}
  <nav class="tabbar" aria-label="Разделы">${tabs.map(n => navLink({ ...n, badge: null }, isCur(n.h), 'tab-pill')).join('')}${extra.length ? `<button type="button" class="nav${extra.some(n => isCur(n.h)) ? ' on' : ''}" id="moreBtn" aria-haspopup="menu">${extra.some(n => isCur(n.h)) ? pill('tab-pill') : ''}${ic('ellipsis')}<span>Ещё</span>${extra.some(n => n.badge?.()) ? '<span class="dot" aria-hidden="true"></span>' : ''}</button>` : ''}</nav>
  ${wallHtml()}`;
}
/* боковое меню на компьютере сворачивается до значков; по умолчанию развёрнуто */
const railHidden = () => S.ui.rail === 'off';
function toggleRail() {
  S.ui.rail = railHidden() ? 'on' : 'off'; saveUi();
  const off = railHidden(), b = $('#railBtn');
  $('.shell')?.classList.toggle('rail-off', off);
  if (b) { b.setAttribute('aria-expanded', String(!off)); b.ariaLabel = b.title = off ? 'Развернуть меню' : 'Свернуть меню'; }
}
/* смена темы: новая тема раскрывается кругом от кнопки */
export function toggleTheme(from) {
  const swap = () => { S.ui.theme = S.ui.theme === 'light' ? 'dark' : 'light'; saveUi(); paintTheme(); };
  if (!canAnimate()) return swap();
  const r = from?.getBoundingClientRect?.();
  const x = r ? r.left + r.width / 2 : from?.clientX ?? innerWidth - 40, y = r ? r.top + r.height / 2 : from?.clientY ?? 40;
  const rad = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
  const de = document.documentElement; de.dataset.vt = 'theme';
  const vt = document.startViewTransition(swap);
  vt.ready.then(() => de.animate({ clipPath: [`circle(0 at ${x}px ${y}px)`, `circle(${rad}px at ${x}px ${y}px)`] }, { duration: 650, easing: 'cubic-bezier(.4, 0, .2, 1)', pseudoElement: '::view-transition-new(root)' })).catch(() => {});
  vt.finished.catch(() => {}).finally(() => { if (de.dataset.vt === 'theme') delete de.dataset.vt; });
}
function paintTheme() {
  const light = S.ui.theme === 'light';
  document.documentElement.dataset.theme = light ? 'light' : 'dark';
  const label = light ? 'Тёмная тема' : 'Светлая тема';
  $$('.theme-toggle').forEach(t => { t.innerHTML = ic(light ? 'moon' : 'sun'); t.setAttribute('aria-label', label); t.title = label; });
}
/* плавные переходы возможны: браузер умеет View Transitions, анимации не выключены, вкладка видна */
const canAnimate = () => !!document.startViewTransition && !reducedMotion() && !document.hidden;
/* профиль: кто вошёл, настройки вида и выход — всё в одном месте */
function meMenu(anchor) {
  const light = S.ui.theme === 'light';
  const head = `<div class="menu-head">${avatar(S.me, 'l')}<span><b>${esc(S.me.name)}</b><small>${esc(ROLES[primaryRole()])} · ${esc(S.me.email)}</small></span></div><hr>`;
  menu(anchor, [
    { label: 'Профиль и настройки', icon: 'user', onClick: () => go('/profile') },
    /* на компьютере тема переключается значком в шапке; на телефоне шапка тесная — пункт остаётся здесь */
    ...(narrowScreen.matches ? [{ label: light ? 'Тёмная тема' : 'Светлая тема', icon: light ? 'moon' : 'sun', onClick: () => toggleTheme(anchor) }] : []),
    { label: 'Фон и прозрачность', icon: 'image', onClick: () => $('#wall')?.showPopover() },
    '-',
    { label: 'Выйти', icon: 'log-out', danger: true, onClick: logout },
  ], { head });
}
function moreMenu(anchor) {
  const { path } = parseHash();
  const tabs = ['/new', '/', '/tickets', '/map'];
  menu(anchor, NAV.filter(n => (!n.show || n.show()) && !tabs.includes(n.h)).map(n => ({ label: n.l, icon: n.i, badge: n.badge?.(), current: path.startsWith(n.h), onClick: () => go(n.h) })));
}
export const logout = () => apiLogout();

/* ---------- отрисовка ---------- */
let lastPath = null, lastHash = null, renderSeq = 0, pending = null, enterT = 0;
/* пока данные едут — скелет экрана с мягким переливом, а не пустота со спиннером */
const loadingView = () => ({ title: '', html: `<div class="skel" role="status" aria-live="polite"><span class="sr-only">Загружаем данные…</span><div class="sk sk-h"></div><div class="sk sk-s"></div><div class="sk-row"><div class="sk sk-card"></div><div class="sk sk-card"></div><div class="sk sk-card"></div></div><div class="sk sk-block"></div></div>` });
function errorView(e) {
  const offline = e?.status === 0;
  return { title: offline ? 'Нет связи' : 'Не получилось загрузить', html: `<section class="panel state" role="alert">${ic(offline ? 'wifi' : 'circle-alert', 'l')}<h2>${offline ? 'Сервер недоступен' : 'Ошибка загрузки'}</h2><p>${esc(e?.text || e?.message || 'Попробуйте ещё раз.')}</p><button type="button" class="btn pri" id="retryLoad">${ic('refresh-cw')}Повторить</button></section>`,
    bind() { $('#retryLoad').onclick = () => rerender({ reload: true }); } };
}
export async function rerender(opt = {}) {
  const seq = ++renderSeq;
  const { path, query } = parseHash();
  let r = null, params = {};
  for (const x of routes) { const m = path.match(x.re); if (m) { r = x; x.keys.forEach((k, i) => (params[k] = decodeURIComponent(m[i + 1]))); break; } }
  if (!r?.public && !S.me) { go('/login', true); return; }
  if (r?.public && S.me) { go('/', true); return; }
  if (S.me && path === '/' && !isAdmin()) { history.replaceState(null, '', '#/tickets'); return rerender(opt); }
  const ctx = { path, params, query, rerender };
  const navChanged = path !== lastPath; lastPath = path;
  const queryChanged = location.hash !== lastHash; lastHash = location.hash;
  /* как сменить экран: 'page' — другой раздел (старый экран тает, блоки поднимаются по очереди),
     'soft' — тот же экран с другой вкладкой или фильтром, null — тихое обновление данных без анимации */
  const mode = opt.initial || navChanged ? 'page' : queryChanged || opt.soft ? 'soft' : null;
  let failed = null;
  const allowed = r && !((r.roles && !r.roles.some(x => has(x))) || (r.deny && r.deny.some(x => has(x))));
  if (S.me && allowed && !r.public && (navChanged || opt.reload || (r.reloadOnQuery && queryChanged))) {
    if (can.notifications()) refreshQuietly(path, import('./store.js').then(m => m.loadUnread()));
    if (r.load && !opt.reload && r.swr?.(ctx)) {
      /* данные уже есть в памяти — показываем сразу, свежие подтянем в фоне */
      refreshQuietly(path, Promise.resolve().then(() => r.load(ctx)));
    } else if (r.load) {
      const slow = setTimeout(() => { if (seq === renderSeq) paint(r, loadingView(), path, mode, null, seq); }, 160);
      const promise = Promise.resolve().then(() => r.load(ctx));
      pending = { path, promise };
      try { await promise; } catch (e) { failed = e; }
      if (pending?.promise === promise) pending = null;
      clearTimeout(slow);
      if (seq !== renderSeq || !S.me) return;
      if (failed?.code === 'SESSION_EXPIRED') return;
    }
  } else if (pending?.path === path) {
    /* этот экран ещё грузится — любая другая перерисовка ждёт ту же загрузку, а не рисует пустоту */
    try { await pending.promise; } catch (e) { failed = e; }
    if (seq !== renderSeq || !S.me) return;
    if (failed?.code === 'SESSION_EXPIRED') return;
  }
  const keep = navChanged ? null : document.activeElement?.id;
  const wy = navChanged ? 0 : scrollY;
  let v;
  const more = () => import('./views-more.js');
  if (!r) v = (await more()).notFound(ctx);
  else if ((r.roles && !r.roles.some(x => has(x))) || (r.deny && r.deny.some(x => has(x)))) v = (await more()).forbidden(ctx, r);
  else if (failed?.status === 403) v = (await more()).forbidden(ctx, null, failed.text, 'Нет доступа');
  else if (failed?.status === 404) v = (await more()).notFound(ctx, 'Такой записи нет. Возможно, ссылка устарела.');
  else if (failed) v = errorView(failed);
  else v = await r.view(ctx);
  if (seq !== renderSeq) return;
  await paint(r, v, path, mode, () => {
    v.bind?.(ctx);
    window.scrollTo(0, wy);
    const f = opt.focus ? document.getElementById(opt.focus) : keep && document.getElementById(keep);
    if (f) f.focus({ preventScroll: !opt.focus });
    else if (navChanged && !opt.initial) (v.h1id ? document.getElementById(v.h1id) : $('#page') || $('h1'))?.focus({ preventScroll: true });
    if (mode === 'page') countUp();
  }, seq);
}
/* фоновое обновление: перерисовать, только если данные изменились и пользователь всё ещё здесь */
/* пока человек нажимает, листает или печатает — не трогаем экран: перерисовка «выдернула» бы кнопку из-под пальца */
let lastTouch = 0;
for (const ev of ['pointerdown', 'keydown', 'wheel', 'touchstart', 'scroll']) addEventListener(ev, () => { lastTouch = Date.now(); }, { capture: true, passive: true });
function refreshQuietly(path, promise) {
  const rev = S.rev;
  const apply = (tries = 0) => {
    if (S.rev === rev || !S.me || parseHash().path !== path || pending?.path === path) return;
    const a = document.activeElement;
    const typing = a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) && a.closest('#newF, .composer, #filt') && a.value;
    const busy = Date.now() - lastTouch < 1500 || document.querySelector('dialog[open], .menu, [aria-busy="true"]') || typing;
    if (busy) { if (tries < 40) setTimeout(() => apply(tries + 1), 1500); return; }
    rerender();
  };
  promise.then(() => apply(), () => {});
}
/* Смена экрана. С View Transitions старый экран снимается «снимком» и тает поверх нового.
   Пилюли меню, вкладок и сегментов (data-flip) перетекают со старого места на новое (FLIP) —
   они остаются под текстом, поэтому подпись не пропадает.
   after() — привязка обработчиков, прокрутка и фокус: выполняются сразу после замены разметки. */
function paint(r, v, path, mode, after, seq) {
  return transition(mode, () => {
    /* пока переход ждал кадра, могла начаться более свежая отрисовка — устаревший экран не ставим */
    if (seq && seq !== renderSeq) return;
    const root = $('#app'), was = mode ? flipRects() : null;
    root.classList.toggle('enter', mode === 'page');
    root.innerHTML = r?.public ? v.html : shellHtml(r || {}, v, path);
    document.title = `${strip(v.docTitle || v.title)} · Campus Desk`.replace(/^ · /, '');
    bindShell();
    try { after?.(); } catch (e) { console.error(e); }
    onScroll();
    if (was) flipPlay(was);
    clearTimeout(enterT);
    if (mode === 'page') enterT = setTimeout(() => root.classList.remove('enter'), 1500);
  });
}
const flipRects = () => Object.fromEntries($$('[data-flip]').map(el => [el.dataset.flip, el.getBoundingClientRect()]));
function flipPlay(was) {
  if (reducedMotion()) return;
  for (const el of $$('[data-flip]')) {
    const a = was[el.dataset.flip], b = el.getBoundingClientRect();
    if (!a || !b.width || !a.width) continue;
    const dx = a.left - b.left, dy = a.top - b.top, sx = a.width / b.width, sy = a.height / b.height;
    if (Math.abs(dx) < 1 && Math.abs(dy) < 1 && Math.abs(sx - 1) < .01) continue;
    el.animate([{ translate: `${dx}px ${dy}px`, scale: `${sx} ${sy}` }, { translate: '0 0', scale: '1 1' }], { duration: 480, easing: 'cubic-bezier(.16, 1, .3, 1)' });
  }
}
function transition(mode, update) {
  if (!mode || !canAnimate()) { update(); return Promise.resolve(); }
  const de = document.documentElement;
  let done = false;
  const run = () => { if (!done) { done = true; update(); } };
  let vt;
  de.dataset.vt = mode;
  try { vt = document.startViewTransition(run); } catch { delete de.dataset.vt; run(); return Promise.resolve(); }
  vt.ready.catch(() => {}); /* пропущенный переход — не ошибка */
  vt.finished.catch(() => {}).finally(() => { if (de.dataset.vt === mode) delete de.dataset.vt; });
  return new Promise(res => {
    /* страховка: если браузер не дал кадр (скрытая панель), меняем экран без анимации */
    const guard = setTimeout(() => { run(); try { vt.skipTransition(); } catch { /* уже закончился */ } res(); }, 500);
    vt.updateCallbackDone.catch(() => {}).finally(() => { clearTimeout(guard); run(); res(); });
  });
}
/* числа в показателях «добегают» до значения при входе на экран */
function countUp() {
  for (const el of $$('.kpi .v')) {
    const txt = el.textContent.trim();
    if (!/^\d{1,4}$/.test(txt) || +txt < 2) continue;
    const n = +txt, t0 = performance.now(), dur = 750;
    const step = now => { const p = Math.min(1, (now - t0) / dur); el.textContent = Math.round(n * (1 - (1 - p) ** 3)); if (p < 1) requestAnimationFrame(step); };
    el.textContent = '0'; requestAnimationFrame(step);
    setTimeout(() => { el.textContent = n; }, dur + 400);
  }
}
/* шапка: стекло появляется при прокрутке, а когда заголовок уехал — его имя показывается в шапке */
function onScroll() {
  const top = $('.top'); if (!top) return;
  top.classList.toggle('scrolled', scrollY > 4);
  const h = $('.phead h1');
  top.classList.toggle('stuck', !!h && h.getBoundingClientRect().bottom < top.getBoundingClientRect().bottom - 4); /* шапка плавает на 12 px от верха */
}
addEventListener('scroll', onScroll, { passive: true });
function bindShell() {
  const slider = $('#glass-range');
  const applyGlass = value => {
    /* на телефоне стекло плотнее: на маленьком экране сквозь прозрачные панели хуже читается текст */
    document.documentElement.style.setProperty('--glass-transmission', value / 100 * (narrowScreen.matches ? 0.5 : 1));
    if (slider) {
      slider.value = value;
      $('#glass-value').textContent = value + '%';
      slider.setAttribute('aria-valuetext', value + '%');
    }
  };
  /* по умолчанию 80 %. Системную «прозрачность выкл.» не слушаем — Windows включает её ради быстродействия
     и погасил бы стекло, как и анимации (см. reducedMotion); плотность выбирают ползунком «Прозрачность». */
  applyGlass(Number.isFinite(S.ui.transparency) ? S.ui.transparency : 80);
  if (slider) {
    slider.oninput = () => applyGlass(slider.valueAsNumber);
    slider.onchange = () => { S.ui.transparency = slider.valueAsNumber; saveUi(); };
  }
  paintTheme();
  $$('.theme-toggle').forEach(t => (t.onclick = () => toggleTheme(t)));
  const rb = $('#railBtn'); if (rb) rb.onclick = toggleRail;
  const choose = key => { S.ui.bg = key; saveUi(); applyBackground(); $$('[data-wall]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.wall === key))); };
  $$('[data-wall]').forEach(b=>b.onclick=()=>choose(b.dataset.wall));
  const file=$('#wall-file');
  if(file) file.onchange=async()=>{
    const f=file.files[0]; if(!f)return;
    try {
      if(!['image/jpeg','image/webp','image/png'].includes(f.type)||f.size>15*1024*1024)throw Error();
      const img=await createImageBitmap(f), scale=Math.min(1,1600/Math.max(img.width,img.height));
      const canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(img.width*scale));canvas.height=Math.max(1,Math.round(img.height*scale));
      canvas.getContext('2d').drawImage(img,0,0,canvas.width,canvas.height);img.close();
      localStorage.setItem('campus-photo',canvas.toDataURL('image/jpeg',.78));choose('custom');
    }catch{toast('Не удалось сохранить фото. Попробуйте другое изображение.');}
    file.value='';
  };
  const gs = $('#gsearch');
  if (gs) gs.onsubmit = e => { e.preventDefault(); const q = $('#gq').value.trim(); const t = q && S.db.tickets.find(x => x.number === q || x.number.endsWith('-' + q.padStart(5, '0'))); go(t && canSee(t) ? '/t/' + t.id : '/tickets?q=' + encodeURIComponent(q)); };
  $$('.me-btn').forEach(b => (b.onclick = () => meMenu(b)));
  /* «Перейти к содержимому»: адрес #page сломал бы маршрут (#/…), поэтому переводим фокус сами */
  const skip = $('.skip'); if (skip) skip.onclick = e => { e.preventDefault(); $('#page')?.focus(); };
  const more = $('#moreBtn'); if (more) more.onclick = () => moreMenu(more);
  /* телефон: поиск раскрывается поверх шапки по кнопке-лупе */
  const top = $('.top'), sb = $('#searchBtn'), gq = $('#gq');
  if (sb) sb.onclick = () => { top.classList.add('searching'); gq.focus(); };
  if (gq) {
    gq.onblur = () => setTimeout(() => { if (!gq.value) top?.classList.remove('searching'); }, 150);
    gq.onkeydown = e => { if (e.key === 'Escape') { gq.value = ''; gq.blur(); top?.classList.remove('searching'); } };
  }
}
const narrowScreen = matchMedia('(max-width: 760px)');
narrowScreen.addEventListener('change', () => { if (S.me) rerender(); });
document.addEventListener('keydown', e => {
  if (e.key === '/' && !e.target.closest('input, textarea, select, [contenteditable]') && $('#gq')) { e.preventDefault(); $('#gq').focus(); }
});
