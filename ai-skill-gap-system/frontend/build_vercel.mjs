#!/usr/bin/env node
/**
 * Reproducible Vercel Static Artifact Builder (V8-05, V8-10, V8-11, V10 P11).
 *
 * Copies ONLY allowlisted runtime files from:
 *   - frontend/admin-web-dashboard/ -> frontend/dist/
 *   - frontend/auth-web/            -> frontend/dist/auth/
 *
 * Enforces:
 *   - Explicit PUBLIC_DEPLOY_MODE (FULL_STACK or FRONTEND_ONLY — no implicit switching)
 *   - Strict URL parsing for PUBLIC_API_BASE & PUBLIC_AUTH_URL (rejects //host, userinfo, query/fragment, control chars, private IPs)
 *   - Path-scoped allowlist for .docx (documents/ only) and .json (images/.../keyframes.json only)
 *   - Zero Preview banner / zero fetch monkeypatch / zero noindex in FULL_STACK mode
 *   - Zero backup/env/sql/md/hidden files in dist/
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DASHBOARD_DIR = path.join(__dirname, 'admin-web-dashboard');
const AUTH_DIR = path.join(__dirname, 'auth-web');
const DIST_DIR = path.join(__dirname, 'dist');

const GENERAL_ALLOWED_EXTS = new Set([
  '.html', '.js', '.css', '.svg', '.png', '.jpg', '.jpeg', '.webp', '.ico',
  '.woff', '.woff2', '.ttf',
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
  const normalized = relPath.split(path.sep).join('/');
  const parts = normalized.split('/');
  if (parts.some((p) => p.startsWith('.'))) return false;
  const base = parts[parts.length - 1];
  if (FORBIDDEN_PATTERNS.some((re) => re.test(base))) return false;
  // Exclude unused React/JSX prototype directories from static runtime artifact
  if (parts.includes('components') || parts.includes('layouts') || parts.includes('pages')) {
    return false;
  }
  const ext = path.extname(base).toLowerCase();
  if (GENERAL_ALLOWED_EXTS.has(ext)) return true;
  // V8-11: Scope .docx strictly to public reports under documents/
  if (ext === '.docx') {
    return parts[0] === 'documents';
  }
  // V8-11: Scope .json strictly to auth-web animation keyframes under images/
  if (ext === '.json') {
    return parts[0] === 'images' && base === 'keyframes.json';
  }
  return false;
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

function isPrivateOrLocalHost(hostname) {
  const h = hostname.toLowerCase();
  if (h === 'localhost' || h === '127.0.0.1' || h === '::1' || h === '[::1]' || h === '0.0.0.0' || h.endsWith('.local')) {
    return true;
  }
  if (/^10\./.test(h) || /^192\.168\./.test(h) || /^172\.(1[6-9]|2\d|3[0-1])\./.test(h) || /^169\.254\./.test(h)) {
    return true;
  }
  return false;
}

function validatePublicOrigin(name, rawValue, { allowEmpty = false, allowRelative = false } = {}) {
  const value = String(rawValue ?? '');
  if (/[\x00-\x1f\x7f\\]/.test(value) || value !== value.trim() || /\s/.test(value)) {
    throw new Error(`${name} contains illegal control characters, backslashes, or whitespace.`);
  }
  if (value === '') {
    if (allowEmpty) return '';
    throw new Error(`${name} cannot be empty.`);
  }
  if (/placeholder|example\.invalid|replace_with/i.test(value)) {
    throw new Error(`${name} contains a placeholder value: ${value}`);
  }
  if (value.startsWith('/')) {
    if (!allowRelative) {
      throw new Error(`${name} does not allow relative paths: ${value}`);
    }
    if (value.startsWith('//') || value.includes('..') || value.includes('?') || value.includes('#') || value.includes('@')) {
      throw new Error(`${name} contains an unsafe relative path: ${value}`);
    }
    if (!/^\/[A-Za-z0-9/_-]*$/.test(value)) {
      throw new Error(`${name} relative path contains invalid characters: ${value}`);
    }
    return value.replace(/\/+$/, '') || '/';
  }

  let parsed;
  try {
    parsed = new URL(value);
  } catch {
    throw new Error(`${name} is not a valid URL: ${value}`);
  }
  if (parsed.protocol !== 'https:') {
    if (!(parsed.protocol === 'http:' && process.env.ALLOW_LOCALHOST_BUILD === '1')) {
      throw new Error(`${name} must use https:// in production build: ${value}`);
    }
  }
  if (parsed.username || parsed.password) {
    throw new Error(`${name} must not contain userinfo credentials.`);
  }
  if (parsed.search || parsed.hash) {
    throw new Error(`${name} must not contain query string or fragment.`);
  }
  if (isPrivateOrLocalHost(parsed.hostname) && process.env.ALLOW_LOCALHOST_BUILD !== '1') {
    throw new Error(`${name} must not point to localhost or private IP in production build: ${value}`);
  }
  if (parsed.pathname && parsed.pathname !== '/' && !allowRelative) {
    throw new Error(`${name} must be a canonical origin without unexpected path: ${value}`);
  }
  return parsed.origin + (parsed.pathname === '/' ? '' : parsed.pathname.replace(/\/+$/, ''));
}

const rawMode = (process.env.PUBLIC_DEPLOY_MODE ?? '').trim().toUpperCase();
if (!['FRONTEND_ONLY', 'FULL_STACK'].includes(rawMode)) {
  throw new Error(
    `Explicit PUBLIC_DEPLOY_MODE is required (expected FRONTEND_ONLY or FULL_STACK, got '${rawMode || '<empty>'}').`
  );
}
const deployMode = rawMode;

const apiBase = validatePublicOrigin('PUBLIC_API_BASE', (process.env.PUBLIC_API_BASE ?? '').trim(), {
  allowEmpty: true,
  allowRelative: false,
});
const authUrl = validatePublicOrigin('PUBLIC_AUTH_URL', (process.env.PUBLIC_AUTH_URL ?? '/auth').trim(), {
  allowEmpty: false,
  allowRelative: true,
});

if (deployMode === 'FULL_STACK' && !apiBase && process.env.ALLOW_SAME_ORIGIN_PROXY !== '1') {
  throw new Error('PUBLIC_DEPLOY_MODE=FULL_STACK requires PUBLIC_API_BASE (https://...) or ALLOW_SAME_ORIGIN_PROXY=1.');
}
if (deployMode === 'FRONTEND_ONLY' && apiBase) {
  throw new Error('PUBLIC_DEPLOY_MODE=FRONTEND_ONLY must not set PUBLIC_API_BASE.');
}

const releaseSha = (process.env.PUBLIC_RELEASE_SHA || process.env.VERCEL_GIT_COMMIT_SHA || 'local').trim().slice(0, 40);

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

// Inject noindex meta tag ONLY in FRONTEND_ONLY maintenance mode; never in FULL_STACK production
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

// Maintenance-only guard (only injected when explicitly building FRONTEND_ONLY; completely absent in FULL_STACK)
const frontendOnlyRuntimeGuard = deployMode === 'FRONTEND_ONLY' ? `
(function initFrontendOnlyMaintenanceGuard() {
  try {
    localStorage.removeItem('access_token');
    localStorage.removeItem('token');
    localStorage.removeItem('current_user');
  } catch (_) {}
  const MSG = 'Hệ thống đang bảo trì máy chủ dữ liệu. Các tính năng đăng nhập và dữ liệu trực tiếp tạm thời chưa khả dụng.';
  function mountBanner() {
    if (document.getElementById('frontendOnlyBanner')) return;
    const bar = document.createElement('div');
    bar.id = 'frontendOnlyBanner';
    bar.setAttribute('role', 'status');
    bar.style.cssText = 'position:sticky;top:0;z-index:99999;background:#0f172a;color:#f8fafc;font-family:system-ui,-apple-system,sans-serif;font-size:12.5px;line-height:1.4;padding:8px 14px;text-align:center;border-bottom:2px solid #0ea5e9;';
    bar.textContent = '🚧 Chế độ bảo trì giao diện — ' + MSG;
    if (document.body) document.body.prepend(bar);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mountBanner);
  else mountBanner();
})();
` : '';

const dashConfig = `window.APP_CONFIG = ${JSON.stringify({
  DEPLOY_MODE: deployMode,
  API_BASE: apiBase,
  AUTH_URL: authUrl,
  RELEASE_SHA: releaseSha,
}, null, 2)};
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
(function initAuthMaintenanceGuard() {
  const MSG = 'Hệ thống đang bảo trì máy chủ. Tính năng đăng nhập / đăng ký tạm thời chưa khả dụng.';
  function lockAuthForms() {
    document.querySelectorAll('form').forEach((f) => {
      f.addEventListener('submit', (e) => { e.preventDefault(); e.stopImmediatePropagation(); }, true);
    });
    document.querySelectorAll('button[type="submit"], input').forEach((el) => { el.disabled = true; });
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

const authConfig = `window.APP_CONFIG = ${JSON.stringify({
  DEPLOY_MODE: deployMode,
  API_BASE: apiBase,
  DASHBOARD_URL: '',
  RELEASE_SHA: releaseSha,
}, null, 2)};
window.isFrontendOnlyMode = () => window.APP_CONFIG.DEPLOY_MODE === 'FRONTEND_ONLY';
window.getTargetDashboardOrigin = () => window.location.origin;
${authOnlyGuard}
`;
fs.writeFileSync(path.join(DIST_DIR, 'auth', 'config.js'), authConfig, 'utf8');

// Write safe public release manifest (zero secrets) for live verification
const releaseManifest = {
  deploy_mode: deployMode,
  api_topology: apiBase ? 'direct_https_api' : (deployMode === 'FULL_STACK' ? 'same_origin_proxy' : 'maintenance_only'),
  release_sha: releaseSha,
  dashboard_files: dashCount,
  auth_files: authCount,
  built_at_utc: new Date().toISOString(),
};
fs.writeFileSync(path.join(DIST_DIR, 'release-manifest.json'), JSON.stringify(releaseManifest, null, 2) + '\n', 'utf8');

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

console.log(`Vercel static artifact built cleanly [${deployMode}]: ${dashCount} dashboard files + ${authCount} auth files -> ${DIST_DIR}`);
