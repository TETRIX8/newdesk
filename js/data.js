/* Справочные константы интерфейса. Данные (заявки, пользователи, справочники) приходят с сервера — см. store.js. */

export const ROLES = { employee: 'Заявитель', executor: 'Исполнитель', dispatcher: 'Диспетчер', manager: 'Руководитель', admin: 'Администратор', guest: 'Гость' };

export const ZONES = { cluster: { l: 'Учебный кластер', i: 'monitor' }, game: { l: 'Игровая', i: 'gamepad-2' }, kitchen: { l: 'Кухня', i: 'coffee' }, meeting: { l: 'Переговорная', i: 'message-square' }, wc: { l: 'Санузел', i: 'bath' }, tech: { l: 'Техническое', i: 'wrench' } };
export const BUILDINGS = { A: 'Корпус А', B: 'Корпус Б' };

/* SLA по приоритету: [реакция, выполнение] в часах — как в бэкенде */
export const PRIORITY = {
  low: { l: 'Низкий', sla: [8, 72], lvl: 1 }, normal: { l: 'Обычный', sla: [4, 24], lvl: 2 },
  high: { l: 'Высокий', sla: [2, 8], lvl: 3 }, critical: { l: 'Критический', sla: [1, 4], lvl: 4 },
};
