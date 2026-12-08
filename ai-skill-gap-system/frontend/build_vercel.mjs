#!/usr/bin/env node
/**
 * Reproducible Vercel Static Artifact Builder (KG-DEP-001, KG-DEP-003).
 *
 * Copies ONLY allowlisted runtime files from:
 *   - frontend/admin-web-dashboard/ -> frontend/dist/
 *   - frontend/auth-web/            -> frontend/dist/auth/
 *
 * Injects production public config (`window.APP_CONFIG`) and verifies:
 *   - Zero backup/env/sql/md/hidden files in dist/
 *   - Zero hardcoded localhost/127.0.0.1 URLs in production dist/config.js
 *
 * Usage:
 *   PUBLIC_API_BASE="" PUBLIC_AUTH_URL="/auth" node build_vercel.mjs
 *   (or PUBLIC_API_BASE="https://api.example.com" for direct API topology)
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DASHBOARD_DIR = path.join(__dirname, 'admin-web-dashboard');
const AUTH_DIR = path.join(__dirname, 'auth-web');
const DIST_DIR = path.join(__dirname, 'dist');

const ALLOWED_EXTS = new Set([
  '.html', '.js', '.css', '.svg', '.png', '.jpg', '.jpeg', '.webp', '.ico',
  '.woff', '.woff2', '.ttf', '.json', '.docx',
]);

const FORBIDDEN_PATTERNS = [
  /\.backup/i,
  /\.bak/i,
  /\.orig$/i,
  /\.env/i,
  /\.sql(\.gz)?$/i,
  /\.log$/i,
  /\.md$/i,
  /nginx\.conf$/i,
  /^App\.jsx$/i,
  /^main\.jsx$/i,
];

function isAllowedFile(relPath) {
  const parts = relPath.split(path.sep);
  if (parts.some((p) => p.startsWith('.'))) return false;
  const base = parts[parts.length - 1];
  if (FORBIDDEN_PATTERNS.some((re) => re.test(base))) return false;
  const ext = path.extname(base).toLowerCase();
  if (!ALLOWED_EXTS.has(ext)) return false;
  // Exclude unused React/JSX prototype directories from static runtime artifact
  if (parts.includes('components') || parts.includes('layouts') || parts.includes('pages')) {
    return false;
  }
  return true;
}

function copyAllowlisted(srcRoot, dstRoot) {
  let count = 0;
  function walk(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      const rel = path.relative(srcRoot, full);
      if (entry.isDirectory()) {
        if (entry.name.startsWith('.') || entry.name === 'node_modules') continue;
        walk(full);
      } else if (entry.isFile()) {
        if (!isAllowedFile(rel)) continue;
        const target = path.join(dstRoot, rel);
        fs.mkdirSync(path.dirname(target), { recursive: true });
        fs.copyFileSync(full, target);
        count += 1;
      }
    }
  }
  walk(srcRoot);
  return count;
}

function validatePublicOrigin(name, value, allowEmpty) {
  if (value === '' && allowEmpty) return '';
  if (/placeholder|example\.invalid|replace_with/i.test(value)) {
    throw new Error(`${name} contains a placeholder value: ${value}`);
  }
  if (/localhost|127\.0\.0\.1/i.test(value) && process.env.ALLOW_LOCALHOST_BUILD !== '1') {
    throw new Error(`${name} must not point to localhost/127.0.0.1 in production build: ${value}`);
  }
  if (value && !value.startsWith('/') && !value.startsWith('https://')) {
    throw new Error(`${name} must be empty (same-origin), a relative path (/...), or https:// URL: ${value}`);
  }
  return value.replace(/\/+$/, '');
}

const apiBase = validatePublicOrigin('PUBLIC_API_BASE', (process.env.PUBLIC_API_BASE ?? '').trim(), true);
const authUrl = validatePublicOrigin('PUBLIC_AUTH_URL', (process.env.PUBLIC_AUTH_URL ?? '/auth').trim(), false);
const rawMode = (process.env.PUBLIC_DEPLOY_MODE ?? '').trim().toUpperCase();
const deployMode = rawMode || (apiBase ? 'FULL_STACK' : 'FRONTEND_ONLY');
if (!['FRONTEND_ONLY', 'FULL_STACK'].includes(deployMode)) {
  throw new Error(`Invalid PUBLIC_DEPLOY_MODE: ${deployMode} (expected FRONTEND_ONLY or FULL_STACK)`);
}
if (deployMode === 'FULL_STACK' && !apiBase && process.env.ALLOW_SAME_ORIGIN_PROXY !== '1') {
  // Same-origin /api proxy is allowed only when explicitly opted in via ALLOW_SAME_ORIGIN_PROXY=1
  throw new Error('PUBLIC_DEPLOY_MODE=FULL_STACK requires PUBLIC_API_BASE (https://...) or ALLOW_SAME_ORIGIN_PROXY=1.');
}

fs.rmSync(DIST_DIR, { recursive: true, force: true });
fs.mkdirSync(DIST_DIR, { recursive: true });

const dashCount = copyAllowlisted(DASHBOARD_DIR, DIST_DIR);
const authCount = copyAllowlisted(AUTH_DIR, path.join(DIST_DIR, 'auth'));

// Ensure /auth (without trailing slash due to trailingSlash:false) resolves relative CSS/JS/images under /auth/
const authIndexHtmlPath = path.join(DIST_DIR, 'auth', 'index.html');
if (fs.existsSync(authIndexHtmlPath)) {
  const authHtml = fs.readFileSync(authIndexHtmlPath, 'utf8');
  if (!/<base\s+href=/i.test(authHtml)) {
    fs.writeFileSync(
      authIndexHtmlPath,
      authHtml.replace(/<head([^>]*)>/i, '<head$1>\n    <base href="/auth/" />'),
      'utf8'
    );
  }
}

// Inject noindex meta tag in FRONTEND_ONLY mode (V7 Section 6: default noindex until full stack live)
if (deployMode === 'FRONTEND_ONLY') {
  for (const htmlFile of [path.join(DIST_DIR, 'index.html'), path.join(DIST_DIR, 'auth', 'index.html')]) {
    if (fs.existsSync(htmlFile)) {
      const html = fs.readFileSync(htmlFile, 'utf8');
      if (!/name=["']robots["']/i.test(html)) {
        fs.writeFileSync(
          htmlFile,
          html.replace(/<head([^>]*)>/i, '<head$1>\n  <meta name="robots" content="noindex, nofollow" />'),
          'utf8'
        );
      }
    }
  }
}

const frontendOnlyRuntimeGuard = deployMode === 'FRONTEND_ONLY' ? `
(function initFrontendOnlyGuard() {
  try {
    localStorage.removeItem('access_token');
    localStorage.removeItem('token');
    localStorage.removeItem('current_user');
  } catch (_) {}

  const MSG = 'Hệ thống đang chuẩn bị máy chủ dữ liệu (VPS). Tính năng này tạm thời chưa hoạt động.';
  const origFetch = window.fetch ? window.fetch.bind(window) : null;
  if (origFetch) {
    window.fetch = function guardedFetch(input, init) {
      const url = typeof input === 'string' ? input : (input && input.url ? input.url : '');
      if (/(\\/api\\/|\\/health\\/)/i.test(url)) {
        return Promise.resolve(new Response(
          JSON.stringify({ detail: MSG, mode: 'FRONTEND_ONLY', backend_configured: false }),
          { status: 503, statusText: 'Service Unavailable', headers: { 'Content-Type': 'application/json' } }
        ));
      }
      return origFetch(input, init);
    };
  }

  function mountBanner() {
    if (document.getElementById('frontendOnlyBanner')) return;
    const bar = document.createElement('div');
    bar.id = 'frontendOnlyBanner';
    bar.setAttribute('role', 'status');
    bar.style.cssText = 'position:sticky;top:0;z-index:99999;background:#0f172a;color:#f8fafc;font-family:system-ui,-apple-system,sans-serif;font-size:12.5px;line-height:1.4;padding:8px 14px;text-align:center;border-bottom:2px solid #0ea5e9;';
    bar.textContent = '🚧 Chế độ Frontend Preview — Máy chủ dữ liệu (VPS) đang được chuẩn bị. Các tính năng đăng nhập, gửi CV và dữ liệu trực tiếp tạm thời chưa kích hoạt.';
    if (document.body) document.body.prepend(bar);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mountBanner);
  else mountBanner();
})();
` : '';

// Write production runtime config files (public URLs only, zero secrets)
const dashConfig = `window.APP_CONFIG = ${JSON.stringify({ DEPLOY_MODE: deployMode, API_BASE: apiBase, AUTH_URL: authUrl }, null, 2)};
window.isFrontendOnlyMode = () => window.APP_CONFIG.DEPLOY_MODE === 'FRONTEND_ONLY';
window.getApiBase = () => window.APP_CONFIG.API_BASE;
window.getAuthUrl = () => window.APP_CONFIG.AUTH_URL;
window.getAllowedAuthOrigin = () => {
  try { return new URL(window.getAuthUrl(), window.location.origin).origin; }
  catch (_) { return window.location.origin; }
};
${frontendOnlyRuntimeGuard}
`;
fs.writeFileSync(path.join(DIST_DIR, 'src', 'config.js'), dashConfig, 'utf8');

const authOnlyGuard = deployMode === 'FRONTEND_ONLY' ? `
(function initAuthFrontendOnlyGuard() {
  const MSG = 'Hệ thống đang chuẩn bị máy chủ. Tính năng đăng nhập / đăng ký tạm thời chưa hoạt động.';
  function lockAuthForms() {
    document.querySelectorAll('form').forEach((f) => {
      f.addEventListener('submit', (e) => { e.preventDefault(); e.stopImmediatePropagation(); }, true);
    });
    document.querySelectorAll('button[type="submit"], input').forEach((el) => {
      el.disabled = true;
    });
    const st = document.querySelector('.status') || document.getElementById('status');
    if (st) { st.textContent = MSG; st.className = 'status error'; }
    else if (document.body && !document.getElementById('authFrontendOnlyBanner')) {
      const b = document.createElement('div');
      b.id = 'authFrontendOnlyBanner';
      b.style.cssText = 'position:fixed;top:0;left:0;right:0;z-index:99999;background:#0f172a;color:#f8fafc;padding:10px 14px;text-align:center;font-size:13px;font-family:system-ui,sans-serif;border-bottom:2px solid #0ea5e9;';
      b.textContent = '🚧 ' + MSG;
      document.body.prepend(b);
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', lockAuthForms);
  else lockAuthForms();
})();
` : '';

const authConfig = `window.APP_CONFIG = ${JSON.stringify({ DEPLOY_MODE: deployMode, API_BASE: apiBase, DASHBOARD_URL: '' }, null, 2)};
window.isFrontendOnlyMode = () => window.APP_CONFIG.DEPLOY_MODE === 'FRONTEND_ONLY';
window.getTargetDashboardOrigin = () => window.location.origin;
${authOnlyGuard}
`;
fs.writeFileSync(path.join(DIST_DIR, 'auth', 'config.js'), authConfig, 'utf8');

// Post-build artifact audit: verify zero forbidden files exist in dist/
const violations = [];
function audit(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      audit(full);
    } else if (FORBIDDEN_PATTERNS.some((re) => re.test(entry.name)) || entry.name.startsWith('.')) {
      violations.push(path.relative(DIST_DIR, full));
    }
  }
}
audit(DIST_DIR);

if (violations.length > 0) {
  console.error('Forbidden files found in dist/:', violations);
  process.exit(1);
}

console.log(`Vercel static artifact built cleanly: ${dashCount} dashboard files + ${authCount} auth files -> ${DIST_DIR}`);
