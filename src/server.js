// src/server.js
const express = require('express');
const cors = require('cors');
const morgan = require('morgan');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const authRoutes = require('./routes/auth');
const proxyRoutes = require('./routes/proxy');
const logger = require('./utils/logger'); // Предполагаем, что логгер есть в utils
require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 4000;

// --- Middleware ---
app.use(helmet()); // Базовая безопасность
app.use(morgan('dev')); // Логирование запросов в консоль

// CORS - Настройка разрешенных источников для фронтенда
const corsAllowedOriginsEnv = process.env.CORS_ALLOWED_ORIGINS;
if (corsAllowedOriginsEnv) {
    const allowedOrigins = corsAllowedOriginsEnv.split(',').map(origin => origin.trim());
    app.use(cors({
        origin: allowedOrigins,
        methods: 'GET,HEAD,PUT,PATCH,POST,DELETE',
        allowedHeaders: ['Content-Type', 'Authorization'], // Разрешаем заголовок Authorization для JWT
    }));
    logger?.info(`[Web Server] CORS включен для: ${allowedOrigins.join(', ')}`);
} else {
    logger?.warn('[Web Server] CORS_ALLOWED_ORIGINS не задан, CORS отключен!');
}

app.use(express.json()); // Для парсинга JSON тел запросов

// Rate Limiter для защиты веб-сервера
const limiter = rateLimit({
	windowMs: 10 * 60 * 1000, // 10 минут
	max: 10000, // Лимит запросов с одного IP
	standardHeaders: true,
	legacyHeaders: false,
    message: 'Слишком много запросов с вашего IP, попробуйте позже.',
    handler: (req, res, next, options) => {
        logger?.warn(`[Web Server Rate Limit] Превышен лимит для IP: ${req.ip}. URL: ${req.originalUrl}`);
        res.status(options.statusCode).send(options.message);
    }
});
app.use(limiter);

// --- Маршруты ---
app.get('/', (req, res) => {
    res.send('FarmerBot Web Server BFF running!');
});

// Маршруты аутентификации (логин)
app.use('/auth', authRoutes);

// Маршруты проксирования к FarmerBot API (защищены JWT)
app.use('/proxy', proxyRoutes); // Все запросы /proxy/* будут обработаны в proxy.js

// --- Обработка 404 ---
app.use((req, res, next) => {
    res.status(404).json({ message: 'Маршрут не найден на веб-сервере.' });
});

// --- Обработка ошибок ---
app.use((err, req, res, next) => {
    logger?.error(`[Web Server Error Handler] ${err.message}`, err.stack);
    res.status(err.status || 500).json({
        message: err.message || 'Внутренняя ошибка веб-сервера.',
        // Можно добавить детали ошибки в режиме разработки
        ...(process.env.NODE_ENV === 'development' && { error: err.stack })
    });
});

// --- Запуск сервера ---
app.listen(PORT, () => {
    logger?.info(`[Web Server] Сервер запущен на порту ${PORT}`);
    console.log(`Веб-сервер запущен на http://localhost:${PORT}`);
});