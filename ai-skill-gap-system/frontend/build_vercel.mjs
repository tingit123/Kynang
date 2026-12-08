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

fs.rmSync(DIST_DIR, { recursive: true, force: true });
fs.mkdirSync(DIST_DIR, { recursive: true });

const dashCount = copyAllowlisted(DASHBOARD_DIR, DIST_DIR);
const authCount = copyAllowlisted(AUTH_DIR, path.join(DIST_DIR, 'auth'));

// Write production runtime config files (public URLs only, zero secrets)
const dashConfig = `window.APP_CONFIG = ${JSON.stringify({ API_BASE: apiBase, AUTH_URL: authUrl }, null, 2)};
window.getApiBase = () => window.APP_CONFIG.API_BASE;
window.getAuthUrl = () => window.APP_CONFIG.AUTH_URL;
window.getAllowedAuthOrigin = () => {
  try { return new URL(window.getAuthUrl(), window.location.origin).origin; }
  catch (_) { return window.location.origin; }
};
`;
fs.writeFileSync(path.join(DIST_DIR, 'src', 'config.js'), dashConfig, 'utf8');

const authConfig = `window.APP_CONFIG = ${JSON.stringify({ API_BASE: apiBase, DASHBOARD_URL: '' }, null, 2)};
window.getTargetDashboardOrigin = () => window.location.origin;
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
