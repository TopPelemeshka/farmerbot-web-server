// src/routes/auth.js
const express = require('express');
const axios = require('axios');
const router = express.Router();
const https = require('https');
require('dotenv').config();

const FARMERBOT_API_URL = process.env.FARMERBOT_API_URL;

// Создаем агент ТОЛЬКО для HTTPS
let httpsAgent = undefined; // Инициализируем undefined
if (FARMERBOT_API_URL && FARMERBOT_API_URL.startsWith('https://')) {
    httpsAgent = new https.Agent({
        rejectUnauthorized: false // Отключаем проверку
    });
    console.log('[Web Server Auth] Создан httpsAgent для игнорирования SSL.');
} else {
     console.log('[Web Server Auth] URL API не HTTPS или не задан, httpsAgent не используется.');
}

// POST /login - Проксирует запрос на FarmerBot API
router.post('/login', async (req, res) => {
    const { username, password } = req.body;
    if (!username || !password) {
        return res.status(400).json({ message: 'Имя пользователя и пароль обязательны.' });
    }

    const targetUrl = `${FARMERBOT_API_URL}/auth/login`;
    console.log(`[Web Server Login Proxy] Отправка запроса на: ${targetUrl}. Использование httpsAgent: ${!!httpsAgent}`); // Лог

    try {
        const response = await axios.post(
            targetUrl,
            { username, password },
            // Передаем объект конфигурации axios с агентом
            { httpsAgent: httpsAgent } // <-- ПРОВЕРЬТЕ ЭТОТ ФОРМАТ ПЕРЕДАЧИ
        );

        console.log(`[Web Server Login Proxy] API ответил статусом: ${response.status}`);
        res.status(response.status).json(response.data);

    } catch (error) {
        const status = error.response?.status || 500;
        // Логируем код ошибки axios, если он есть (помогает с 'socket hang up')
        const requestErrorDetails = error.request ? ` Ошибка запроса (Код: ${error.code})` : '';
        const responseErrorDetails = error.response ? ` Данные ответа: ${JSON.stringify(error.response.data)}` : '';
        console.error(`[Web Server Login Proxy] Ошибка: ${status} - ${error.message}.${requestErrorDetails}${responseErrorDetails}`, error.stack);
        const message = error.response?.data?.message || 'Ошибка при попытке входа.';
        res.status(status).json({ message });
    }
});

module.exports = router;