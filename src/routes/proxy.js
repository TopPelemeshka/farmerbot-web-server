// src/routes/proxy.js
const express = require('express');
const axios = require('axios');
const router = express.Router();
const authenticateJwt = require('../middleware/authenticateJwt'); // Middleware для проверки JWT
require('dotenv').config();

const FARMERBOT_API_URL = process.env.FARMERBOT_API_URL;
const API_KEYS = {
    admin: process.env.FARMERBOT_ADMIN_KEY,
    management: process.env.FARMERBOT_MANAGEMENT_KEY,
    read_only: process.env.FARMERBOT_READ_ONLY_KEY,
};

// --- Конфигурация проксируемых маршрутов ---
// Определяем, какой API-ключ использовать для каждого пути/метода FarmerBot API
const PROXY_CONFIG = [
    // Устройства (Чтение - read_only, остальное - management)
    { method: 'get', path: '/devices', apiKeyRole: 'read_only' },
    { method: 'get', path: '/devices/webcams', apiKeyRole: 'read_only' },
    { method: 'get', path: '/devices/modules', apiKeyRole: 'read_only' },
    { method: 'get', path: '/devices/modules/definitions', apiKeyRole: 'read_only' },
    { method: 'get', path: '/devices/interfaces', apiKeyRole: 'read_only' },
    { method: 'get', path: '/devices/ports', apiKeyRole: 'read_only' },
    { method: 'post', path: '/devices', apiKeyRole: 'management' },
    { method: 'patch', path: '/devices/:id', apiKeyRole: 'management' },
    { method: 'delete', path: '/devices/:id', apiKeyRole: 'management' },
    { method: 'get', path: '/devices/:id/status', apiKeyRole: 'read_only' },
    { method: 'get', path: '/devices/:id/history', apiKeyRole: 'read_only' },
    { method: 'post', path: '/devices/:id/commands', apiKeyRole: 'management' },
    { method: 'get', path: '/devices/:id/available-commands', apiKeyRole: 'read_only' },
    { method: 'patch', path: '/devices/:id/activate', apiKeyRole: 'management' },
    { method: 'patch', path: '/devices/:id/deactivate', apiKeyRole: 'management' },
    // Расписания
    { method: 'post', path: '/devices/:id/schedules', apiKeyRole: 'management' },
    { method: 'get', path: '/devices/:id/schedules', apiKeyRole: 'read_only' },
    { method: 'delete', path: '/devices/:id/schedules/:scheduleId', apiKeyRole: 'management' },
    // Фотографии (Чтение - read_only, остальное - management)
    { method: 'get', path: '/photos', apiKeyRole: 'read_only' },
    { method: 'get', path: '/devices/:id/photos', apiKeyRole: 'read_only' },
    { method: 'get', path: '/photos/:photoId', apiKeyRole: 'read_only' },
    { method: 'get', path: '/photos/:photoId/view', apiKeyRole: 'read_only', isFile: true }, // Файл
    { method: 'get', path: '/photos/:photoId/thumbnail', apiKeyRole: 'read_only', isFile: true }, // Файл
    { method: 'get', path: '/photos/:photoId/medium', apiKeyRole: 'read_only', isFile: true }, // Файл
    { method: 'patch', path: '/photos/:photoId/description', apiKeyRole: 'management' },
    { method: 'delete', path: '/photos/:photoId', apiKeyRole: 'management' },
    // Хранилище (Чтение - read_only, остальное - management, кроме настроек - admin)
    { method: 'get', path: '/storage', apiKeyRole: 'read_only' },
    { method: 'get', path: '/storage/check', apiKeyRole: 'read_only' },
    { method: 'post', path: '/storage/cleanup', apiKeyRole: 'management' },
    { method: 'get', path: '/storage/settings', apiKeyRole: 'management' }, // Настройки может читать и management
    { method: 'put', path: '/storage/settings', apiKeyRole: 'admin' }, // А изменять - только admin
    // Статистика (read_only)
    { method: 'get', path: '/statistics', apiKeyRole: 'read_only' },
    // Сценарии (Чтение - read_only, остальное - management)
    { method: 'get', path: '/scenarios', apiKeyRole: 'read_only' },
    { method: 'post', path: '/scenarios', apiKeyRole: 'management' },
    { method: 'get', path: '/scenarios/:id', apiKeyRole: 'read_only' },
    { method: 'put', path: '/scenarios/:id', apiKeyRole: 'management' },
    { method: 'patch', path: '/scenarios/:id', apiKeyRole: 'management' },
    { method: 'delete', path: '/scenarios/:id', apiKeyRole: 'management' },
    { method: 'patch', path: '/scenarios/:id/activate', apiKeyRole: 'management' },
    { method: 'patch', path: '/scenarios/:id/deactivate', apiKeyRole: 'management' },
    // Управление пользователями (только admin)
    { method: 'get', path: '/admin/users', apiKeyRole: 'admin' },
    { method: 'post', path: '/admin/users', apiKeyRole: 'admin' },
    { method: 'get', path: '/admin/users/:id', apiKeyRole: 'admin' },
    { method: 'patch', path: '/admin/users/:id', apiKeyRole: 'admin' },
    { method: 'patch', path: '/admin/users/:id/password', apiKeyRole: 'admin' },
    { method: 'delete', path: '/admin/users/:id', apiKeyRole: 'admin' },
    // Логи, Уведомления, Настройки - Admin
    { method: 'get', path: '/logs', apiKeyRole: 'admin' },
    { method: 'get', path: '/notifications', apiKeyRole: 'admin' },
    { method: 'patch', path: '/notifications/:notificationId/read', apiKeyRole: 'admin' },
    { method: 'patch', path: '/notifications/read-all', apiKeyRole: 'admin' },
    { method: 'delete', path: '/notifications/read', apiKeyRole: 'admin' },
    { method: 'delete', path: '/notifications/:notificationId', apiKeyRole: 'admin' },
    { method: 'get', path: '/settings/retention', apiKeyRole: 'admin' },
    { method: 'put', path: '/settings/retention', apiKeyRole: 'admin' },
    // Управление ключами (только admin)
    { method: 'get', path: '/keys', apiKeyRole: 'admin' },
    { method: 'post', path: '/keys', apiKeyRole: 'admin' },
    { method: 'patch', path: '/keys/:key', apiKeyRole: 'admin' },
    { method: 'delete', path: '/keys/:key', apiKeyRole: 'admin' },
    { method: 'patch', path: '/keys/:key/enable', apiKeyRole: 'admin' },
    { method: 'patch', path: '/keys/:key/disable', apiKeyRole: 'admin' },

    // Добавьте сюда другие маршруты FarmerBot API по необходимости
];

// --- Функция-обработчик для проксирования ---
const createProxyHandler = (config) => {
    return async (req, res) => {
        const apiKey = API_KEYS[config.apiKeyRole];
        if (!apiKey) {
            console.error(`[Web Server Proxy] ОШИБКА: API-ключ для роли '${config.apiKeyRole}' не найден в конфигурации веб-сервера!`);
            return res.status(500).json({ message: 'Ошибка конфигурации сервера: API-ключ не найден.' });
        }

        const farmerBotRequestUrl = `${FARMERBOT_API_URL}${req.originalUrl.replace('/proxy', '')}`; // Строим URL для API
        console.log(`[Web Server Proxy] User: ${req.user?.username}, Role: ${req.user?.role} -> Request: ${req.method} ${farmerBotRequestUrl} using API Key Role: ${config.apiKeyRole}`);

        try {
            const axiosConfig = {
                method: req.method,
                url: farmerBotRequestUrl,
                headers: {
                    'x-api-key': apiKey,
                    'Content-Type': req.headers['content-type'] || 'application/json', // Прокидываем Content-Type
                    // Можно прокинуть и другие нужные заголовки
                },
                params: req.query, // Прокидываем query параметры
                // Если метод не GET, прокидываем тело запроса
                ...(req.method !== 'GET' && req.method !== 'DELETE' && { data: req.body }),
                // Если ожидаем файл, устанавливаем responseType
                ...(config.isFile && { responseType: 'stream' })
            };

            const apiResponse = await axios(axiosConfig);

            // Если проксируем файл (например, фото)
            if (config.isFile && apiResponse.status === 200) {
                // Устанавливаем заголовки ответа от API (важно для Content-Type)
                res.set(apiResponse.headers);
                // Передаем поток ответа клиенту
                apiResponse.data.pipe(res);
            } else {
                // Для обычных JSON ответов
                res.status(apiResponse.status).json(apiResponse.data);
            }

        } catch (error) {
            const status = error.response?.status || 502; // 502 Bad Gateway, если API недоступен
            const message = error.response?.data?.message || 'Ошибка при обращении к API FarmerBot.';
            const details = error.response?.data?.errors || error.response?.data; // Дополнительные детали ошибки от API
            console.error(`[Web Server Proxy] Ошибка API: ${status} - ${message}`, details || error.message);
            res.status(status).json({ message, details });
        }
    };
};

// --- Создание маршрутов ---
PROXY_CONFIG.forEach(config => {
    const handler = createProxyHandler(config);
    // Применяем middleware authenticateJwt ко всем прокси-маршрутам
    router[config.method.toLowerCase()](config.path, authenticateJwt, handler);
});

module.exports = router;