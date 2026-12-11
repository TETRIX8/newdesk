/* Экраны: карта, уведомления, профиль, отчёты, пользователи, ошибки. */
import {
  S, $, $$, esc, ic, avatar, when, ago, dur, plural, firstName, user, loc, cat, rootCat, ticket, locLabel, dayDiff, dateShort,
  STATUS, ACTIVE, chipSt, chipPr, dueHtml, has, can, primaryRole, visibleTickets, isOverdue, isReactOverdue, slaOf,
  saveUi, toast, announce, dialog, fieldErr, go, setQuery, rerender, applyBackground, logout, BGS,
  ROLES, ZONES, BUILDINGS, PRIORITY, isAdmin, pill, toggleTheme, catStyle, catBadge,
} from './core.js';
import { notif, profile, users as usersApi, exportCsv, reportPeriod, failToast } from './store.js';

const panel = (title, body, { count, link, id } = {}) => `<section class="panel" ${id ? `aria-labelledby="${id}"` : ''}><div class="ph"><h2 ${id ? `id="${id}"` : ''}>${title}${count != null ? ` <span class="count">${count}</span>` : ''}</h2>${link || ''}</div>${body}</section>`;
const pct = (a, b) => b ? Math.round(a / b * 100) + ' %' : '—';
const trowLite = t => `<a class="rowi" href="#/t/${t.id}"><span class="rl">${catBadge(t.category)}<span class="rl-t"><span class="t">${esc(t.title)}</span><span class="m"><span class="num">${t.number}</span>${t.assignee ? esc(user(t.assignee).name) : 'Исполнитель не назначен'}</span></span></span><span class="r">${chipSt(t.status)}${dueHtml(t)}</span></a>`;

/* ---------- ошибки ---------- */
export function notFound(ctx, msg = 'Такой страницы нет. Возможно, ссылка устарела или в ней опечатка.') {
  return { title: 'Не нашли', html: `<section class="panel state">${ic('search', 'l')}<h2>Страница не найдена</h2><p>${msg}</p><div class="row-flex"><a class="btn pri" href="#/">На обзор</a><a class="btn" href="#/tickets">К заявкам</a></div></section>` };
}
export function forbidden(ctx, r, msg, head = 'У вас нет доступа к этому разделу') {
  const need = r?.roles?.map(x => ROLES[x].toLowerCase()).join(', ');
  return { title: 'Нет доступа', html: `<section class="panel state">${ic('lock', 'l')}<h2>${head}</h2><p>${msg || `Раздел доступен ролям: ${need}. Ваша роль — ${ROLES[primaryRole()].toLowerCase()}. Если доступ нужен для работы, напишите администратору кампуса.`}</p><a class="btn pri" href="#/">На обзор</a></section>` };
}

/* ================================================================ карта */
export function mapView(ctx) {
  const q = ctx.query, b = q.b === 'B' ? 'B' : 'A', vis = visibleTickets().filter(t => ACTIVE.includes(t.status) || t.status === 'done');
  const floors = [...new Set(S.db.locations.filter(l => l.building === b).map(l => l.floor))].sort((x, y) => y - x);
  const room = loc(+q.room);
  const roomInfo = l => { const ts = vis.filter(t => t.location === l.id); return { ts, bad: ts.some(t => isOverdue(t) || isReactOverdue(t)) }; };
  const totalB = k => vis.filter(t => loc(t.location)?.building === k).length;
  const html = `
    <div class="row-flex">
      <div class="seg" style="--n:2;--i:${b === 'B' ? 1 : 0}" role="group" aria-label="Корпус"><span class="lens" data-flip="seg-map"></span>${Object.entries(BUILDINGS).map(([k, v]) => `<a href="#/map?${new URLSearchParams({ ...q, b: k, room: '' })}" ${k === b ? 'aria-current="page"' : ''}>${v} <span class="num muted">${totalB(k)}</span></a>`).join('')}</div>
      <p class="mlegend"><span><i class="bad"></i>Есть просрочка</span><span><i class="has"></i>Есть открытые ${can.allTickets() ? '' : 'ваши '}заявки</span><span><i></i>Заявок нет</span></p>
    </div>
    <div class="grid g2">
      <section class="panel pad" aria-label="План: ${BUILDINGS[b]}"><div class="plan">${floors.map(f => `<div class="floor"><span class="fl">${f}<span class="sr-only"> этаж</span></span><div class="rooms">${S.db.locations.filter(l => l.building === b && l.floor === f).map(l => { const ri = roomInfo(l); return `<a class="room ${ri.bad ? 'bad' : ri.ts.length ? 'has' : ''}" href="#/map?${new URLSearchParams({ ...q, b, room: l.id })}" ${room?.id === l.id ? 'aria-current="true"' : ''} style="text-decoration:none;color:inherit"><b>${esc(l.name)}</b><small>${ic(ZONES[l.zone].i, 's')}${ZONES[l.zone].l}</small>${ri.ts.length ? `<span class="cnt ${ri.bad ? 'bad' : 'has'}">${ri.ts.length} ${plural(ri.ts.length, 'заявка', 'заявки', 'заявок')}${ri.bad ? ', есть просрочка' : ''}</span>` : '<small>Заявок нет</small>'}</a>`; }).join('')}</div></div>`).join('')}</div></section>
      ${room ? panel(esc(room.name), `<div class="pb" style="display:grid;gap:4px"><p class="small muted">${esc(locLabel(room))} · ${ZONES[room.zone].l}</p></div>
          <div class="rows">${roomInfo(room).ts.map(trowLite).join('') || '<p class="pb small muted">Открытых заявок здесь нет.</p>'}</div>
          <div class="pb row-flex" style="padding-top:12px">${q.pick ? `<button type="button" class="btn pri" id="pickRoom">${ic('check')}Выбрать это помещение</button>` : (can.create() ? `<a class="btn pri" href="#/new?loc=${room.id}">${ic('plus')}Заявка в этом помещении</a>` : '')}</div>`, { id: 'roomH' })
        : panel('Выберите помещение', `<p class="pb small muted">Нажмите на помещение на плане, чтобы увидеть его заявки${can.create() ? ' или создать новую' : ''}.</p>`, { id: 'roomH' })}
    </div>`;
  return { title: 'Карта кампуса', sub: q.pick ? 'Выберите помещение для новой заявки' : `${vis.length} ${plural(vis.length, 'открытая заявка', 'открытые заявки', 'открытых заявок')} на плане`, html, bind() {
    const p = $('#pickRoom'); if (p) p.onclick = () => { S.ui.drafts.new = { ...(S.ui.drafts.new || {}), b: room.building, f: room.floor, loc: room.id }; saveUi(); go('/new'); };
  } };
}

/* ================================================================ уведомления */
const NTXT = {
  ticket_created: ['sparkles', 'Новая заявка'], ticket_assigned: ['user-plus', ''], ticket_started: ['play', 'Исполнитель начал работу'],
  ticket_rejected: ['arrow-left', 'Исполнитель отказался от заявки'], ticket_completed: ['circle-check', 'Работы выполнены — примите и оцените'],
  ticket_reopened: ['rotate-ccw', 'Заявку переоткрыли'], ticket_closed: ['shield', 'Заявка закрыта'], ticket_cancelled: ['ban', 'Заявку отменили'],
  ticket_commented: ['message-square', 'Новый комментарий'], sla_breached: ['triangle-alert', 'Нарушен срок'], sla_due_soon: ['clock', 'Срок скоро истекает'],
  file_added: ['paperclip', 'Добавлен файл'], ticket_changed: ['pencil', 'Заявку изменили'],
};
export const NTYPES = { ticket_created: 'Заявка создана', ticket_assigned: 'Назначен исполнитель', ticket_started: 'Работы начаты', ticket_rejected: 'Исполнитель отказался', ticket_completed: 'Заявка выполнена', ticket_reopened: 'Заявка переоткрыта', ticket_closed: 'Заявка закрыта', ticket_cancelled: 'Заявка отменена', ticket_commented: 'Новый комментарий', sla_breached: 'Нарушен срок', sla_due_soon: 'Срок скоро истекает', file_added: 'Добавлен файл', ticket_changed: 'Заявка изменена' };
function ntext(n) {
  return n.title || NTXT[n.type]?.[1] || NTYPES[n.type];
}
export function notificationsView(ctx) {
  const f = ctx.query.f === 'unread' ? 'unread' : 'all';
  const mine = S.db.notifications.filter(n => n.user === S.me.id), list = f === 'unread' ? mine.filter(n => !n.read) : mine;
  const un = mine.filter(n => !n.read).length;
  const groups = []; let last = null;
  for (const n of list.slice(0, 80)) { const k = dayDiff(n.at), lbl = k === 0 ? 'Сегодня' : k === -1 ? 'Вчера' : dateShort(n.at); if (lbl !== last) { groups.push({ lbl, items: [] }); last = lbl; } groups.at(-1).items.push(n); }
  const html = `
    <div class="row-flex"><nav class="tabs" aria-label="Фильтр"><a class="tab" href="#/notifications" ${f === 'all' ? 'aria-current="true"' : ''}>${f === 'all' ? pill('tabs-n') : ''}Все <span class="n">${mine.length}</span></a><a class="tab" href="#/notifications?f=unread" ${f === 'unread' ? 'aria-current="true"' : ''}>${f === 'unread' ? pill('tabs-n') : ''}Непрочитанные <span class="n">${un}</span></a></nav>
      <span style="margin-left:auto" class="row-flex">${un ? `<button type="button" class="btn sm" id="readAll">${ic('check', 's')}Прочитать все</button>` : ''}<a class="btn sm ghost" href="#/profile#notify">${ic('sliders-horizontal', 's')}Настроить</a></span></div>
    <section class="panel" aria-label="Уведомления">${groups.length ? groups.map(g => `<h2 class="daygrp">${g.lbl}</h2>${g.items.map(n => { const t = ticket(n.ticket) || { id: n.ticket, title: n.body || '', number: n.number }; return `<a class="nt ${n.read ? '' : 'unread'}" href="#/t/${t.id}" data-n="${n.id}"><span class="ni">${ic(NTXT[n.type]?.[0] || 'bell', 's')}</span><span class="nx">${n.read ? '' : '<span class="sr-only">Непрочитанное. </span>'}${esc(ntext(n))}${t.title ? `: «${esc(t.title)}»` : ''}</span>${n.read ? '<span></span>' : '<span class="dot" aria-hidden="true"></span>'}<span class="nm"><span class="num">${t.number}</span>, ${esc(ago(n.at))}</span></a>`; }).join('')}`).join('')
      : `<div class="state">${ic('bell', 'l')}<h2>${f === 'unread' ? 'Всё прочитано' : 'Уведомлений нет'}</h2><p>Здесь появятся новости по вашим заявкам: назначения, комментарии, сроки.</p></div>`}</section>`;
  return { title: 'Уведомления', sub: un ? `${un} ${plural(un, 'непрочитанное', 'непрочитанных', 'непрочитанных')}` : 'Всё прочитано', html, bind() {
    $$('[data-n]').forEach(a => a.addEventListener('click', () => { const n = S.db.notifications.find(x => String(x.id) === a.dataset.n); if (n && !n.read) notif.read(n).catch(() => {}); }));
    const ra = $('#readAll'); if (ra) ra.onclick = async () => { ra.disabled = true; try { await notif.readAll(); rerender(); toast('Все уведомления прочитаны'); } catch (e) { ra.disabled = false; failToast(e); } };
  } };
}

/* ================================================================ профиль */
export function profileView() {
  const u = S.me, p = u.prefs ||= { email: true, off: [], quiet: false, qs: '22:00', qe: '08:00' };
  const groups = [['Ход заявки', ['ticket_created', 'ticket_assigned', 'ticket_started', 'ticket_rejected', 'ticket_completed', 'ticket_reopened', 'ticket_closed', 'ticket_cancelled', 'ticket_changed']], ['Сроки', ['sla_breached', 'sla_due_soon']], ['Комментарии и файлы', ['ticket_commented', 'file_added']]];
  const html = `<div class="grid g2e">
    <div class="stack">
      <section class="panel pad" aria-labelledby="pH" style="display:grid;gap:14px"><div class="row-flex">${avatar(u, 'l')}<div><h2 id="pH" style="font-size:17px">${esc(u.name)}</h2><p class="small muted">${u.roles.filter(r => r !== 'employee' || u.roles.length === 1).map(r => ROLES[r]).join(', ')}</p></div></div>
        <form id="meF" class="fgrid" novalidate>
          <label class="field full"><span>Имя и фамилия</span><input class="inp" name="name" value="${esc(u.name)}" autocomplete="name"></label>
          <label class="field"><span>Телефон</span><input class="inp" name="phone" type="tel" value="${esc(u.phone)}" autocomplete="tel" placeholder="+7 900 000-00-00"></label>
          <label class="field"><span>Почта</span><input class="inp" value="${esc(u.email)}" readonly aria-describedby="mailH"><span class="hint" id="mailH">Почту меняет администратор</span></label>
          <div class="full"><button class="btn" type="submit">Сохранить</button></div></form></section>
      <section class="panel pad" aria-labelledby="lookH" style="display:grid;gap:18px"><h2 id="lookH" style="font-size:15.5px">Внешний вид</h2>
        <div class="row-flex" style="gap:16px 24px;align-items:flex-start">
          <fieldset><legend class="flabel">Тема</legend><div class="seg" style="--n:2;--i:${S.ui.theme === 'light' ? 1 : 0}"><span class="lens" data-flip="seg-theme"></span>${[['dark', 'Тёмная тема', 'moon'], ['light', 'Светлая тема', 'sun']].map(([k, v, i]) => `<label title="${v}"><input type="radio" name="theme" value="${k}" ${(S.ui.theme === 'light' ? 'light' : 'dark') === k ? 'checked' : ''}>${ic(i)}<span class="sr-only">${v}</span></label>`).join('')}</div></fieldset>
          <fieldset><legend class="flabel">Анимации и движение фона</legend><div class="seg" style="--n:2;--i:${S.ui.motion === 'off' ? 1 : 0}"><span class="lens" data-flip="seg-motion"></span>${[['on', 'Включены'], ['off', 'Выключены']].map(([k, v]) => `<label><input type="radio" name="motion" value="${k}" ${(S.ui.motion === 'off' ? 'off' : 'on') === k ? 'checked' : ''}>${v}</label>`).join('')}</div></fieldset>
        </div>
        <fieldset><legend class="flabel">Фон</legend><div class="bgpick">${Object.entries(BGS).map(([k, v]) => `<label><input type="radio" name="bg" value="${k}" ${S.ui.bg === k ? 'checked' : ''}><span class="pv" style="${k === 'none' ? '' : `background-image:url(assets/bg/${k}.jpg)`}"></span>${v}</label>`).join('')}</div></fieldset>
      </section>
      <section class="panel pad" aria-labelledby="pwH" style="display:grid;gap:10px"><h2 id="pwH" style="font-size:15px">Пароль</h2><p class="small muted">На тестовом стенде аккаунты общие, поэтому смену пароля в интерфейсе не показываем. В API она есть: POST /auth/password/.</p></section>
    </div>
    <section class="panel pad" id="notify" aria-labelledby="nH" style="display:grid;gap:14px"><h2 id="nH" style="font-size:15px">${can.notifications() ? "Уведомления на почту" : "Демо-данные"}</h2>
      ${!can.notifications() ? '<p class="small muted">О ходе заявки сообщит администратор. Здесь можно вернуть демо-данные или выйти.</p>' : `<form id="nF" style="display:grid;gap:14px" novalidate>
        <label class="switch"><input type="checkbox" name="email" ${p.email ? 'checked' : ''}>Присылать письма о заявках</label>
        ${groups.map(([g, ts]) => `<fieldset ${p.email ? '' : 'disabled'} style="display:grid;gap:8px"><legend class="flabel">${g}</legend>${ts.map(t => `<label class="check"><input type="checkbox" name="t" value="${t}" ${p.off.includes(t) ? '' : 'checked'}>${NTYPES[t]}</label>`).join('')}</fieldset>`).join('')}
        <fieldset style="display:grid;gap:10px"><legend class="flabel">Тихий режим</legend>
          <label class="switch"><input type="checkbox" name="quiet" ${p.quiet ? 'checked' : ''}>Не присылать письма ночью</label>
          <div class="row-flex"><label class="field" style="width:140px"><span>С</span><input class="inp" type="time" name="qs" value="${p.qs}" ${p.quiet ? '' : 'disabled'}></label><label class="field" style="width:140px"><span>До</span><input class="inp" type="time" name="qe" value="${p.qe}" ${p.quiet ? '' : 'disabled'}></label></div>
          <p class="hint">Уведомления в приложении приходят всегда, тихий режим касается только писем.</p></fieldset>
        <div><button class="btn" type="submit">Сохранить настройки</button></div></form>`}
      <hr style="border:0;border-top:1px solid var(--line2);width:100%">
      <div class="row-flex"><button type="button" class="btn ghost" id="logout">${ic('log-out')}Выйти</button></div>
    </section></div>`;
  return { title: 'Профиль и настройки', html, bind() {
    $('#meF').onsubmit = async e => { e.preventDefault(); const f = e.target; if (!f.name.value.trim()) return fieldErr(f.name, 'Имя не может быть пустым'); const b = f.querySelector('button[type=submit]'); b.disabled = true; try { await profile.save({ full_name: f.name.value.trim(), phone: f.phone.value.trim() }); rerender(); toast('Профиль сохранён'); } catch (err) { b.disabled = false; if (err.field?.('phone')) return fieldErr(f.phone, err.field('phone')); failToast(err); } };
    const nf = $('#nF');
    if (nf) nf.onchange = e => { if (e.target.name === 'email') $$('fieldset', nf).slice(0, 3).forEach(fs => (fs.disabled = !e.target.checked)); if (e.target.name === 'quiet') ['qs', 'qe'].forEach(n => (nf[n].disabled = !e.target.checked)); };
    if (nf) nf.onsubmit = e => { e.preventDefault(); if (nf.quiet.checked && (!nf.qs.value || !nf.qe.value)) return fieldErr(nf.qs.value ? nf.qe : nf.qs, 'Укажите время начала и конца тихого режима');
      const b = nf.querySelector('button[type=submit]'); b.disabled = true; profile.savePrefs({ email: nf.email.checked, off: $$('[name=t]', nf).filter(c => !c.checked).map(c => c.value), quiet: nf.quiet.checked, qs: nf.qs.value, qe: nf.qe.value }).then(() => { b.disabled = false; toast('Настройки уведомлений сохранены'); }, err => { b.disabled = false; failToast(err); }); };
    $$('[name=bg]').forEach(r => (r.onchange = () => { S.ui.bg = r.value; saveUi(); applyBackground(); announce(`Фон: ${BGS[r.value]}`); }));
    $$('[name=motion]').forEach(r => (r.onchange = () => { S.ui.motion = r.value; saveUi(); applyBackground(); rerender({ soft: true }); }));
    $$('[name=theme]').forEach(r => (r.onchange = () => { if ((S.ui.theme === 'light' ? 'light' : 'dark') !== r.value) toggleTheme(r.closest('label')); r.closest('.seg').style.setProperty('--i', r.value === 'light' ? 1 : 0); }));

    $('#logout').onclick = logout;
    if (location.hash.includes('#notify')) $('#notify').scrollIntoView();
  } };
}

/* ================================================================ отчёты */
export function reportsView(ctx) {
  const P = { 7: '7 дней', 30: '30 дней', 90: '90 дней', all: 'Всё время' }, p = P[ctx.query.p] ? ctx.query.p : '30';
  const { summary: s, sla, cats, locs, execs } = S.reports;
  const pctTxt = v => (v == null ? '—' : String(v).replace('.', ',') + ' %');
  const num = v => (v == null ? '—' : (Math.round(v * 10) / 10).toString().replace('.', ','));
  /* строка: [подпись, число, класс полосы, стиль строки — например цвет категории] */
  const bars = rows => { const m = Math.max(1, ...rows.map(r => r[1])); return `<div class="pb bars">${rows.map(r => `<div class="bar${r[3] ? ' cc' : ''}"${r[3] ? ` style="${r[3]}"` : ''}><span>${r[0]}</span><span class="num">${r[1]}</span><span class="track"><span class="fill ${r[2] || ''}" style="width:${r[1] / m * 100}%"></span></span></div>`).join('') || '<p class="small muted">Заявок за период нет.</p>'}</div>`; };
  const slaKpi = (b, l) => `<div class="panel kpi ${b.total && b.on_time_percent < 80 ? 'bad' : ''}"><span class="v">${pctTxt(b.on_time_percent)}</span><span class="l">${l}</span><span class="d">${b.total ? `${b.on_time} из ${b.total} вовремя` : 'Нет данных'}</span></div>`;
  const html = `
    <div class="row-flex"><div class="seg" style="--n:4;--i:${Object.keys(P).indexOf(p)}" role="group" aria-label="Период"><span class="lens" data-flip="seg-period"></span>${Object.entries(P).map(([k, v]) => `<a href="#/reports?p=${k}" ${k === p ? 'aria-current="page"' : ''}>${v}</a>`).join('')}</div>
      <button type="button" class="btn" id="csv" style="margin-left:auto">${ic('download')}Скачать CSV</button></div>
    <div class="kpis">
      <div class="panel kpi"><span class="v">${s.total}</span><span class="l">Создано</span><span class="d">${s.open} открыто, ${s.by_status.closed || 0} закрыто</span></div>
      ${slaKpi(sla.reaction, 'Реакция вовремя')}${slaKpi(sla.completion, 'Выполнение вовремя')}
      <div class="panel kpi"><span class="v">${num(s.avg_rating)}</span><span class="l">Средняя оценка</span><span class="d">Среднее решение: ${s.avg_resolution_hours == null ? '—' : num(s.avg_resolution_hours) + ' ч'}</span></div>
    </div>
    <div class="grid g2">
      ${panel('По статусам', bars(Object.keys(STATUS).map(k => [STATUS[k], s.by_status[k] || 0]).filter(r => r[1])), { id: 'rSt' })}
      ${panel('По срочности', bars(Object.keys(PRIORITY).reverse().map(k => [PRIORITY[k].l, s.by_priority[k] || 0, k === 'critical' ? 'bad' : k === 'high' ? 'warn' : '']).filter(r => r[1])), { id: 'rPr' })}
    </div>
    <div class="grid g2e">
      ${panel('По категориям', bars(cats.filter(c => c.tickets).sort((a, b) => b.tickets - a.tickets).map(c => [esc(c.category) + (c.overdue ? ` <span class="muted">· просрочено ${c.overdue}</span>` : ''), c.tickets, '', catStyle(S.db.categories.find(x => x.name === c.category)?.id ?? -1)])), { id: 'rCat' })}
      ${panel('Где чаще ломается', bars(locs.map(l => [esc(l.location), l.tickets])), { id: 'rLoc' })}
    </div>
    ${panel('Исполнители', `<div class="tblw"><table class="tbl cards"><thead><tr><th scope="col">Исполнитель</th><th scope="col" class="r">Назначено</th><th scope="col" class="r">В работе</th><th scope="col" class="r">Закрыто</th><th scope="col" class="r">Просрочено</th><th scope="col" class="r">Оценка</th></tr></thead><tbody>${execs.map(x => `<tr><td class="c-main"><span class="who">${avatar({ name: x.full_name })}${esc(x.full_name || x.email)}</span></td><td class="r num" data-l="Назначено">${x.assigned}</td><td class="r num" data-l="В работе">${x.in_progress}</td><td class="r num" data-l="Закрыто">${x.closed}</td><td class="r num" data-l="Просрочено">${x.overdue ? `<span style="color:var(--danger)">${x.overdue}</span>` : 0}</td><td class="r num" data-l="Оценка">${num(x.avg_rating)}</td></tr>`).join('')}</tbody></table></div>`, { id: 'rEx' })}
    <section class="panel pad" aria-labelledby="rHow" style="display:grid;gap:8px"><h2 id="rHow" style="font-size:15px">Как считаем</h2>
      <p class="small">Данные считает сервер по заявкам, созданным за выбранный период. <b>Реакция вовремя</b> — исполнителя назначили до срока реакции. <b>Выполнение вовремя</b> — работы завершили до срока выполнения.</p></section>`;
  return { title: 'Отчёты', sub: `Заявки, созданные за ${P[p].toLowerCase()}`, html, bind() {
    $('#csv').onclick = async () => { const b = $('#csv'); b.disabled = true; try { await exportCsv(reportPeriod(ctx.query)); toast('Файл CSV скачан'); } catch (e) { failToast(e); } b.disabled = false; };
  } };
}

/* ================================================================ пользователи */
export function usersView(ctx) {
  const tab = ['pending', 'blocked'].includes(ctx.query.tab) ? ctx.query.tab : 'all', text = (ctx.query.q || '').trim().toLowerCase();
  const T = { all: ['Все', u => u.status !== 'deleted'], pending: ['Ждут подтверждения', u => u.status === 'pending_approval'], blocked: ['Заблокированные', u => u.status === 'blocked'] };
  const list = S.db.users.filter(T[tab][1]).filter(u => !text || (u.name + ' ' + u.email).toLowerCase().includes(text));
  const admin = can.manageUsers();
  const stTag = { active: '<span class="tag ok">Активен</span>', pending_approval: '<span class="tag warn">Ждёт подтверждения</span>', blocked: '<span class="tag bad">Заблокирован</span>' };
  const html = `
    <div class="row-flex"><nav class="tabs" aria-label="Подборки">${Object.entries(T).map(([k, [l, f]]) => `<a class="tab" href="#/users?tab=${k}" ${k === tab ? 'aria-current="true"' : ''}>${k === tab ? pill('tabs-u') : ''}${l} <span class="n">${S.db.users.filter(f).length}</span></a>`).join('')}</nav>
      <form class="search" id="uS" style="margin-left:auto" role="search"><label class="sr-only" for="uq">Найти по имени или почте</label>${ic('search')}<input id="uq" type="search" placeholder="Имя или почта" value="${esc(ctx.query.q || '')}"></form></div>
    ${admin ? '' : '<p class="note info">' + ic('info') + '<span>Подтверждать аккаунты, менять роли и блокировать может администратор.</span></p>'}
    <section class="panel" aria-label="Пользователи">${list.length ? `<div class="tblw"><table class="tbl cards"><thead><tr><th scope="col">Пользователь</th><th scope="col">Роли</th><th scope="col">Статус</th><th scope="col" class="hide-m">Заявок</th>${admin ? '<th scope="col"><span class="sr-only">Действия</span></th>' : ''}</tr></thead>
      <tbody>${list.map(u => `<tr><td class="c-main"><span class="who">${avatar(u)}<span style="display:grid"><b>${esc(u.name)}${u.id === S.me.id ? ' <span class="muted">(вы)</span>' : ''}</b><span class="muted">${esc(u.email)}</span></span></span></td>
        <td><span class="row-flex" style="gap:4px">${u.roles.filter(r => r !== 'employee' || u.roles.length === 1).map(r => `<span class="tag">${ROLES[r]}</span>`).join('')}</span></td><td>${stTag[u.status] || ''}</td>
        <td class="hide-m num">${S.db.tickets.filter(t => t.applicant === u.id || t.assignee === u.id).length}</td>
        ${admin ? `<td class="r">${u.id === S.me.id ? '' : u.status === 'pending_approval' ? `<button type="button" class="btn sm pri" data-ua="approve" data-u="${u.id}">Подтвердить</button>` : u.status === 'blocked' ? '<span class="small muted">Разблокировка — в админке</span>' : `<button type="button" class="btn sm" data-ua="roles" data-u="${u.id}">Роли</button> <button type="button" class="btn sm danger" data-ua="block" data-u="${u.id}">Заблокировать</button>`}</td>` : ''}</tr>`).join('')}</tbody></table></div>`
      : `<div class="state">${ic('users', 'l')}<h2>${tab === 'pending' ? 'Новых регистраций нет' : 'Никого не нашли'}</h2><p>${text ? 'Попробуйте другое имя или почту.' : tab === 'blocked' ? 'Заблокированных пользователей нет.' : 'Когда кто-то зарегистрируется, он появится здесь.'}</p></div>`}</section>`;
  return { title: 'Пользователи', sub: `${S.db.users.length} ${plural(S.db.users.length, 'аккаунт', 'аккаунта', 'аккаунтов')}`, html, bind() {
    $('#uS').onsubmit = e => { e.preventDefault(); setQuery({ ...ctx.query, q: $('#uq').value.trim() }); rerender({ focus: 'uq' }); };
    $('#uq').oninput = e => { clearTimeout(window._uq); window._uq = setTimeout(() => { setQuery({ ...ctx.query, q: e.target.value.trim() }); rerender({ focus: 'uq' }); }, 250); };
    $$('[data-ua]').forEach(b => (b.onclick = () => {
      const u = user(+b.dataset.u);
      const roleBody = cur => `<p class="small">${esc(u.name)}, ${esc(u.email)}</p><fieldset style="display:grid;gap:8px"><legend class="flabel">Роль</legend>${['employee', 'executor', 'admin'].map(r => `<label class="check"><input type="radio" name="r" value="${r}" ${(r === 'admin' ? cur.some(x => ['admin', 'dispatcher', 'manager'].includes(x)) : r === 'executor' ? cur.includes('executor') && !cur.some(x => ['admin', 'dispatcher', 'manager'].includes(x)) : !cur.some(x => ['executor', 'admin', 'dispatcher', 'manager'].includes(x))) ? 'checked' : ''}>${ROLES[r]}</label>`).join('')}</fieldset>`;
      const pickRoles = d => $$('[name=r]:checked', d).map(c => c.value);
      if (b.dataset.ua === 'approve') dialog({ title: 'Подтвердить аккаунт', ok: 'Подтвердить', body: roleBody(['employee']), onSubmit(d) { const r = pickRoles(d); if (!r.length) return 'Выберите роль'; return usersApi.approve(u, r[0]).then(async () => { if (r[0] !== 'employee') await usersApi.setRole(user(u.id), r[0]); rerender({ reload: true }); toast(`${u.name}: аккаунт подтверждён`); }, e => e.text); } });
      if (b.dataset.ua === 'roles') dialog({ title: 'Роль пользователя', ok: 'Сохранить', body: roleBody(u.roles), onSubmit(d) { const r = pickRoles(d); if (!r.length) return 'Выберите роль'; return usersApi.setRole(u, r[0]).then(() => { rerender({ reload: true }); toast('Роль сохранена'); }, e => e.text); } });
      if (b.dataset.ua === 'block') dialog({ title: 'Заблокировать пользователя?', ok: 'Заблокировать', danger: true, body: `<p>${esc(u.name)} не сможет войти. Разблокировать можно в админке Django — в API такого действия нет.</p>`, onSubmit() { return usersApi.block(u).then(() => { rerender({ reload: true }); toast(`${u.name} заблокирован`); }, e => e.text); } });

    }));
  } };
}
