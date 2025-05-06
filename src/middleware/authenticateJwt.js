// src/middleware/authenticateJwt.js
const jwt = require('jsonwebtoken');
const logger = require('../utils/logger'); // Предполагаем, что есть логгер
require('dotenv').config();

const JWT_SECRET = process.env.JWT_SECRET;

const authenticateJwt = (req, res, next) => {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    logger?.warn(`[Web Server JWT Auth] Отсутствует или неверный формат заголовка Authorization.`);
    return res.status(401).json({ message: 'Требуется аутентификация (токен не найден).' });
  }

  const token = authHeader.split(' ')[1];

  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    req.user = decoded; // Добавляем данные пользователя в запрос (userId, username, role)
    logger?.debug(`[Web Server JWT Auth] Пользователь ${req.user.username} аутентифицирован.`);
    next();
  } catch (error) {
    logger?.warn(`[Web Server JWT Auth] Невалидный или истекший JWT токен: ${error.message}`);
    return res.status(401).json({ message: 'Невалидный или истекший токен сессии.' });
  }
};

module.exports = authenticateJwt;