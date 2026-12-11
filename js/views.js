/* Экраны: вход, обзор по ролям, список заявок, заявка, новая заявка. */
import {
  S, $, $$, esc, ic, avatar, when, ago, dur, plural, firstName, fsize, user, loc, cat, rootCat, ticket, locLabel, catIcon,
  STATUS, ACTIVE, STEPS, KIND, LINK_KIND, chipSt, chipPr, slaOf, isOverdue, isReactOverdue, dueHtml, nextStep, has, can, primaryRole,
  visibleTickets, canSee, actionsFor, canComment, uploadKind, saveUi, toast, announce, dialog, fieldErr, menu, go, setQuery, parseHash,
  ACCEPT, fileProblem, toFile, ROLES, ZONES, BUILDINGS, PRIORITY, rerender,
  isAdmin, isExecutor, isApplicant, execSteps, pill, catStyle, catBadge,
} from './core.js';
import { login, register, consent, actions, download, thumbUrl, failToast } from './store.js';
import { api } from './api.js';
import { DEMO_ACCOUNTS, DEMO_PASSWORD } from './config.js';
import { forbidden, notFound } from './views-more.js';

const ticketLink = t => `#/t/${t.id}`;
const placeOf = t => loc(t.location)?.name || '—';
const greet = () => { const h = new Date().getHours(); return h < 5 ? 'Доброй ночи' : h < 12 ? 'Доброе утро' : h < 18 ? 'Добрый день' : 'Добрый вечер'; };
const newBtn = (label = 'Новая заявка') => can.create() ? `<a class="btn pri" href="#/new">${ic('plus')}${label}</a>` : '';

/* строка заявки для очередей */
export function trow(t, { action = '', showStep = true } = {}) {
  const ns = nextStep(t), a = user(t.assignee);
  return `<div class="rowi">
    <a class="rl" href="${ticketLink(t)}">${catBadge(t.category)}<span class="rl-t">
      <span class="t">${esc(t.title)}</span>
      <span class="m"><span class="num">${t.number}</span><span>${ic('map-pin', 's')} ${esc(placeOf(t))}</span>${showStep && ACTIVE.includes(t.status) ? `<span>${ns.what}${ns.who ? ': ' + esc(ns.mine ? 'вы' : ns.who) : ''}</span>` : a ? `<span>${esc(a.name)}</span>` : ''}</span>
    </span></a>
    <div class="r">${chipSt(t.status)}${dueHtml(t)}${action}</div>
  </div>`;
}
const panel = (title, body, { count, link, id } = {}) => `<section class="panel" ${id ? `aria-labelledby="${id}"` : ''}><div class="ph"><h2 ${id ? `id="${id}"` : ''}>${title}${count != null ? ` <span class="count">${count}</span>` : ''}</h2>${link || ''}</div>${body}</section>`;
const emptyRow = (txt, cta = '') => `<div class="state" style="padding:24px">${ic('inbox')}<p>${txt}</p>${cta}</div>`;
const kpi = (v, l, href, d = '', bad = false, icon = '') => `<a class="panel kpi ${bad ? 'bad' : ''}" href="${href}">${icon ? `<span class="kpi-i">${ic(icon)}</span>` : ''}<span class="v">${v}</span><span class="l">${l}</span>${d ? `<span class="d">${d}</span>` : ''}</a>`;

/* ================================================================ вход */
export function authView(ctx, mode = 'login') {
  const flash = sessionStorage.getItem('desk.flash') || '';
  const html = `<div class="auth">
    <div class="auth-hero">
      <div class="auth-brand"><span class="logo" aria-hidden="true"><img src="assets/hd.svg?v=1" alt=""></span>Campus Desk<button type="button" class="ibtn theme-toggle"></button></div>
      <h1>Служба <span>кампуса</span></h1>
      <ul class="auth-points"><li>${ic('send')}Заявка за минуту — с фото и точным местом</li><li>${ic('clock')}Статус и сроки всегда перед глазами</li><li>${ic('star')}Готовую работу принимаете и оцениваете вы</li></ul>
    </div>
    <div class="panel auth-card form">
      ${mode === 'login' ? `
      <h2 class="auth-title">Вход</h2>
      ${flash ? `<p class="note warn" role="alert">${ic('clock')}<span>${esc(flash)}</span></p>` : ''}
      <form id="loginF" novalidate style="display:grid;gap:14px">
        <label class="field"><span>Почта</span><input class="inp" type="email" name="email" autocomplete="username" placeholder="name@campus.ru" required></label>
        <label class="field"><span>Пароль</span><input class="inp" type="password" name="password" autocomplete="current-password" required></label>
        <p class="err" id="loginErr" role="alert"></p>
        <button class="btn pri" type="submit" id="loginBtn">Войти</button>
      </form>
      <p class="small muted">Нет аккаунта? <a href="#/register">Зарегистрироваться</a></p>
      ${DEMO_ACCOUNTS.length ? `<div class="auth-demo"><span>Демо-вход на тестовом стенде</span><div class="demo">${DEMO_ACCOUNTS.map(u => `<button type="button" data-demo="${esc(u.email)}" title="${esc(u.name)}">${avatar(u)}<b>${esc(u.role)}</b><small>${esc(firstName(u))}</small></button>`).join('')}</div></div>` : ''}`
      : `
      <h2 class="auth-title">Регистрация</h2>
      <p class="small muted">После регистрации администратор подтвердит доступ и выдаст роль.</p>
      <form id="regF" novalidate style="display:grid;gap:14px">
        <label class="field"><span>Имя и фамилия</span><input class="inp" name="name" autocomplete="name" required></label>
        <label class="field"><span>Рабочая почта</span><input class="inp" type="email" name="email" autocomplete="email" required></label>
        <label class="field"><span>Пароль</span><input class="inp" type="password" name="password" autocomplete="new-password" minlength="8" required><span class="hint">Не короче 8 символов, не слишком простой</span></label>
        <label class="check"><input type="checkbox" name="consent" required><span>Согласен на обработку персональных данных. <button type="button" class="linkbtn" id="consentT">Текст согласия</button></span></label>
        <p class="small muted" id="consentBody" hidden></p>
        <p class="err" id="regErr" role="alert"></p>
        <button class="btn pri" type="submit" id="regBtn">Зарегистрироваться</button>
      </form>
      <p class="small muted">Уже есть аккаунт? <a href="#/login">Войти</a></p>`}
    </div></div>`;
  const busy = (btn, on, label) => { btn.disabled = on; btn.toggleAttribute('aria-busy', on); btn.innerHTML = on ? '<span class="spin" aria-hidden="true"></span>' + label : label; };
  const loginMsg = e => e?.code === 'USER_NOT_APPROVED' ? 'Аккаунт ещё не подтверждён. Администратор получил заявку на доступ.'
    : e?.code === 'USER_BLOCKED' ? 'Аккаунт заблокирован. Обратитесь к администратору кампуса.'
    : e?.status === 401 || e?.status === 400 ? 'Неверная почта или пароль.' : e?.text || 'Не удалось войти.';
  async function doLogin(email, password, btn) {
    const label = btn.textContent;
    busy(btn, true, 'Входим…'); $('#loginErr').textContent = '';
    try {
      const me = await login(email, password);
      sessionStorage.removeItem('desk.flash');
      go('/'); toast(`Здравствуйте, ${firstName(me)}! Вы вошли как ${ROLES[primaryRole()].toLowerCase()}.`);
    } catch (e) { busy(btn, false, label); $('#loginErr').textContent = loginMsg(e); }
  }
  return { title: mode === 'login' ? 'Вход' : 'Регистрация', html, bind() {
    $$('[data-demo]').forEach(b => (b.onclick = () => doLogin(b.dataset.demo, DEMO_PASSWORD, $('#loginBtn'))));
    const lf = $('#loginF');
    if (lf) lf.onsubmit = e => {
      e.preventDefault();
      const em = lf.email.value.trim().toLowerCase();
      if (!em) return fieldErr(lf.email, 'Введите почту');
      if (!/^\S+@\S+\.\S+$/.test(em)) return fieldErr(lf.email, 'Проверьте почту — нужен адрес вида name@campus.ru');
      if (!lf.password.value) return fieldErr(lf.password, 'Введите пароль');
      doLogin(em, lf.password.value, $('#loginBtn'));
    };
    const rf = $('#regF');
    if (rf) {
      $('#consentT').onclick = async () => { const p = $('#consentBody'); if (!p.hidden) { p.hidden = true; return; } p.hidden = false; p.textContent = 'Загружаем…'; try { const c = await consent(); p.textContent = `Версия ${c.version}. ${c.body}`; } catch (e) { p.textContent = e.text; } };
      rf.onsubmit = async e => {
        e.preventDefault();
        if (!rf.name.value.trim()) return fieldErr(rf.name, 'Как вас зовут?');
        if (!/^\S+@\S+\.\S+$/.test(rf.email.value.trim())) return fieldErr(rf.email, 'Проверьте почту — нужен адрес вида name@campus.ru');
        if (rf.password.value.length < 8) return fieldErr(rf.password, 'Пароль короче 8 символов');
        if (!rf.consent.checked) return fieldErr(rf.consent, 'Без согласия мы не можем создать аккаунт');
        const btn = $('#regBtn'); busy(btn, true, 'Отправляем…'); $('#regErr').textContent = '';
        try {
          await register({ full_name: rf.name.value.trim(), email: rf.email.value.trim().toLowerCase(), password: rf.password.value, consent_accepted: true });
          $('.auth .form').innerHTML = `<div class="state auth-done">${ic('circle-check', 'l')}<h2>Заявка на доступ отправлена</h2><p>Администратор подтвердит аккаунт и выдаст роль. После этого войдите со своей почтой и паролем.</p><a class="btn" href="#/login">На страницу входа</a></div>`;
        } catch (err) {
          busy(btn, false, 'Зарегистрироваться');
          const f = ['email', 'password'].find(k => err.field?.(k));
          if (f) return fieldErr(rf[f], err.field(f));
          $('#regErr').textContent = err.text;
        }
      };
    }
  } };
}

/* ================================================================ обзор */
export function homeView() {
  return homeDispatcher(true); // главная есть только у администратора; остальных маршрутизатор ведёт к списку
}
function execLoad() {
  return S.db.users.filter(u => u.roles.includes('executor') && u.status === 'active').map(u => {
    const ts = S.db.tickets.filter(t => t.assignee === u.id && ACTIVE.includes(t.status));
    return { u, prog: ts.filter(t => t.status === 'in_progress').length, wait: ts.filter(t => t.status !== 'in_progress').length, over: ts.filter(isOverdue).length, total: ts.length };
  }).sort((a, b) => a.total - b.total);
}
function homeDispatcher(admin = false) {
  const all = S.db.tickets, queue = all.filter(t => ['new', 'reopened'].includes(t.status)).sort((a, b) => a.reaction_due_at.localeCompare(b.reaction_due_at));
  const rOver = queue.filter(isReactOverdue), over = all.filter(t => isOverdue(t) && !['new', 'reopened'].includes(t.status)), prog = all.filter(t => t.status === 'in_progress');
  const load = execLoad(), max = Math.max(4, ...load.map(x => x.total));
  const html = `
    <div class="kpis">${kpi(queue.length, 'Без исполнителя', '#/tickets?view=unassigned', 'Ждут назначения', false, 'inbox')}${kpi(rOver.length, 'Реакция просрочена', '#/tickets?view=unassigned', rOver.length ? 'Назначьте прямо сейчас' : 'Всё в срок', rOver.length > 0, 'circle-alert')}${kpi(over.length, 'Выполнение просрочено', '#/tickets?view=overdue', over.length ? 'Проверьте исполнителей' : 'Просрочек нет', over.length > 0, 'clock')}${kpi(prog.length, 'В работе', '#/tickets?view=progress', 'Исполнители заняты', false, 'wrench')}</div>
    ${admin ? adminPending() : ''}
    <div class="grid g2">
      <div class="stack">
        ${panel('Очередь без исполнителя', queue.length ? `<div class="rows">${queue.map(t => trow(t, { showStep: false, action: `<button type="button" class="btn sm" data-act="assign" data-t="${t.id}">${ic('user-plus', 's')}Назначить</button>` })).join('')}</div>` : emptyRow('Очередь пуста — все заявки распределены.'), { count: queue.length, id: 'h-q' })}
        ${panel('Горит по срокам выполнения', over.length ? `<div class="rows">${over.map(t => trow(t)).join('')}</div>` : emptyRow('Просрочек нет.'), { count: over.length, id: 'h-over' })}
      </div>
      ${panel('Исполнители сейчас', `<div class="pb bars" style="padding-top:4px">${load.map(x => `<div class="bar"><span class="who">${avatar(x.u)}<b>${esc(x.u.name)}</b></span><span class="num muted">${x.prog} в работе, ${x.wait} ${plural(x.wait, 'ждёт', 'ждут', 'ждут')}${x.over ? `, <span style="color:var(--danger)">${x.over} просроч.</span>` : ''}</span><span class="track"><span class="fill ${x.over ? 'bad' : x.total >= 4 ? 'warn' : ''}" style="width:${Math.max(4, x.total / max * 100)}%"></span></span></div>`).join('')}<p class="hint">Исполнители отсортированы по загрузке: первым — самый свободный.</p></div>`, { id: 'h-ex' })}
    </div>`;
  return { title: `${greet()}, ${esc(firstName(S.me))}`, sub: rOver.length ? `${rOver.length} ${plural(rOver.length, 'заявка ждёт', 'заявки ждут', 'заявок ждут')} назначения дольше срока` : 'Реакция по всем заявкам в срок', html, bind: bindQuick };
}
function adminPending() {
  const pend = S.db.users.filter(u => u.status === 'pending_approval');
  if (!pend.length) return '';
  return panel('Ждут подтверждения', `<div class="rows">${pend.map(u => `<div class="rowi"><span style="display:flex;gap:10px;align-items:center">${avatar(u)}<span style="display:grid"><span class="t">${esc(u.name)}</span><span class="m">${esc(u.email)}</span></span></span><span class="r"><a class="btn sm" href="#/users?tab=pending">Открыть</a></span></div>`).join('')}</div>`, { count: pend.length, id: 'h-pend' });
}
function bindExec() {
  $$('[data-x]').forEach(b => (b.onclick = e => { e.preventDefault(); e.stopPropagation(); runAction(ticket(b.dataset.t), b.dataset.x); }));
}
function bindQuick() {
  $$('[data-act]').forEach(b => (b.onclick = () => runAction(ticket(b.dataset.t), b.dataset.act)));
}

/* ================================================================ список */
const VIEWS = {
  employee: [['all', 'Все мои', () => true], ['active', 'В работе', t => ACTIVE.includes(t.status)], ['closed', 'Выполненные', t => ['done', 'closed'].includes(t.status)], ['cancelled', 'Отменённые', t => t.status === 'cancelled']],
  executor: [['all', 'Все', () => true], ['waiting', 'Новые', t => ['assigned', 'reopened'].includes(t.status)], ['progress', 'В работе', t => t.status === 'in_progress'], ['closed', 'Готово', t => ['done', 'closed'].includes(t.status)], ['cancelled', 'Отмена', t => t.status === 'cancelled']],
  staff: [['active', 'Открытые', t => ACTIVE.includes(t.status)], ['unassigned', 'Без исполнителя', t => ['new', 'reopened'].includes(t.status)], ['overdue', 'Просроченные', t => isOverdue(t) || isReactOverdue(t)], ['progress', 'В работе', t => t.status === 'in_progress'], ['done', 'Ждут закрытия', t => t.status === 'done'], ['closed', 'Закрытые', t => ['closed', 'cancelled'].includes(t.status)], ['all', 'Все', () => true]],
};
/* телефон: фильтры свёрнуты в одну строку, чтобы заявки были видны сразу */
const narrow = () => matchMedia('(max-width: 760px)').matches;
let filtersOpen = false;
const viewSet = () => isAdmin() ? VIEWS.staff : isExecutor() ? VIEWS.executor : VIEWS.employee;
export function ticketsView(ctx) {
  const q = ctx.query, set = viewSet(), cur = set.find(v => v[0] === q.view) || set[0];
  const base = visibleTickets();
  let list = base.filter(cur[2]);
  const text = (q.q || '').trim().toLowerCase();
  if (text) list = list.filter(t => (t.number + ' ' + t.title + ' ' + placeOf(t)).toLowerCase().includes(text));
  if (q.prio) list = list.filter(t => t.priority === q.prio);
  if (q.cat) list = list.filter(t => rootCat(t.category).id === +q.cat);
  if (q.bld) list = list.filter(t => loc(t.location)?.building === q.bld);
  if (q.asg) list = list.filter(t => String(t.assignee ?? 'none') === q.asg);
  const sort = q.sort || 'due';
  list.sort(sort === 'new' ? (a, b) => b.created_at.localeCompare(a.created_at) : sort === 'old' ? (a, b) => a.created_at.localeCompare(b.created_at)
    : (a, b) => (ACTIVE.includes(b.status) - ACTIVE.includes(a.status)) || (a.status === 'new' ? a.reaction_due_at : a.due_at).localeCompare(b.status === 'new' ? b.reaction_due_at : b.due_at));
  const per = 20, pages = Math.max(1, Math.ceil(list.length / per)), page = Math.min(pages, Math.max(1, +q.page || 1));
  const shown = list.slice((page - 1) * per, page * per);
  const filtered = text || q.prio || q.cat || q.bld || q.asg;
  const nFilters = [q.prio, q.cat, q.bld, q.asg].filter(Boolean).length;
  const roots = S.db.categories.filter(c => !c.parent), execs = S.db.users.filter(u => u.roles.includes('executor'));
  const sel = (name, label, opts) => `<label class="field"><span>${label}</span><select class="inp" name="${name}" id="f-${name}">${opts.map(([v, l]) => `<option value="${v}"${String(q[name] || '') === String(v) ? ' selected' : ''}>${l}</option>`).join('')}</select></label>`;
  const html = `
    <nav class="tabs" aria-label="Подборки">${set.map(v => `<a class="tab" href="#/tickets?view=${v[0]}" ${v === cur ? 'aria-current="true"' : ''}>${v === cur ? pill('tabs-list') : ''}${v[1]} <span class="n">${base.filter(v[2]).length}</span></a>`).join('')}</nav>
    <section class="panel" aria-label="Список заявок">
      <details class="filt-box" id="filtBox" ${!narrow() || filtersOpen || filtered ? 'open' : ''}>
      <summary class="filt-sum">${ic('filter', 's')}Фильтры и порядок${nFilters ? ` <span class="n">${nFilters}</span>` : ''}${ic('chevron-down', 's chev')}</summary>
      <form class="filt-row" id="filt">
        ${!can.priority() ? '' : sel('prio', 'Приоритет', [['', 'Любой'], ...Object.entries(PRIORITY).map(([k, p]) => [k, p.l])])}
        ${sel('cat', 'Категория', [['', 'Все категории'], ...roots.map(c => [c.id, c.name])])}
        ${sel('bld', 'Корпус', [['', 'Оба корпуса'], ...Object.entries(BUILDINGS)])}
        ${can.allTickets() ? sel('asg', 'Исполнитель', [['', 'Любой'], ['none', 'Не назначен'], ...execs.map(u => [u.id, u.name])]) : ''}
        ${sel('sort', 'Порядок', [['due', 'Сначала горящие'], ['new', 'Сначала новые'], ['old', 'Сначала старые']])}
        ${filtered ? `<button type="button" class="btn ghost" id="resetF">${ic('x')}Сбросить</button>` : ''}
      </form>
      </details>
      ${shown.length ? `<div class="tblw"><table class="tbl cards">
        <caption class="sr-only">${cur[1]}: ${list.length} ${plural(list.length, 'заявка', 'заявки', 'заявок')}</caption>
        <thead><tr><th scope="col" class="hide-m">Номер</th><th scope="col">Заявка</th><th scope="col">Статус</th>${isApplicant() ? '' : '<th scope="col" class="hide-m">Приоритет</th><th scope="col">Срок</th>'}${isAdmin() ? '<th scope="col" class="hide-m">Исполнитель</th>' : ''}<th scope="col" class="hide-m">Создана</th></tr></thead>
        <tbody>${shown.map(t => `<tr>
          <td class="nmb hide-m">${t.number}</td>
          <td class="c-main"><a class="tl" href="${ticketLink(t)}">${catBadge(t.category)}<span class="tl-t"><b>${esc(t.title)}</b><span>${esc(placeOf(t))} · ${esc(cat(t.category)?.name)}</span></span></a></td>
          <td>${isExecutor() ? execSteps(t, { compact: true }) : chipSt(t.status)}</td>${isApplicant() ? '' : `<td class="hide-m">${chipPr(t.priority)}</td><td class="c-due">${dueHtml(t)}</td>`}
          ${isAdmin() ? `<td class="hide-m">${t.assignee ? esc(user(t.assignee).name) : '<span class="muted">Не назначен</span>'}</td>` : ''}<td class="hide-m nmb">${esc(when(t.created_at))}</td></tr>`).join('')}</tbody></table></div>
        <div class="pager"><span class="num">${(page - 1) * per + 1}–${(page - 1) * per + shown.length} из ${list.length}</span>${pages > 1 ? `<a class="btn sm" ${page > 1 ? `href="#/tickets?${new URLSearchParams({ ...q, page: page - 1 })}"` : 'aria-disabled="true"'}>${ic('chevron-left', 's')}Назад</a><a class="btn sm" ${page < pages ? `href="#/tickets?${new URLSearchParams({ ...q, page: page + 1 })}"` : 'aria-disabled="true"'}>Вперёд${ic('chevron-right', 's')}</a>` : ''}</div>`
      : `<div class="state">${ic('search', 'l')}<h2>Ничего не нашлось</h2><p>${filtered ? 'По этим условиям заявок нет. Сбросьте фильтры или поищите иначе.' : `В подборке «${cur[1]}» сейчас пусто.`}</p>${filtered ? '<button type="button" class="btn" id="resetF2">Сбросить фильтры</button>' : newBtn()}</div>`}
    </section>`;
  /* «Новую заявку» в шапке не дублируем — в меню слева уже есть «Создать» */
  return { title: 'Заявки', sub: text ? `Поиск: «${esc(q.q)}»` : '', html, bind() {
    const f = $('#filt');
    $('#filtBox').ontoggle = e => { if (narrow()) filtersOpen = e.target.open; };
    f.onchange = () => { const d = Object.fromEntries(new FormData(f)); setQuery({ ...q, ...d, page: '' }); rerender(); };
    $$('#resetF, #resetF2').forEach(b => (b.onclick = () => { setQuery({ view: q.view }); rerender().then(() => $('.tab[aria-current]')?.focus()); }));
    bindExec();
  } };
}

/* ================================================================ заявка */
export function ticketView(ctx) {
  const t = ticket(ctx.params.id);
  if (!t) return notFound(ctx, 'Заявки с таким номером нет. Возможно, ссылка устарела.');
  if (!canSee(t)) return forbidden(ctx, null, 'Эта заявка видна только заявителю, исполнителю и службе АХО. Если она ваша, войдите под своим аккаунтом.', 'У вас нет доступа к этой заявке');
  const acts = actionsFor(t), prim = acts.filter(a => a.primary).slice(0, 2), rest = acts.filter(a => !prim.includes(a));
  const s = slaOf(t), ns = nextStep(t), l = loc(t.location), c = cat(t.category), app = user(t.applicant), as = user(t.assignee);
  const tab = ctx.query.tab === 'log' ? 'log' : 'chat';
  const si = t.status === 'reopened' ? 1 : STEPS.indexOf(t.status);
  const stepAt = { new: t.created_at, assigned: t.assigned_at, in_progress: t.started_at, done: t.completed_at, closed: t.status === 'closed' ? t.closed_at : null };
  const files = t.attachments, kind = uploadKind(t);
  const comments = t.comments.filter(m => !m.internal || can.staff());
  const nowBad = s.reaction.state === 'over' || s.exec.state === 'over';
  const slaBox = (k, p) => p.state === 'off' && !p.due ? '' : `<div class="sla ${p.cls}"><span class="k">${k} · до <span class="num">${esc(when(p.due))}</span></span><span class="v">${esc(p.text)}</span></div>`;
  const draft = S.ui.drafts[t.id] || '';
  const fgroups = Object.keys(KIND).map(k => [k, files.filter(f => f.kind === k)]).filter(([, a]) => a.length);
  const actBtn = (a, cls = '') => `<button type="button" class="btn ${a.danger ? 'danger' : 'pri'} ${cls}" data-a="${a.key}">${ic(a.icon)}${a.label}</button>`;
  const html = `
    <div class="row-flex meta">${chipSt(t.status)}${isApplicant() ? '' : chipPr(t.priority)}<span class="tag cat" style="${catStyle(t.category)}">${ic(catIcon(t.category), 's')}${esc(c?.name)}</span>${t.reopen_count ? `<span class="tag warn">${ic('rotate-ccw', 's')}Переоткрыта ${t.reopen_count} раз</span>` : ''}<span class="tag">${ic('map-pin', 's')}${esc(l?.name)}</span></div>
    ${isExecutor() && t.assignee === S.me.id ? `<section class="panel pad xpanel" aria-label="Статус заявки"><span class="lbl">Статус</span>${execSteps(t)}</section>` : ''}

    <section class="panel now ${nowBad ? 'bad' : ''}" aria-labelledby="nowH">
      <div class="top2">
        <div class="step"><span class="lbl" id="nowH">${ACTIVE.includes(t.status) || t.status === 'done' ? 'Следующий шаг' : 'Итог'}</span><span class="what">${ns.what}</span>${ns.who ? `<span class="small muted">${ns.mine ? 'Ваш ход' : 'Отвечает: ' + esc(ns.who)}</span>` : t.cancel_reason ? `<span class="small muted">Причина: ${esc(t.cancel_reason)}</span>` : ''}</div>
        ${isApplicant() ? '' : isExecutor() ? slaBox('Выполнение', s.exec) : slaBox('Реакция', s.reaction) + slaBox('Выполнение', s.exec)}
      </div>
      <ol class="steps ${t.status === 'cancelled' ? 'cancel' : ''}" aria-label="Этапы">${STEPS.map((st, i) => `<li class="${i < si ? 'past' : i === si ? 'cur' : ''}" ${i === si ? 'aria-current="step"' : ''}>${STATUS[st]}${stepAt[st] && i <= si ? `<span class="when">${esc(when(stepAt[st]))}</span>` : ''}</li>`).join('')}</ol>
    </section>

    <div class="grid g2">
      <div class="stack">
        <section class="panel" aria-labelledby="dH"><div class="ph"><h2 id="dH">Описание</h2></div><div class="pb" style="display:grid;gap:12px">
          <p class="desc">${t.description ? esc(t.description) : '<span class="muted">Заявитель не добавил описание.</span>'}</p>
          ${t.location_detail ? `<p class="small muted">Место: «${esc(t.location_detail)}»</p>` : ''}
          ${t.resolution ? `<div class="note ok">${ic('circle-check')}<span><b>Что сделано.</b> ${esc(t.resolution)}</span></div>` : ''}
          ${t.cancel_reason ? `<div class="note bad">${ic('ban')}<span><b>Отменена.</b> ${esc(t.cancel_reason)}</span></div>` : ''}
          ${t.rating ? `<div class="note info">${ic('star')}<span><b>Оценка ${t.rating} из 5.</b> ${esc(t.rating_comment)}</span></div>` : ''}
        </div></section>

        <section class="panel" id="filesP" aria-labelledby="fH"><div class="ph"><h2 id="fH">Файлы <span class="count num">${files.length} из 10</span></h2>
          ${kind && files.length < 10 ? `<label class="btn sm">${ic('paperclip', 's')}Добавить: ${KIND[kind].toLowerCase()}<input type="file" id="addFiles" accept="${ACCEPT}" multiple class="sr-only"></label>` : ''}</div>
          <div class="pb">${fgroups.length ? fgroups.map(([k, a]) => `<div class="fgroup"><h4>${KIND[k]}</h4><div class="files">${a.map(f => `<button type="button" class="file" data-dl="${f.id}" title="Скачать ${esc(f.name)}"><div class="th">${f.url ? `<img src="${f.url}" alt="${esc(f.name)}">` : f.type?.startsWith('image/') && !/heic/.test(f.type) ? `<img data-thumb="${f.id}" alt="${esc(f.name)}" hidden>${ic('image', 'l')}` : ic(f.type?.startsWith('video') ? 'video' : f.type === 'application/pdf' ? 'file-text' : 'image', 'l')}</div><span class="fn">${esc(f.name)}</span><span class="muted">${fsize(f.size)}, ${esc(firstName(user(f.by)))}</span></button>`).join('')}</div></div>`).join('')
            : `<p class="small muted">${kind ? 'Файлов пока нет. Фото помогает исполнителю взять нужные запчасти.' : 'Файлов нет.'}</p>`}
            <p class="err" id="fileErr" role="alert"></p></div>
        </section>

        <section class="panel" aria-label="Обсуждение и журнал">
          <div class="ph"><div class="tabs" role="tablist" aria-label="Обсуждение и журнал">
            <button type="button" class="tab" role="tab" id="tb-chat" aria-controls="tp" aria-selected="${tab === 'chat'}" data-tab="chat">${tab === 'chat' ? pill('tabs-tk') : ''}${ic('message-square', 's')}Обсуждение <span class="n">${comments.length}</span></button>
            <button type="button" class="tab" role="tab" id="tb-log" aria-controls="tp" aria-selected="${tab === 'log'}" data-tab="log">${tab === 'log' ? pill('tabs-tk') : ''}${ic('history', 's')}Журнал</button></div></div>
          <div class="pb" id="tp" role="tabpanel" aria-labelledby="tb-${tab}">
            ${tab === 'chat' ? `<div class="chat">${comments.map(m => { const u = user(m.author), mine = m.author === S.me.id; return `<div class="msg ${mine ? 'me' : ''} ${m.internal ? 'int' : ''}">${avatar(u)}<div class="bb"><p class="bh"><b>${mine ? 'Вы' : esc(u?.name)}</b>${m.internal ? `<span>${ic('lock', 's')} служебный, заявитель не видит</span>` : ''}<span>${esc(ago(m.at))}</span></p><p class="bt">${esc(m.text)}</p></div></div>`; }).join('') || '<p class="small muted">Пока тихо. Здесь можно уточнить детали с исполнителем.</p>'}</div>
              ${canComment(t) ? `<form class="composer" id="comp" style="margin-top:14px"><label for="ctext" class="sr-only">Комментарий</label><textarea id="ctext" rows="2" maxlength="4000" placeholder="Написать комментарий">${esc(draft)}</textarea>
                <div class="cb">${can.staff() ? '<label class="switch"><input type="checkbox" id="cint">Служебный — заявитель не увидит</label>' : ''}<span class="hint hide-m"><kbd>Ctrl</kbd>+<kbd>Enter</kbd></span><button class="btn pri sm" type="submit">${ic('send', 's')}Отправить</button></div></form>`
              : `<p class="hint" style="margin-top:12px">${['closed', 'cancelled'].includes(t.status) ? 'Заявка закрыта, обсуждение только для чтения.' : 'Комментировать могут заявитель, исполнитель и диспетчер.'}</p>`}`
            : `<ol>${[...t.history].reverse().map(e => evItem(t, e)).join('') || '<li class="small muted">Записей пока нет.</li>'}</ol>`}
          </div>
        </section>
      </div>

      <aside class="stack" aria-label="Подробности">
        <section class="panel" aria-labelledby="iH"><div class="ph"><h2 id="iH">Детали</h2></div><div class="pb"><dl class="dl">
          <dt>Где</dt><dd><b>${esc(l?.name)}</b><small>${esc(locLabel(l))}</small>${isAdmin() ? `<a class="small" href="#/map?b=${l?.building}&amp;room=${l?.id}">Показать на карте</a>` : ''}</dd>
          <dt>Заявитель</dt><dd class="who">${avatar(app)}<span>${esc(app?.name)}${can.staff() ? `<small>${esc(app?.email)}</small>` : ''}</span></dd>
          <dt>Исполнитель</dt><dd>${as && isApplicant() ? 'Назначен' : as ? `<span class="who">${avatar(as)}<span>${esc(as.name)}${can.staff() && as.phone ? `<small>${esc(as.phone)}</small>` : ''}</span></span>` : '<span class="muted">Не назначен</span>'}</dd>
          <dt>Категория</dt><dd class="who">${catBadge(t.category)}<span>${esc(c?.name)}<small>${esc(rootCat(t.category)?.name)}</small></span></dd>
          <dt>Создана</dt><dd class="num">${esc(when(t.created_at))}</dd>
        </dl></div></section>
        ${!isAdmin() ? '' : `<section class="panel" aria-labelledby="lH"><div class="ph"><h2 id="lH">Связанные заявки</h2>${can.assign() ? `<button type="button" class="btn sm" data-a="link">${ic('link', 's')}Связать</button>` : ''}</div>
          <div class="rows">${t.links.map(k => { const o = ticket(k.target); return `<a class="rowi" href="#/t/${k.target}"><span style="display:grid;gap:2px"><span class="t">${esc(o?.title || k.title || 'Заявка ' + k.number)}</span><span class="m"><span class="num">${esc(k.number || o?.number || '')}</span>${LINK_KIND[k.kind]}</span></span>${o ? chipSt(o.status) : ''}</a>`; }).join('') || '<p class="pb small muted">Связей нет.</p>'}</div>
        </section>`}
      </aside>
    </div>`;
  const action = `<button type="button" class="ibtn glass" id="copyL" aria-label="Скопировать ссылку на заявку">${ic('link')}</button>${prim.map(a => actBtn(a)).join('')}${rest.length ? `<button type="button" class="btn" id="moreA" aria-haspopup="menu">${ic('ellipsis')}Ещё</button>` : ''}`;
  return {
    title: esc(t.title), docTitle: t.number, h1id: 'tkT',
    crumbs: `<a href="#/tickets">Заявки</a>${ic('chevron-right', 's')}<span class="num">${t.number}</span>`,
    nav: '/tickets', action, html,
    mbar: prim.length ? prim.map(a => actBtn(a)).join('') : '',
    bind() {
      $$('[data-a]').forEach(b => (b.onclick = () => runAction(t, b.dataset.a)));
      bindExec();
      /* миниатюры и скачивание — с токеном */
      $$('[data-thumb]').forEach(img => { const f = t.attachments.find(x => x.id === +img.dataset.thumb); thumbUrl(f).then(u => { img.src = u; img.hidden = false; img.nextElementSibling?.remove(); }).catch(() => {}); });
      $$('[data-dl]').forEach(b => (b.onclick = () => { const f = t.attachments.find(x => x.id === +b.dataset.dl); download(f).catch(failToast); }));
      $('#moreA') && ($('#moreA').onclick = () => menu($('#moreA'), rest.map(a => ({ ...a, onClick: () => runAction(t, a.key) }))));
      $('#copyL').onclick = async () => { try { await navigator.clipboard.writeText(location.href); toast('Ссылка скопирована'); } catch { toast(location.href); } };
      $$('[data-tab]').forEach(b => (b.onclick = () => { setQuery({ tab: b.dataset.tab === 'log' ? 'log' : '' }); rerender({ focus: b.id }); }));
      if ($('[role=tablist]')) $('[role=tablist]').onkeydown = e => { if (['ArrowLeft', 'ArrowRight'].includes(e.key)) { const o = $(`[data-tab=${tab === 'chat' ? 'log' : 'chat'}]`); o.click(); } };
      const comp = $('#comp');
      if (comp) {
        const ta = $('#ctext');
        ta.oninput = () => { S.ui.drafts[t.id] = ta.value; saveUi(); };
        ta.onkeydown = e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); comp.requestSubmit(); } };
        comp.onsubmit = async e => {
          e.preventDefault();
          const text = ta.value.trim(); if (!text) { ta.focus(); return; }
          const btn = comp.querySelector('button[type=submit]');
          if (btn.disabled) return;
          btn.disabled = true; btn.setAttribute('aria-busy', 'true');
          try {
            await actions.comment(t, text, !!$('#cint')?.checked);
            delete S.ui.drafts[t.id]; saveUi();
            rerender({ focus: 'ctext' }); announce('Комментарий отправлен');
          } catch (err) { btn.disabled = false; btn.removeAttribute('aria-busy'); failToast(err); }
        };
      }
      const fi = $('#addFiles');
      if (fi) fi.onchange = () => addFiles(t, kind, [...fi.files]);
      const fp = $('#filesP');
      if (kind) {
        fp.addEventListener('dragover', e => { e.preventDefault(); fp.classList.add('over'); });
        fp.addEventListener('dragleave', () => fp.classList.remove('over'));
        fp.addEventListener('drop', e => { e.preventDefault(); fp.classList.remove('over'); addFiles(t, kind, [...e.dataTransfer.files]); });
      }
    },
  };
}
async function addFiles(t, kind, list) {
  const errs = [], ok = [];
  for (const f of list) { const p = fileProblem(f); if (p) errs.push(p); else if (t.attachments.length + ok.length >= 10) { errs.push('Не больше 10 файлов в заявке.'); break; } else ok.push(toFile(f)); }
  if (errs.length) $('#fileErr').textContent = errs.join(' ');
  if (!ok.length) return;
  toast(`Загружаем ${ok.length} ${plural(ok.length, 'файл', 'файла', 'файлов')}…`);
  try {
    const failed = await actions.attach(t, kind, ok);
    const good = ok.length - failed.length;
    rerender();
    if (failed.length) setTimeout(() => { const el = $('#fileErr'); if (el) el.textContent = failed.join(' '); });
    if (good) toast(`${good} ${plural(good, 'файл добавлен', 'файла добавлено', 'файлов добавлено')}`);
  } catch (e) { failToast(e); }
}
function evItem(t, e) {
  const who = e.actor ? user(e.actor)?.name : 'Система';
  const nm = v => (e.raw ? v : user(v)?.name);
  const icons = { created: 'sparkles', status_changed: 'flag', assignee_changed: 'user', comment_added: 'message-square', attachment_added: 'paperclip', attachment_deleted: 'trash-2', field_changed: 'pencil', link_added: 'link', sla_breached: 'triangle-alert', deadline_changed: 'clock' };
  let txt = '', ch = '';
  switch (e.action) {
    case 'created': txt = 'создал(а) заявку'; break;
    case 'status_changed': txt = 'сменил(а) статус'; ch = `${e.old ? `<s>${esc(STATUS[e.old] || e.old)}</s> → ` : ''}<b>${esc(STATUS[e.new] || e.new)}</b>`; break;
    case 'assignee_changed': txt = e.new ? 'назначил(а) исполнителя' : 'снят исполнитель'; ch = e.new ? `<b>${esc(nm(e.new))}</b>` : `<s>${esc(nm(e.old))}</s>`; break;
    case 'comment_added': txt = e.internal ? 'оставил(а) служебный комментарий' : 'оставил(а) комментарий'; break;
    case 'attachment_added': txt = 'добавил(а) файл'; ch = esc(e.new); break;
    case 'attachment_deleted': txt = 'удалил(а) файл'; ch = `<s>${esc(e.old)}</s>`; break;
    case 'deadline_changed': txt = `пересчитан ${e.fieldCode === 'due_at' ? 'срок выполнения' : 'срок реакции'}`; ch = `${e.old ? `<s>${esc(when(e.old))}</s> → ` : ''}<b>${esc(when(e.new))}</b>`; break;
    case 'field_changed': txt = `изменил(а) поле «${esc(e.field)}»`; ch = `<s>${esc(e.old || '—')}</s> → <b>${esc(e.new || '—')}</b>`; break;
    case 'link_added': txt = 'связал(а) с заявкой'; ch = `<span class="num">${esc(e.new)}</span>`; break;
    case 'sla_breached': txt = (e.fieldCode || e.field) === 'reaction_due_at' ? 'Срок реакции нарушен' : 'Срок выполнения нарушен'; break;
    case 'created': break;
  }
  if (e.action === 'comment_added' && e.comment && e.raw) ch = '';
  if (e.internal && !can.staff()) return '';
  return `<li class="ev"><span class="ei">${ic(icons[e.action] || 'flag', 's')}</span><span class="et">${e.actor ? `<b>${esc(who)}</b> ${txt}` : `<b>${txt}</b>`}</span>${ch ? `<span class="ech">${ch}</span>` : ''}${e.comment ? `<span class="ech">«${esc(e.comment)}»</span>` : ''}<span class="em num">${esc(when(e.at))}</span></li>`;
}

/* ---------- действия с заявкой (через API) ---------- */
export function runAction(t, key) {
  /* после ответа сервера: обновить экран; если заявка ушла из видимости — к списку */
  const done = (msg, fresh) => {
    toast(msg); announce(msg);
    if (fresh === null || (fresh && !canSee(fresh))) { if (parseHash().path.startsWith('/t/')) go('/tickets'); else rerender({ reload: true }); return; }
    rerender({ reload: !parseHash().path.startsWith('/t/') });
  };
  const fail = e => (e?.code === 'SESSION_EXPIRED' ? true : e?.text || 'Не удалось сохранить. Попробуйте ещё раз.');
  const reasonBody = (label, ph, req = true) => `<p class="small">${esc(t.number)}: ${esc(t.title)}</p><label class="field"><span>${label}${req ? '' : ' — по желанию'}</span><textarea class="inp" name="reason" rows="3" maxlength="1000" placeholder="${ph}" ${req ? 'required' : ''}></textarea></label>`;
  /* действие без диалога: кнопку сразу блокируем и показываем ожидание, чтобы было видно, что запрос ушёл */
  const quick = (fn, msg) => {
    const btns = [...document.querySelectorAll(`[data-x="${key}"][data-t="${t.id}"], [data-a="${key}"]`)];
    const all = [...document.querySelectorAll('[data-x], [data-a]')];
    if (btns.some(b => b.getAttribute('aria-busy'))) return;
    all.forEach(b => { b.dataset.wasDisabled = b.disabled ? '1' : ''; b.disabled = true; });
    btns.forEach(b => { b.setAttribute('aria-busy', 'true'); b.insertAdjacentHTML('afterbegin', '<span class="spin" aria-hidden="true"></span>'); });
    return fn().then(x => done(msg, x)).catch(e => {
      btns.forEach(b => { b.removeAttribute('aria-busy'); b.querySelector('.spin')?.remove(); });
      all.forEach(b => { b.disabled = b.dataset.wasDisabled === '1'; });
      failToast(e);
    });
  };
  switch (key) {
    case 'assign': {
      const load = execLoad();
      if (!load.length) return toast('Нет активных исполнителей. Выдайте роль «Исполнитель» в разделе «Пользователи».');
      return dialog({ title: t.assignee ? 'Переназначить исполнителя' : 'Назначить исполнителя', ok: 'Назначить', okIcon: 'user-plus', wide: true,
        body: `<p class="small">${esc(t.number)}: ${esc(t.title)} · ${esc(placeOf(t))}</p><fieldset><legend class="flabel">Исполнитель — первым самый свободный</legend><div class="pick">${load.map(x => `<label class="pickc"><input type="radio" name="ex" value="${x.u.id}" ${x.u.id === t.assignee ? 'disabled' : ''}><b>${esc(x.u.name)}</b>${avatar(x.u)}<small>${x.u.id === t.assignee ? 'Назначен сейчас' : `${x.prog} в работе, ${x.wait} ${plural(x.wait, 'ждёт', 'ждут', 'ждут')} начала${x.over ? `, ${x.over} просрочено` : ''}`}</small></label>`).join('')}</div></fieldset>`,
        onSubmit(d) { const v = d.querySelector('input[name=ex]:checked'); if (!v) return 'Выберите исполнителя'; return actions.assign(t, +v.value).then(x => { done(`Исполнитель назначен: ${user(+v.value)?.name}`, x); }, fail); } });
    }
    case 'start': return quick(() => actions.start(t), 'Заявка в работе');
    case 'reject': return dialog({ title: 'Отказаться от заявки', ok: 'Отказаться', danger: true, body: reasonBody('Почему отказываетесь', 'Например: нужен специалист с допуском') + '<p class="hint">Заявка вернётся администратору, он назначит другого исполнителя.</p>',
      onSubmit(d) { const r = d.querySelector('[name=reason]'); if (!r.value.trim()) return fieldErr(r, 'Напишите причину — администратору будет проще найти замену'); return actions.reject(t, r.value.trim()).then(x => done('Вы отказались от заявки', isAdmin() ? x : null), fail); } });
    /* «Отмена» у исполнителя = отказ: по правилам бэкенда исполнитель возвращает заявку администратору */
    case 'exec_cancel': return dialog({ title: 'Отмена: вернуть заявку', ok: 'Вернуть администратору', cancel: 'Не отменять', danger: true,
      body: reasonBody('Почему отменяете', 'Например: нужен другой специалист, нет запчасти') + '<p class="hint">Заявка уйдёт из вашего списка и вернётся администратору со статусом «Новая». Он получит уведомление.</p>',
      onSubmit(d) { const r = d.querySelector('[name=reason]'); if (!r.value.trim()) return fieldErr(r, 'Напишите причину — администратору нужно понимать, что случилось'); return actions.reject(t, r.value.trim()).then(() => done('Заявка возвращена администратору', null), fail); } });
    case 'complete': {
      let files = [];
      const ex = isExecutor();
      return dialog({ title: ex ? 'Готово' : 'Завершить работы', ok: ex ? 'Отметить «Готово»' : 'Завершить', okIcon: 'check',
        body: `<label class="field"><span>${ex ? 'Комментарий: что сделано' : 'Что сделано'}</span><textarea class="inp" name="res" rows="3" maxlength="2000" placeholder="Например: заменил картридж смесителя, протечки нет" required></textarea></label>
          <div class="field"><span class="flabel">Фото «после» — по желанию</span><label class="drop">${ic('camera')}<span>Добавить фото результата</span><input type="file" accept="${ACCEPT}" multiple class="sr-only" id="aft"></label><div class="thumbs" id="aftT"></div><p class="err" id="aftE"></p></div>`,
        onMount(d) { $('#aft', d).onchange = e => { const errs = []; files = [...e.target.files].filter(f => { const p = fileProblem(f); if (p) errs.push(p); return !p; }).slice(0, Math.max(0, 10 - t.attachments.length)).map(toFile); $('#aftE', d).textContent = errs.join(' '); $('#aftT', d).innerHTML = files.map(f => `<div class="thumb"><div class="th">${f.url ? `<img src="${f.url}" alt="">` : ic('file-text')}</div><span>${esc(f.name)}</span></div>`).join(''); }; },
        onSubmit(d) { const r = d.querySelector('[name=res]'); if (!r.value.trim()) return fieldErr(r, 'Опишите, что сделано — заявитель увидит это при приёмке');
          return actions.complete(t, r.value.trim(), files).then(({ t: x, failed }) => { if (failed.length) toast('Работы отмечены, но не все фото загрузились: ' + failed.join(' ')); done(ex ? 'Готово! Ждём подтверждения заявителя' : 'Работы завершены', x); }, fail); } });
    }
    case 'confirm': return dialog({ title: 'Принять работу', ok: 'Закрыть заявку', okIcon: 'star',
      body: `<p class="small">${esc(t.number)}: ${esc(t.title)}</p>${t.resolution ? `<div class="note ok">${ic('circle-check')}<span><b>Что сделано.</b> ${esc(t.resolution)}</span></div>` : ''}
        <fieldset><legend class="flabel">Как исполнитель справился?</legend><div class="stars">${[1, 2, 3, 4, 5].map(i => `<label><input type="radio" name="rate" value="${i}"><span class="sr-only">${i} из 5</span>${ic('star')}</label>`).join('')}</div></fieldset>
        <label class="field"><span>Комментарий — по желанию</span><textarea class="inp" name="c" rows="2" maxlength="1000" placeholder="Что понравилось или что улучшить"></textarea></label>
        ${t.reopen_count < 1 ? '<p class="hint">Если проблема осталась, закройте окно и нажмите «Переоткрыть».</p>' : ''}`,
      onSubmit(d) { const r = d.querySelector('[name=rate]:checked'); if (!r) return 'Поставьте оценку от 1 до 5'; return actions.confirm(t, +r.value, d.querySelector('[name=c]').value.trim()).then(x => done('Спасибо за оценку! Заявка закрыта', x), fail); } });
    case 'reopen': return dialog({ title: 'Переоткрыть заявку', ok: 'Переоткрыть', body: reasonBody('Что не так', 'Например: кран снова капает') + '<p class="hint">Переоткрыть можно один раз. Сроки начнутся заново.</p>',
      onSubmit(d) { const r = d.querySelector('[name=reason]'); if (!r.value.trim()) return fieldErr(r, 'Опишите, что осталось не так'); return actions.reopen(t, r.value.trim()).then(x => done('Заявка переоткрыта', x), fail); } });
    case 'cancel': return dialog({ title: 'Отменить заявку?', ok: 'Отменить заявку', cancel: 'Не отменять', danger: true, body: reasonBody('Причина', 'Например: починили сами', false) + '<p class="hint">Отменённую заявку нельзя вернуть в работу.</p>',
      onSubmit(d) { return actions.cancel(t, d.querySelector('[name=reason]').value.trim()).then(x => done('Заявка отменена', x), fail); } });
    case 'edit': {
      const roots = S.db.categories.filter(c => !c.parent && !c.virtual && (c.active || c.id === rootCat(t.category)?.id));
      const locs = b => S.db.locations.filter(x => x.building === b && (x.active || x.id === t.location));
      return dialog({ title: 'Изменить заявку', ok: 'Сохранить', wide: true,
        body: `<div class="fgrid">
          <label class="field full"><span>Тема</span><input class="inp" name="title" maxlength="200" value="${esc(t.title)}"></label>
          <label class="field full"><span>Описание</span><textarea class="inp" name="description" rows="3">${esc(t.description)}</textarea></label>
          ${can.priority() ? `<label class="field"><span>Срочность</span><select class="inp" name="priority">${Object.entries(PRIORITY).map(([k, p]) => `<option value="${k}" ${k === t.priority ? 'selected' : ''}>${p.l} — реакция ${p.sla[0]} ч, выполнение ${p.sla[1]} ч</option>`).join('')}</select></label>` : ''}
          <label class="field"><span>Категория</span><select class="inp" name="category"><option value="-1" ${t.category === -1 ? 'selected' : ''}>Другое (без категории)</option>${roots.map(r => `<optgroup label="${esc(r.name)}"><option value="${r.id}" ${r.id === t.category ? 'selected' : ''}>${esc(r.name)} — в целом</option>${S.db.categories.filter(x => x.parent === r.id && (x.active || x.id === t.category)).map(x => `<option value="${x.id}" ${x.id === t.category ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</optgroup>`).join('')}</select></label>
          <label class="field"><span>Помещение</span><select class="inp" name="location">${Object.keys(BUILDINGS).map(b => `<optgroup label="${BUILDINGS[b]}">${locs(b).map(x => `<option value="${x.id}" ${x.id === t.location ? 'selected' : ''}>${esc(x.name)}, ${x.floor} этаж</option>`).join('')}</optgroup>`).join('')}</select></label>
          <label class="field"><span>Уточнение места</span><input class="inp" name="location_detail" maxlength="255" value="${esc(t.location_detail)}"></label></div>
          <p class="hint">${ic('info', 's')} Смена срочности или категории пересчитает сроки. Все изменения попадут в журнал.</p>`,
        onSubmit(d) {
          const g = n => d.querySelector(`[name=${n}]`)?.value;
          const title = g('title').trim();
          if (title.length < 5) return fieldErr(d.querySelector('[name=title]'), 'Тема — не короче 5 символов');
          if (!g('description').trim()) return fieldErr(d.querySelector('[name=description]'), 'Описание не может быть пустым');
          const next = { title, description: g('description').trim(), category: +g('category') === -1 ? null : +g('category'), location: +g('location'), location_detail: g('location_detail').trim() };
          if (can.priority()) next.priority = g('priority');
          const cur = { title: t.title, description: t.description, category: t.category === -1 ? null : t.category, location: t.location, location_detail: t.location_detail, priority: t.priority };
          const patch = Object.fromEntries(Object.entries(next).filter(([k, v]) => v !== cur[k]));
          if (!Object.keys(patch).length) return true;
          return actions.edit(t, patch).then(x => done('Изменения сохранены', x), e => { const f = e?.errors && Object.keys(e.errors)[0]; if (f && d.querySelector(`[name=${f}]`)) return fieldErr(d.querySelector(`[name=${f}]`), e.field(f)) || ''; return fail(e); });
        } });
    }
    case 'link': return dialog({ title: 'Связать с другой заявкой', ok: 'Связать', okIcon: 'link',
      body: `<label class="field"><span>Номер заявки</span><input class="inp num" name="n" placeholder="Например: 2026-00012" autocomplete="off"></label><label class="field"><span>Тип связи</span><select class="inp" name="k">${Object.entries(LINK_KIND).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select></label>`,
      onSubmit(d) {
        const inp = d.querySelector('[name=n]'), v = inp.value.trim();
        if (!v) return fieldErr(inp, 'Введите номер заявки');
        const number = /^\d+$/.test(v) ? `${new Date().getFullYear()}-${v.padStart(5, '0')}` : v;
        return api(`/tickets/by-number/${encodeURIComponent(number)}/`).then(o => {
          if (o.id === t.id) return fieldErr(inp, 'Это та же заявка') || '';
          return actions.link(t, o, d.querySelector('[name=k]').value).then(x => done(`Связь с ${o.number} добавлена`, x));
        }).catch(e => (e?.status === 404 ? fieldErr(inp, 'Заявки с таким номером нет') || '' : fail(e)));
      } });
  }
}

/* ================================================================ новая заявка */
const URGENCY = [['low', 'Не горит', 'Можно сделать на неделе'], ['normal', 'Обычно', 'Мешает, но терпимо'], ['high', 'Мешает работать', 'Нужно сегодня'], ['critical', 'Опасно', 'Искрит, течёт, угроза людям или технике']];
export function createView(ctx) {
  if (ctx.query.done) {
    const t = ticket(ctx.query.done);
    if (t) { const [r, d] = PRIORITY[t.priority].sla; return { title: 'Заявка отправлена', html: `<section class="panel state" aria-labelledby="okH">${ic('circle-check', 'l')}<h2 id="okH">Заявка <span class="num">${t.number}</span> принята</h2><p>Диспетчер назначит исполнителя в течение ${r} ${plural(r, 'часа', 'часов', 'часов')}, работы выполнят за ${d} ${plural(d, 'час', 'часа', 'часов')}. О каждом шаге придёт уведомление.</p><div class="row-flex" style="justify-content:center"><a class="btn pri" href="#/t/${t.id}">Открыть заявку</a><a class="btn" href="#/new">Создать ещё одну</a></div></section>` }; }
  }
  const d = S.ui.drafts.new || {};
  const pre = loc(+ctx.query.loc);
  if (pre) { d.loc = pre.id; d.b = pre.building; d.f = pre.floor; }
  const roots = S.db.categories.filter(c => !c.parent && c.active);
  const rc = d.cat ? rootCat(d.cat)?.id : d.root;
  const b = d.b || 'A', floors = [...new Set(S.db.locations.filter(l => l.building === b).map(l => l.floor))];
  const f = d.f || floors[0], rooms = S.db.locations.filter(l => l.building === b && l.floor === +f && l.active);
  const prio = d.prio || 'normal', [rH, dH] = PRIORITY[prio].sla;
  const html = `<form class="stack" id="newF" novalidate>
    <section class="panel pad" aria-labelledby="q1"><fieldset style="display:grid;gap:14px"><legend id="q1" class="qhead"><span class="qnum" aria-hidden="true">1</span>Что случилось?</legend>
      <div class="tiles" role="radiogroup" aria-labelledby="q1">${roots.map(r => `<label class="tile" style="${catStyle(r.id)}"><input type="radio" name="root" value="${r.id}" ${r.id === rc ? 'checked' : ''}>${ic(r.icon)}${esc(r.name)}</label>`).join('')}</div>
      ${rc === -1 ? '<input type="radio" name="cat" value="-1" checked hidden>' : rc ? `<div class="field"><span class="flabel" id="subL">Точнее</span><div class="chips" role="radiogroup" aria-labelledby="subL" style="${catStyle(rc)}">${S.db.categories.filter(c => c.parent === rc && c.active).map(c => `<label class="chip"><input type="radio" name="cat" value="${c.id}" ${c.id === d.cat ? 'checked' : ''}>${esc(c.name)}</label>`).join('')}</div><p class="err" id="catErr"></p></div>` : '<p class="err" id="catErr"></p>'}
    </fieldset></section>

    <section class="panel pad" aria-labelledby="q2"><fieldset style="display:grid;gap:14px"><legend id="q2" class="qhead"><span class="qnum" aria-hidden="true">2</span>Где?</legend>
      <div class="row-flex" style="align-items:flex-end;gap:12px">
        <div class="field"><span class="flabel" id="bL">Корпус</span><div class="seg" style="--n:2;--i:${b === 'B' ? 1 : 0}" role="radiogroup" aria-labelledby="bL"><span class="lens" data-flip="seg-new-b"></span>${Object.entries(BUILDINGS).map(([k, v]) => `<label><input type="radio" name="b" value="${k}" ${k === b ? 'checked' : ''}>${v}</label>`).join('')}</div></div>
        <label class="field" style="width:140px"><span>Этаж</span><select class="inp" name="f">${floors.map(x => `<option ${+x === +f ? 'selected' : ''}>${x}</option>`).join('')}</select></label>
        <label class="field" style="flex:1 1 220px"><span>Помещение</span><select class="inp" name="loc"><option value="">Выберите помещение</option>${rooms.map(l => `<option value="${l.id}" ${l.id === d.loc ? 'selected' : ''}>${esc(l.name)} · ${ZONES[l.zone].l}</option>`).join('')}</select></label>
      </div>
      <label class="field"><span>Уточнение места — по желанию</span><input class="inp" name="detail" maxlength="200" value="${esc(d.detail || '')}" placeholder="Например: стол у окна, вторая кабинка"></label>
    </fieldset></section>

    <section class="panel pad" aria-labelledby="q3"><fieldset style="display:grid;gap:14px"><legend id="q3" class="qhead"><span class="qnum" aria-hidden="true">3</span>Опишите проблему</legend>
      <label class="field"><span>Коротко, что не так</span><input class="inp" name="title" maxlength="120" value="${esc(d.title || '')}" placeholder="${d.cat ? esc(cat(d.cat).name) : 'Например: капает кран на кухне'}"></label>
      <label class="field"><span>Подробности</span><textarea class="inp" name="desc" rows="3" maxlength="2000" placeholder="Когда началось, что уже пробовали, как попасть в помещение">${esc(d.desc || '')}</textarea></label>
      <div class="field"><span class="flabel">Фото или видео — по желанию</span>
        <label class="drop" id="dropN">${ic('camera')}<span>Перетащите файлы сюда или <u>выберите</u></span><span class="hint">Фото и PDF до 10 МБ, видео до 100 МБ, не больше 10 файлов</span><input type="file" id="nFiles" accept="${ACCEPT}" multiple class="sr-only"></label>
        <div class="thumbs" id="nThumbs"></div><p class="err" id="nFileErr" role="alert"></p></div></fieldset>
    </section>

    ${has('admin') ? `<section class="panel pad" aria-labelledby="q4"><fieldset style="display:grid;gap:14px"><legend id="q4" class="qhead"><span class="qnum" aria-hidden="true">4</span>Насколько срочно?</legend>
      <div class="pick" style="grid-template-columns:repeat(auto-fit,minmax(200px,1fr))">${URGENCY.map(([k, l, h]) => `<label class="pickc"><input type="radio" name="prio" value="${k}" ${k === prio ? 'checked' : ''}><b>${l}</b><span></span><small>${h}</small></label>`).join('')}</div>
      <p class="note info" id="slaHint">${ic('clock')}<span>Исполнителя назначат в течение <b class="num">${rH} ${plural(rH, 'часа', 'часов', 'часов')}</b>, выполнят за <b class="num">${dH} ${plural(dH, 'час', 'часа', 'часов')}</b>.</span></p>
    </fieldset></section>

    ` : ''}
    <div class="formbar"><p class="err" id="formErr" role="alert"></p><a class="btn ghost" href="#/" id="newCancel">Отмена</a><button type="submit" class="btn pri" id="sendNew">${ic('send')}Отправить заявку</button></div>
  </form>`;
  let files = [];
  return { title: 'Новая заявка', sub: 'Черновик сохраняется, пока вы заполняете.', html, bind() {
    const F = $('#newF');
    const keep = (patch, redraw = false) => { S.ui.drafts.new = { ...(S.ui.drafts.new || {}), ...patch }; saveUi(); if (redraw) rerender({ soft: true }); };
    F.addEventListener('change', e => {
      const n = e.target.name, v = e.target.value;
      if (n === 'root') return keep({ root: +v, cat: null }, true);
      if (n === 'cat') return keep({ cat: +v });
      if (n === 'b') return keep({ b: v, f: null, loc: null }, true);
      if (n === 'f') return keep({ f: +v, loc: null }, true);
      if (n === 'loc') return keep({ loc: +v || null });
      if (n === 'prio') return keep({ prio: v }, true);
    });
    F.addEventListener('input', e => { const n = e.target.name; if (['title', 'desc', 'detail'].includes(n)) keep({ [n]: e.target.value }); });
    const show = () => { $('#nThumbs').innerHTML = files.map((x, i) => `<div class="thumb"><div class="th">${x.url ? `<img src="${x.url}" alt="">` : ic('file-text')}</div><span>${esc(x.name)}</span><button type="button" data-rm="${i}" aria-label="Убрать ${esc(x.name)}">${ic('x', 's')}</button></div>`).join(''); $$('[data-rm]').forEach(b => (b.onclick = () => { files.splice(+b.dataset.rm, 1); show(); })); };
    const add = list => { const errs = []; for (const x of list) { const p = fileProblem(x); if (p) errs.push(p); else if (files.length >= 10) { errs.push('Не больше 10 файлов.'); break; } else files.push(toFile(x)); } $('#nFileErr').textContent = errs.join(' '); show(); };
    $('#nFiles').onchange = e => add([...e.target.files]);
    const dz = $('#dropN');
    dz.addEventListener('dragover', e => { e.preventDefault(); dz.classList.add('over'); });
    dz.addEventListener('dragleave', () => dz.classList.remove('over'));
    dz.addEventListener('drop', e => { e.preventDefault(); dz.classList.remove('over'); add([...e.dataTransfer.files]); });
    let sending = false;
    F.onsubmit = async e => {
      e.preventDefault();
      if (sending) return; // защита от повторной отправки
      const dd = S.ui.drafts.new || {};
      const c = F.querySelector('[name=cat]:checked'), l = F.querySelector('[name=loc]');
      /* показываем все ошибки сразу; поля отмечаем снизу вверх, чтобы фокус остался на самой верхней */
      const typed = F.title.value.trim(), title = typed || (c ? cat(+c.value).name : '');
      const errs = [];
      if (!F.desc.value.trim()) errs.push([F.desc, 'Опишите проблему — исполнителю нужно понять, что случилось']);
      if ((c || typed) && title.length < 5) errs.push([F.title, 'Тема — не короче 5 символов']); /* пустая тема возьмётся из категории */
      if (!l.value) errs.push([l, 'Выберите помещение — иначе исполнитель не найдёт место']);
      errs.forEach(([el, msg]) => fieldErr(el, msg));
      const ce = $('#catErr');
      if (ce) ce.textContent = c ? '' : dd.root ? 'Уточните, что именно случилось' : 'Выберите, что случилось';
      if (!c) (F.querySelector('[name=cat]') || F.querySelector('[name=root]')).focus();
      if (!c || errs.length) { announce(`Проверьте форму: ${errs.length + (c ? 0 : 1)} ${plural(errs.length + (c ? 0 : 1), 'поле', 'поля', 'полей')} с ошибкой`); return; }
      const btn = $('#sendNew'), label = btn.innerHTML;
      sending = true; btn.disabled = true; btn.setAttribute('aria-busy', 'true'); btn.innerHTML = '<span class="spin" aria-hidden="true"></span>Отправляем…';
      $('#formErr').textContent = '';
      try {
        const { t, failed } = await actions.create({ title, description: F.desc.value.trim(), category: +c.value, location: +l.value, location_detail: F.detail.value.trim() }, files);
        delete S.ui.drafts.new; saveUi();
        if (failed.length) toast('Заявка создана, но не все файлы загрузились: ' + failed.join(' '));
        go('/new?done=' + t.id);
      } catch (err) {
        sending = false; btn.disabled = false; btn.removeAttribute('aria-busy'); btn.innerHTML = label;
        if (err?.code === 'SESSION_EXPIRED') return;
        const map = { title: F.title, description: F.desc, location: l, location_detail: F.detail };
        const f = err?.errors && Object.keys(err.errors).find(k => map[k]);
        if (f) return fieldErr(map[f], err.field(f));
        $('#formErr').textContent = err?.text || 'Не удалось отправить заявку. Попробуйте ещё раз.';
      }
    };
  } };
}
