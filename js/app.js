/* Точка входа: маршруты, загрузка данных с сервера и запуск. */
import { S, load, route, rerender, applyBackground, can } from './core.js';
import { boot, ensureRefs, ensureUsers, loadTickets, loadTicket, loadNotifications, loadPrefs, loadReports, reportPeriod, has } from './store.js';
import { tokens } from './api.js';
import { authView, homeView, ticketsView, ticketView, createView } from './views.js';
import { mapView, notificationsView, profileView, reportsView, usersView } from './views-more.js';

/* что загрузить с сервера перед показом экрана */
const lists = () => Promise.all([ensureRefs(), ensureUsers(), loadTickets()]);
/* есть что показать сразу (свежее подтянется в фоне) */
const haveLists = () => has('refs') && has('tickets');
const haveTicket = ctx => has('refs') && !!S.db.tickets.find(t => t.id === +ctx.params.id && t.detail);

route('/login', ctx => authView(ctx, 'login'), { public: true });
route('/register', ctx => authView(ctx, 'register'), { public: true });
route('/', homeView, { load: lists, swr: haveLists });
route('/tickets', ticketsView, { load: lists, swr: haveLists });
route('/t/:id', ticketView, { nav: '/tickets', load: ctx => Promise.all([ensureRefs(), ensureUsers(), loadTicket(ctx.params.id)]), swr: haveTicket });
route('/new', createView, { roles: ['employee'], deny: ['admin', 'dispatcher', 'manager', 'executor'], load: () => ensureRefs() });
route('/map', mapView, { roles: ['admin', 'dispatcher', 'manager'], load: lists, swr: haveLists });
route('/notifications', notificationsView, { roles: ['executor', 'admin', 'dispatcher', 'manager'], load: () => loadNotifications() });
route('/profile', profileView, { load: () => (can.notifications() ? loadPrefs() : null) });
route('/reports', reportsView, { roles: ['admin', 'dispatcher', 'manager'], reloadOnQuery: true, load: async ctx => { S.reports = await loadReports(reportPeriod(ctx.query)); } });
route('/users', usersView, { roles: ['admin', 'dispatcher', 'manager'], load: () => Promise.all([ensureUsers(true), loadTickets()]) });
load();
if (S.ui.motion !== 'off') S.ui.motion = 'on'; /* прежнее «как в системе» → включено (см. reducedMotion) */
for (const [k, v] of Object.entries(S.ui.glass || {})) document.documentElement.style.setProperty('--' + k, v);
applyBackground();
window.addEventListener('hashchange', () => rerender());
matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change', () => applyBackground());

document.getElementById('app').innerHTML = '<div class="boot" role="status"><span class="logo" aria-hidden="true"><img src="assets/hd.svg?v=1" alt=""></span><p>Открываем Campus Desk…</p></div>';
/* вход и данные — параллельно: справочники и заявки не зависят от профиля */
const warm = tokens.get() ? Promise.allSettled([ensureRefs(), loadTickets()]) : null;
if (await boot()) await warm;
rerender({ initial: true });
