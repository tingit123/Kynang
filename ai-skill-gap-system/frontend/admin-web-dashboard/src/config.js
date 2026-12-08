/**
 * Runtime Public Configuration for Skill Lens Lab Dashboard.
 * - Production (Vercel / HTTPS gateway): override window.APP_CONFIG at build time
 *   or leave empty for same-origin (`/api/...` and `/auth/`).
 * - Local Dev (`:8080`): automatically resolves to `http://<host>:8000` and `:8081`.
 */
(function initDashboardConfig(global) {
  const existing = global.APP_CONFIG || {};
  const host = global.location ? global.location.hostname : '';
  const port = global.location ? global.location.port : '';
  const proto = global.location ? global.location.protocol : 'http:';
  const isLocalDevPort = (host === 'localhost' || host === '127.0.0.1') && port === '8080';
  const localHost = host || 'localhost';

  const apiBase = typeof existing.API_BASE === 'string'
    ? existing.API_BASE.replace(/\/+$/, '')
    : (isLocalDevPort ? `${proto}//${localHost}:8000` : '');

  const authUrl = typeof existing.AUTH_URL === 'string' && existing.AUTH_URL.trim()
    ? existing.AUTH_URL.replace(/\/+$/, '')
    : (isLocalDevPort ? `${proto}//${localHost}:8081` : `${global.location ? global.location.origin : ''}/auth`);

  global.APP_CONFIG = {
    ...existing,
    API_BASE: apiBase,
    AUTH_URL: authUrl,
  };

  global.getApiBase = function getApiBase() {
    return global.APP_CONFIG.API_BASE;
  };

  global.getAuthUrl = function getAuthUrl() {
    return global.APP_CONFIG.AUTH_URL;
  };

  global.getAllowedAuthOrigin = function getAllowedAuthOrigin() {
    try {
      return new URL(global.getAuthUrl(), global.location.origin).origin;
    } catch (_) {
      return global.location.origin;
    }
  };
})(window);
