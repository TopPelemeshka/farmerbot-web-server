// src/routes/proxy.js
const express = require('express');
const axios = require('axios');
const router = express.Router();
const authenticateJwt = require('../middleware/authenticateJwt');
const https = require('https');
const logger = require('../utils/logger');
const url = require('url');
require('dotenv').config();

const FARMERBOT_API_URL = process.env.FARMERBOT_API_URL;
const API_KEYS = {
    admin: process.env.FARMERBOT_ADMIN_KEY,
    management: process.env.FARMERBOT_MANAGEMENT_KEY,
    read_only: process.env.FARMERBOT_READ_ONLY_KEY,
};

const CORS_PROXY_IMAGES_ALLOW_ORIGIN = process.env.CORS_PROXY_IMAGES_ALLOW_ORIGIN || '*'; 

let httpsAgent = undefined;
if (FARMERBOT_API_URL && FARMERBOT_API_URL.startsWith('https://')) {
    httpsAgent = new https.Agent({
        rejectUnauthorized: false 
    });
    logger?.info('[Web Server Proxy] Создан httpsAgent для игнорирования SSL в прокси-маршрутах.');
} else {
    logger?.info('[Web Server Proxy] URL API не HTTPS или не задан, httpsAgent не используется в прокси.');
}

const PROXY_CONFIG = [
    // Устройства
    { method: 'get', path: '/devices/:id/data-fields', apiKeyRole: 'read_only' },
    { method: 'get', path: '/devices', apiKeyRole: 'read_only' },
    { method: 'get', path: '/devices/:id', apiKeyRole: 'read_only' },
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
    // Расписания - УДАЛЕНЫ ИЗ ФРОНТЕНДА, НО МОГУТ ОСТАТЬСЯ В BFF ДЛЯ ОБРАТНОЙ СОВМЕСТИМОСТИ ИЛИ ДРУГИХ КЛИЕНТОВ
    // Если они больше не нужны СОВСЕМ, можно удалить и отсюда. Пока оставлю.
    { method: 'post', path: '/devices/:id/schedules', apiKeyRole: 'management' },
    { method: 'get', path: '/devices/:id/schedules', apiKeyRole: 'read_only' },
    { method: 'delete', path: '/devices/:id/schedules/:scheduleId', apiKeyRole: 'management' },
    // Фотографии
    { method: 'get', path: '/photos', apiKeyRole: 'read_only' }, 
    { method: 'get', path: '/devices/:id/photos', apiKeyRole: 'read_only' }, 
    { method: 'get', path: '/photos/:photoId', apiKeyRole: 'read_only' }, 
    { method: 'get', path: '/photos/:photoId/view', apiKeyRole: 'read_only', isFile: true, skipJwtAuth: true },
    { method: 'get', path: '/photos/:photoId/thumbnail', apiKeyRole: 'read_only', isFile: true, skipJwtAuth: true },
    { method: 'get', path: '/photos/:photoId/medium', apiKeyRole: 'read_only', isFile: true, skipJwtAuth: true },
    { method: 'patch', path: '/photos/:photoId/description', apiKeyRole: 'management' },
    { method: 'delete', path: '/photos/:photoId', apiKeyRole: 'management' },
    // Хранилище
    { method: 'get', path: '/storage', apiKeyRole: 'read_only' },
    { method: 'get', path: '/storage/check', apiKeyRole: 'read_only' },
    { method: 'post', path: '/storage/cleanup', apiKeyRole: 'management' },
    { method: 'get', path: '/storage/settings', apiKeyRole: 'management' },
    { method: 'put', path: '/storage/settings', apiKeyRole: 'admin' },
    // Статистика
    { method: 'get', path: '/statistics', apiKeyRole: 'read_only' },
    // Сценарии
    { method: 'get', path: '/scenarios', apiKeyRole: 'read_only' },
    { method: 'post', path: '/scenarios', apiKeyRole: 'management' },
    { method: 'get', path: '/scenarios/:id', apiKeyRole: 'read_only' },
    { method: 'put', path: '/scenarios/:id', apiKeyRole: 'management' },
    { method: 'patch', path: '/scenarios/:id', apiKeyRole: 'management' },
    { method: 'delete', path: '/scenarios/:id', apiKeyRole: 'management' },
    { method: 'patch', path: '/scenarios/:id/activate', apiKeyRole: 'management' },
    { method: 'patch', path: '/scenarios/:id/deactivate', apiKeyRole: 'management' },
    // Управление пользователями (Admin)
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
    // --- НОВЫЕ МАРШРУТЫ ДЛЯ НАСТРОЕК ДВИЖКА ---
    { method: 'get', path: '/settings/engine', apiKeyRole: 'admin' },
    { method: 'put', path: '/settings/engine', apiKeyRole: 'admin' },
    // --- КОНЕЦ НОВЫХ МАРШРУТОВ ---
    // Управление ключами (Admin)
    { method: 'get', path: '/keys', apiKeyRole: 'admin' },
    { method: 'post', path: '/keys', apiKeyRole: 'admin' },
    { method: 'patch', path: '/keys/:key', apiKeyRole: 'admin' },
    { method: 'delete', path: '/keys/:key', apiKeyRole: 'admin' },
    { method: 'patch', path: '/keys/:key/enable', apiKeyRole: 'admin' },
    { method: 'patch', path: '/keys/:key/disable', apiKeyRole: 'admin' },
];

const createProxyHandler = (config) => {
    return async (req, res) => {
        const userLogInfo = req.user ? `User: ${req.user.username}, Role: ${req.user.role}` : 'User: (No JWT/Skipped)';
        const apiKey = API_KEYS[config.apiKeyRole];

        if (!FARMERBOT_API_URL) {
            logger?.error(`[Web Server Proxy] ОШИБКА: FARMERBOT_API_URL не сконфигурирован!`);
            return res.status(500).json({ message: 'Ошибка конфигурации сервера: Целевой URL API не задан.' });
        }
        if (!apiKey) {
            logger?.error(`[Web Server Proxy] ОШИБКА: API-ключ для роли '${config.apiKeyRole}' не найден!`);
            return res.status(500).json({ message: 'Ошибка конфигурации сервера: API-ключ не найден.' });
        }

        const parsedOriginalUrl = url.parse(req.originalUrl);
        const pathWithoutQuery = parsedOriginalUrl.pathname.replace(/^\/proxy/, '');
        
        const farmerBotRequestUrl = `${FARMERBOT_API_URL}${pathWithoutQuery}`;

        logger?.info(`[Web Server Proxy] ${userLogInfo} -> Request: ${req.method.toUpperCase()} ${farmerBotRequestUrl} (Query: ${JSON.stringify(req.query)}) (API Key Role: ${config.apiKeyRole})`);

        const useHttps = farmerBotRequestUrl.startsWith('https://');
        const agentConfig = useHttps ? { httpsAgent } : {};

        try {
            const axiosConfig = {
                method: req.method,
                url: farmerBotRequestUrl,
                headers: {
                    'x-api-key': apiKey,
                    ...(!config.isFile && req.method.toUpperCase() !== 'GET' && {'Content-Type': req.headers['content-type'] || 'application/json'}),
                    ...(req.user && req.headers.authorization && { 'Authorization': req.headers.authorization }),
                    ...(req.headers.origin && { 'Origin': req.headers.origin }),
                },
                params: req.query,
                ...(req.method.toUpperCase() !== 'GET' && req.method.toUpperCase() !== 'DELETE' && req.body && Object.keys(req.body).length > 0 && { data: req.body }),
                ...(config.isFile && { responseType: 'arraybuffer' }), 
                ...agentConfig
            };
            
            logger?.debug(`[Web Server Proxy] Axios config for request to ${farmerBotRequestUrl}: ${JSON.stringify({
                method: axiosConfig.method,
                url: axiosConfig.url,
                headers: axiosConfig.headers,
                params: axiosConfig.params,
                data: axiosConfig.data ? '[Body Present]' : '[No Body]',
                responseType: axiosConfig.responseType,
                httpsAgent: !!axiosConfig.httpsAgent
            }, null, 2)}`);
            
            const apiResponse = await axios(axiosConfig);

            if (config.isFile) {
                logger?.debug(`[Web Server Proxy] API response for file ${farmerBotRequestUrl} - Status: ${apiResponse.status}, Headers: ${JSON.stringify(apiResponse.headers)}`);
            }
            
            if (config.isFile) {
                const requestOrigin = req.headers.origin;
                const allowedImageOrigins = CORS_PROXY_IMAGES_ALLOW_ORIGIN.split(',').map(s => s.trim());

                if (CORS_PROXY_IMAGES_ALLOW_ORIGIN === '*') {
                    res.setHeader('Access-Control-Allow-Origin', '*');
                } else if (requestOrigin && allowedImageOrigins.includes(requestOrigin)) {
                    res.setHeader('Access-Control-Allow-Origin', requestOrigin);
                    res.setHeader('Vary', 'Origin'); 
                } else if (!requestOrigin && allowedImageOrigins.length > 0 && allowedImageOrigins.includes('*')) {
                    res.setHeader('Access-Control-Allow-Origin', '*');
                }
                res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
            }

            if (config.isFile && apiResponse.status === 200) {
                if(apiResponse.headers['content-type']) res.setHeader('Content-Type', apiResponse.headers['content-type']);
                if(apiResponse.headers['content-length']) res.setHeader('Content-Length', apiResponse.headers['content-length']);
                if(apiResponse.headers['content-disposition']) res.setHeader('Content-Disposition', apiResponse.headers['content-disposition']);
                
                if (axiosConfig.responseType === 'arraybuffer') {
                     res.send(Buffer.from(apiResponse.data));
                } else {
                    logger?.warn(`[Web Server Proxy] File request for ${farmerBotRequestUrl} did not use arraybuffer, but got 200. Sending as JSON.`);
                    res.status(apiResponse.status).json(apiResponse.data);
                }

            } else {
                res.status(apiResponse.status).json(apiResponse.data);
            }

        } catch (error) {
            const status = error.response?.status || 500;
            const requestErrorDetails = error.request ? ` Ошибка запроса (Код: ${error.code})` : '';
            
            let responseDataString = 'Нет данных в ответе';
            if (error.response && error.response.data) {
                if (Buffer.isBuffer(error.response.data)) {
                    responseDataString = `[Buffer data of length ${error.response.data.length}]`;
                } else if (typeof error.response.data === 'object') {
                    try {
                        responseDataString = JSON.stringify(error.response.data);
                    } catch (e) {
                        responseDataString = '[Circular Object in error response data]';
                    }
                } else {
                    responseDataString = String(error.response.data);
                }
            }
            
            const responseErrorDetails = error.response ? ` Данные ответа: ${responseDataString}` : '';
            const sslErrorDetails = error.message && error.message.toLowerCase().includes('certificate') ? ` (${error.message})` : '';
            
            logger?.error(`[Web Server Proxy] Ошибка API: ${status} - Ошибка при обращении к API FarmerBot.${sslErrorDetails}${requestErrorDetails}${responseErrorDetails}`, error.stack);
            
            if (error.response && error.response.data && !Buffer.isBuffer(error.response.data)) {
                try {
                    if (typeof error.response.data === 'object') {
                       res.status(status).json(error.response.data);
                    } else {
                       res.status(status).send(error.response.data);
                    }
                } catch (jsonError) {
                     logger?.error(`[Web Server Proxy] Ошибка при отправке ответа клиенту (попытка JSON): ${jsonError.message}`);
                     res.status(status).send(error.response.data || 'Ошибка сервера FarmerBot API');
                }
            } else if (error.response && error.response.statusText) {
                 res.status(status).json({ message: error.response.statusText });
            }
            else {
                res.status(status).json({ message: 'Ошибка при обращении к API FarmerBot.', details: error.message });
            }
        }
    };
};

PROXY_CONFIG.forEach(config => {
    const handler = createProxyHandler(config);
    const routePath = config.path; 

    if (config.skipJwtAuth) {
        router[config.method.toLowerCase()](routePath, handler);
        logger?.debug(`[Web Server Proxy Route] Registered (No JWT): ${config.method.toUpperCase()} ${routePath}`);
    } else {
        router[config.method.toLowerCase()](routePath, authenticateJwt, handler);
    }
});

module.exports = router;