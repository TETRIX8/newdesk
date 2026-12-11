/* Настройки подключения к бэкенду.

   API_BASE — адрес API (префикс /api/v1).
   • Если приложение открыто с того же домена, что и бэкенд (стенд urkash), берётся тот же адрес.
   • Иначе — тестовый стенд. На стенде включён CORS для /api/, поэтому локальный запуск
     (python -m http.server) ходит туда напрямую.
   • Свой бэкенд при локальной разработке: открыть http://localhost:…/?api=http://localhost:8000/api/v1
     (адрес запомнится в браузере), сбросить — ?api=default.
   Безопасность: ?api= работает, только когда само приложение открыто с localhost и новый адрес
   тоже на localhost. На стенде параметр игнорируется, а сохранённый адрес удаляется — иначе ссылка
   вида /newdesk/?api=https://чужой-сервер увела бы туда токены, почту и пароль. При любой смене
   адреса токены входа стираются: другому серверу их не отдаём. */
const STAND = 'https://urkash.194-5-65-28.sslip.io/api/v1';
const SAME_ORIGIN_HOSTS = /(^|\.)urkash\.(194-5-65-28\.sslip\.io|tetrixuno\.ru)$/;
const LOCAL_HOST = /^(localhost|127\.0\.0\.1|\[::1\])$/;
const API_KEY = 'desk.api', AUTH_KEY = 'desk.auth'; /* AUTH_KEY — тот же ключ, что в api.js */
const isLocalUrl = s => { try { const u = new URL(s); return /^https?:$/.test(u.protocol) && LOCAL_HOST.test(u.hostname); } catch { return false; } };

function pickApi() {
  let saved = localStorage.getItem(API_KEY);
  const setSaved = v => {
    if (v === saved) return;
    if (v) localStorage.setItem(API_KEY, v); else localStorage.removeItem(API_KEY);
    localStorage.removeItem(AUTH_KEY);
    saved = v;
  };
  if (!LOCAL_HOST.test(location.hostname)) setSaved(null);
  else {
    const q = new URLSearchParams(location.search).get('api');
    if (q === 'default') setSaved(null);
    else if (q && isLocalUrl(q)) setSaved(q.replace(/\/+$/, ''));
    if (saved && !isLocalUrl(saved)) setSaved(null);
  }
  if (saved) return saved;
  if (SAME_ORIGIN_HOSTS.test(location.hostname)) return location.origin + '/api/v1';
  return STAND;
}
export const API_BASE = pickApi();

/* Тестовые учётные записи стенда (из seed_demo бэкенда) — для кнопки «Демо-вход».
   На боевом сервере этот список нужно очистить. */
export const DEMO_PASSWORD = 'Bootcamp2026!';
export const DEMO_ACCOUNTS = [
  { email: 'hadi@campus.ru', name: 'Хади Хамхоева', role: 'Заявитель' },
  { email: 'bers@campus.ru', name: 'Берс Барахоев', role: 'Исполнитель' },
  { email: 'jabrail@campus.ru', name: 'Джабраил Темурзиев', role: 'Администратор' },
];
