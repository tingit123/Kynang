/**
 * Runtime Public Configuration for Skill Lens Lab Auth Web.
 * - Production (served under `/auth/` on same origin or custom origin):
 *   inject `window.APP_CONFIG` during build, or rely on same-origin defaults.
 * - Local Dev (`:8081`): resolves to `http://<host>:8000` and `:8080`.
 */
(function initAuthConfig(global) {
  const existing = global.APP_CONFIG || {};
  const host = global.location ? global.location.hostname : '';
  const port = global.location ? global.location.port : '';
  const proto = global.location ? global.location.protocol : 'http:';
  const isLocalAuthPort = (host === 'localhost' || host === '127.0.0.1') && port === '8081';

  const apiBase = typeof existing.API_BASE === 'string'
    ? existing.API_BASE.replace(/\/+$/, '')
    : (isLocalAuthPort ? `${proto}//${host || 'localhost'}:8000` : '');

  const dashboardUrl = typeof existing.DASHBOARD_URL === 'string' && existing.DASHBOARD_URL.trim()
    ? existing.DASHBOARD_URL.replace(/\/+$/, '')
    : (isLocalAuthPort ? `${proto}//${host || 'localhost'}:8080` : (global.location ? global.location.origin : ''));

  global.APP_CONFIG = {
    ...existing,
    API_BASE: apiBase,
    DASHBOARD_URL: dashboardUrl,
  };

  global.getTargetDashboardOrigin = function getTargetDashboardOrigin() {
    try {
      return new URL(global.APP_CONFIG.DASHBOARD_URL || global.location.origin, global.location.origin).origin;
    } catch (_) {
      return global.location.origin;
    }
  };
})(window);
