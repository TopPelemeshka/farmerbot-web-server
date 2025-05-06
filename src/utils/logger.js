// src/utils/logger.js
// Простой логгер для веб-сервера
const logger = {
    info: (message) => console.log(`[INFO] ${new Date().toISOString()} - ${message}`),
    warn: (message) => console.warn(`[WARN] ${new Date().toISOString()} - ${message}`),
    error: (message, error) => console.error(`[ERROR] ${new Date().toISOString()} - ${message}`, error || ''),
    debug: (message) => console.debug(`[DEBUG] ${new Date().toISOString()} - ${message}`),
};

module.exports = logger;