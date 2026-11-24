import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import multer from 'multer';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const rawPort = process.env.PORT;
const LISTEN_PORT = rawPort
  ? /^\d+$/.test(String(rawPort).trim())
    ? Number(String(rawPort).trim())
    : String(rawPort).trim()
  : 3000;

function resolveWritableDataDir() {
  const preferred = path.resolve(__dirname, 'data');
  try {
    fs.mkdirSync(path.resolve(preferred, 'uploads', 'banners'), { recursive: true });
    fs.mkdirSync(path.resolve(preferred, 'uploads', 'products'), { recursive: true });
    return preferred;
  } catch {
    const fallback = path.join(os.tmpdir(), 'zunet-data');
    try {
      fs.mkdirSync(path.resolve(fallback, 'uploads', 'banners'), { recursive: true });
      fs.mkdirSync(path.resolve(fallback, 'uploads', 'products'), { recursive: true });
    } catch {
      // Ignore if tmpdir is also restricted
    }
    return fallback;
  }
}

const DATA_DIR = resolveWritableDataDir();
const UPLOADS_DIR = path.resolve(DATA_DIR, 'uploads', 'banners');
const UPLOADS_PRODUCTS_DIR = path.resolve(DATA_DIR, 'uploads', 'products');
const STORE_PATH = path.resolve(DATA_DIR, 'zunet-store.json');

const DEFAULT_MASTER_EMAILS = ['kaciomt@gmail.com', 'admin@zunet.com.br'];
const MASTER_ADMIN_EMAILS = Array.from(
  new Set([
    ...(process.env.MASTER_ADMIN_EMAILS || '')
      .split(',')
      .map((e) => e.trim().toLowerCase())
      .filter(Boolean),
    ...(process.env.MASTER_ADMIN_EMAIL
      ? [process.env.MASTER_ADMIN_EMAIL.trim().toLowerCase()]
      : []),
    ...DEFAULT_MASTER_EMAILS,
  ])
);
const PRIMARY_MASTER_ADMIN_EMAIL = MASTER_ADMIN_EMAILS[0] || 'kaciomt@gmail.com';
const isAuthorizedMasterEmail = (email) =>
  MASTER_ADMIN_EMAILS.includes(String(email || '').trim().toLowerCase());

const SESSION_COOKIE_NAME = 'zunet_master_session';
const TOKEN_TTL_MS = 1000 * 60 * 60 * 12;
const MAX_BANNERS = 3;

function createDefaultStore() {
  const now = new Date().toISOString();
  return {
    jwtSecret: crypto.randomBytes(48).toString('hex'),
    adminCredentials: {},
    banners: [],
    rotationSettings: {
      premiumEnabled: true,
      freeEnabled: true,
      intervalSeconds: 15,
      updatedAt: now,
    },
    rotationStores: [],
    storeProducts: [],
    storeProductCategories: [],
  };
}

function loadStore() {
  const defaults = createDefaultStore();
  try {
    if (fs.existsSync(STORE_PATH)) {
      const parsed = JSON.parse(fs.readFileSync(STORE_PATH, 'utf8'));
      return {
        ...defaults,
        ...parsed,
        adminCredentials: parsed.adminCredentials || {},
        banners: Array.isArray(parsed.banners) ? parsed.banners : defaults.banners,
        rotationSettings: {
          ...defaults.rotationSettings,
          ...(parsed.rotationSettings || {}),
        },
        rotationStores: Array.isArray(parsed.rotationStores)
          ? parsed.rotationStores
          : defaults.rotationStores,
        storeProducts: Array.isArray(parsed.storeProducts)
          ? parsed.storeProducts
          : defaults.storeProducts,
        storeProductCategories: Array.isArray(parsed.storeProductCategories)
          ? parsed.storeProductCategories
          : [],
      };
    }
  } catch {
    // Ignore corrupt file and fall back to defaults
  }

  try {
    fs.writeFileSync(STORE_PATH, JSON.stringify(defaults, null, 2), 'utf8');
  } catch {
    // Ignore write failure on read-only filesystems
  }
  return defaults;
}

const store = loadStore();

function saveStore() {
  try {
    fs.writeFileSync(STORE_PATH, JSON.stringify(store, null, 2), 'utf8');
  } catch {
    // Ignore write failure on read-only filesystems
  }
}

const JWT_SECRET = process.env.JWT_SECRET || store.jwtSecret;

function hashPassword(password, salt) {
  return crypto.scryptSync(password, salt, 64).toString('hex');
}

function safeEqual(a, b) {
  const ba = Buffer.from(String(a), 'utf8');
  const bb = Buffer.from(String(b), 'utf8');
  if (ba.length !== bb.length) return false;
  return crypto.timingSafeEqual(ba, bb);
}

function signMasterToken(email) {
  const payload = Buffer.from(
    JSON.stringify({ sub: email, role: 'master_admin', exp: Date.now() + TOKEN_TTL_MS }),
    'utf8'
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', JWT_SECRET).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function verifyMasterToken(token) {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const expected = crypto.createHmac('sha256', JWT_SECRET).update(parts[0]).digest('base64url');
  if (!safeEqual(parts[1], expected)) return null;
  try {
    const payload = JSON.parse(Buffer.from(parts[0], 'base64url').toString('utf8'));
    if (
      (payload.role !== 'master_admin' && payload.role !== 'MASTER_ADMIN') ||
      typeof payload.sub !== 'string' ||
      typeof payload.exp !== 'number' ||
      Date.now() > payload.exp
    ) {
      return null;
    }
    return payload;
  } catch {
    return null;
  }
}

function parseCookieHeader(header) {
  const out = {};
  if (!header) return out;
  for (const pair of header.split(';')) {
    const idx = pair.indexOf('=');
    if (idx === -1) continue;
    try {
      out[pair.slice(0, idx).trim()] = decodeURIComponent(pair.slice(idx + 1).trim());
    } catch {
      out[pair.slice(0, idx).trim()] = pair.slice(idx + 1).trim();
    }
  }
  return out;
}

function isSecureRequest(req) {
  if (req.secure) return true;
  const xfProto = String(req.headers['x-forwarded-proto'] || '').toLowerCase();
  return xfProto.includes('https');
}

function setSessionCookie(req, res, token) {
  const attrs = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    `Max-Age=${Math.floor(TOKEN_TTL_MS / 1000)}`,
  ];
  if (isSecureRequest(req)) {
    attrs.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    attrs.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', attrs.join('; '));
}

function clearSessionCookie(req, res) {
  const attrs = [
    `${SESSION_COOKIE_NAME}=`,
    'Path=/',
    'HttpOnly',
    'Max-Age=0',
  ];
  if (isSecureRequest(req)) {
    attrs.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    attrs.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', attrs.join('; '));
}

function hasValidCsrfProtection(req) {
  const requestedWith = String(req.headers['x-requested-with'] || '').trim();
  if (requestedWith === 'XMLHttpRequest') return true;
  const origin = typeof req.headers.origin === 'string' ? req.headers.origin.trim() : '';
  const expectedHost = String(req.headers['x-forwarded-host'] || req.headers.host || '')
    .split(',')[0]
    .trim()
    .toLowerCase();
  if (!origin || !expectedHost) return false;
  try {
    return new URL(origin).host.toLowerCase() === expectedHost;
  } catch {
    return false;
  }
}

function extractToken(req) {
  const auth = req.headers.authorization || '';
  if (auth.startsWith('Bearer ')) return { token: auth.slice(7).trim(), source: 'bearer' };
  const cookies = parseCookieHeader(req.headers.cookie);
  return { token: cookies[SESSION_COOKIE_NAME] || null, source: 'cookie' };
}

function requireMasterAdmin(req, res, next) {
  const { token, source } = extractToken(req);
  const payload = verifyMasterToken(token);
  if (!payload) {
    res.status(source === 'bearer' && token ? 403 : 401).json({
      error: 'Autenticação MASTER ADMIN obrigatória.',
    });
    return;
  }
  if (source === 'cookie') {
    const method = req.method.toUpperCase();
    const isMutation =
      method === 'POST' || method === 'PUT' || method === 'PATCH' || method === 'DELETE';
    if (isMutation && !hasValidCsrfProtection(req)) {
      res.status(403).json({
        error: 'Origem da requisição administrativa não autorizada.',
      });
      return;
    }
  }
  req.masterAdmin = payload;
  next();
}

function detectImageExtension(buffer, mimetype) {
  if (!buffer || buffer.length < 12) return null;
  const isPng =
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a;
  if (isPng && (mimetype === 'image/png' || mimetype === 'application/octet-stream')) {
    return 'png';
  }
  const isJpeg = buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  if (
    isJpeg &&
    (mimetype === 'image/jpeg' || mimetype === 'image/jpg' || mimetype === 'application/octet-stream')
  ) {
    return 'jpg';
  }
  const isWebp =
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP';
  if (isWebp && (mimetype === 'image/webp' || mimetype === 'application/octet-stream')) {
    return 'webp';
  }
  return null;
}

function saveUploadedBannerImage(file) {
  const ext = detectImageExtension(file.buffer, file.mimetype);
  if (!ext) {
    throw new Error('Formato de imagem inválido. Envie apenas PNG, JPG ou WebP.');
  }
  const filename = `banner-${crypto.randomUUID()}.${ext}`;
  const destination = path.resolve(UPLOADS_DIR, filename);
  if (!destination.startsWith(UPLOADS_DIR + path.sep)) {
    throw new Error('Caminho de arquivo inválido.');
  }
  fs.writeFileSync(destination, file.buffer);
  return `/uploads/banners/${filename}`;
}

function deleteLocalBannerImage(imageUrl) {
  if (!imageUrl || !imageUrl.startsWith('/uploads/banners/')) return;
  const filename = imageUrl.slice('/uploads/banners/'.length);
  if (!/^[a-zA-Z0-9._-]+$/.test(filename)) return;
  const targetPath = path.resolve(UPLOADS_DIR, filename);
  if (!targetPath.startsWith(UPLOADS_DIR + path.sep)) return;
  try {
    if (fs.existsSync(targetPath)) fs.unlinkSync(targetPath);
  } catch {
    // Ignore cleanup errors
  }
}

function saveUploadedProductImage(file) {
  const ext = detectImageExtension(file.buffer, file.mimetype);
  if (!ext) {
    throw new Error('Formato de imagem inválido. Envie apenas PNG, JPG ou WebP.');
  }
  const filename = `product-${crypto.randomUUID()}.${ext}`;
  const destination = path.resolve(UPLOADS_PRODUCTS_DIR, filename);
  if (!destination.startsWith(UPLOADS_PRODUCTS_DIR + path.sep)) {
    throw new Error('Caminho de arquivo inválido.');
  }
  fs.writeFileSync(destination, file.buffer);
  return `/uploads/products/${filename}`;
}

function deleteLocalProductImage(imageUrl) {
  if (!imageUrl || !imageUrl.startsWith('/uploads/products/')) return;
  const filename = imageUrl.slice('/uploads/products/'.length);
  if (!/^[a-zA-Z0-9._-]+$/.test(filename)) return;
  const targetPath = path.resolve(UPLOADS_PRODUCTS_DIR, filename);
  if (!targetPath.startsWith(UPLOADS_PRODUCTS_DIR + path.sep)) return;
  try {
    if (fs.existsSync(targetPath)) fs.unlinkSync(targetPath);
  } catch {
    // Ignore cleanup errors
  }
}

function sanitizeBannerLink(raw) {
  if (typeof raw !== 'string') return { ok: true, value: '' };
  const trimmed = raw.trim();
  if (!trimmed) return { ok: true, value: '' };
  if (trimmed.length > 300) {
    return { ok: false, error: 'O link de destino deve ter no máximo 300 caracteres.' };
  }
  if (/^#[a-zA-Z0-9_-]+$/.test(trimmed)) return { ok: true, value: trimmed };
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) return { ok: true, value: trimmed };
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return { ok: true, value: parsed.toString() };
    }
  } catch {
    // invalid URL
  }
  return {
    ok: false,
    error: 'Link de destino inválido. Use https://, um caminho interno (/...) ou âncora (#lojas).',
  };
}

function parseBooleanInput(raw, fallback = true) {
  if (typeof raw === 'boolean') return raw;
  if (typeof raw === 'number') return raw === 1;
  if (typeof raw === 'string') {
    const lower = raw.trim().toLowerCase();
    if (lower === 'true' || lower === '1' || lower === 'ativo') return true;
    if (lower === 'false' || lower === '0' || lower === 'inativo') return false;
  }
  return fallback;
}

function parsePositionInput(raw) {
  const num = Number(raw);
  return num === 1 || num === 2 || num === 3 ? num : null;
}

function findAvailablePosition(excludeId) {
  const used = new Set(
    store.banners.filter((b) => b.id !== excludeId).map((b) => Number(b.position))
  );
  for (const pos of [1, 2, 3]) {
    if (!used.has(pos)) return pos;
  }
  return 1;
}

function isBuiltHtml(htmlPath) {
  try {
    if (!fs.existsSync(htmlPath)) return false;
    const content = fs.readFileSync(htmlPath, 'utf8');
    return !content.includes('/src/main.tsx');
  } catch {
    return false;
  }
}

const TMP_DIST_DIR = path.join(os.tmpdir(), 'zunet-dist');

function findDistDir() {
  const candidates = [
    path.resolve(__dirname, 'dist'),
    path.resolve(process.cwd(), 'dist'),
    path.resolve(__dirname, '..', 'dist'),
    TMP_DIST_DIR,
  ];
  for (const dir of candidates) {
    if (isBuiltHtml(path.join(dir, 'index.html'))) return dir;
  }
  return null;
}

let resolvedDistDir = findDistDir();
let buildPromise = null;
let lastBuildError = null;

async function runViteBuild(rootDir, outDir, useInlineConfig) {
  const { build } = await import('vite');
  if (!useInlineConfig) {
    await build({
      root: rootDir,
      build: { outDir, emptyOutDir: true },
    });
    return;
  }
  const [{ default: react }, { default: tailwindcss }] = await Promise.all([
    import('@vitejs/plugin-react'),
    import('@tailwindcss/vite'),
  ]);
  const mapsApiKey =
    process.env.VITE_GOOGLE_MAPS_API_KEY || process.env.GOOGLE_MAPS_API_KEY || '';
  await build({
    configFile: false,
    root: rootDir,
    define: {
      'import.meta.env.VITE_GOOGLE_MAPS_API_KEY': JSON.stringify(mapsApiKey),
    },
    plugins: [react(), tailwindcss()],
    resolve: {
      alias: { '@': rootDir },
    },
    build: { outDir, emptyOutDir: true },
  });
}

async function ensureDistReady() {
  if (resolvedDistDir && isBuiltHtml(path.join(resolvedDistDir, 'index.html'))) {
    return resolvedDistDir;
  }
  resolvedDistDir = findDistDir();
  if (resolvedDistDir) return resolvedDistDir;

  if (!buildPromise) {
    buildPromise = (async () => {
      const rootDir = fs.existsSync(path.join(__dirname, 'index.html'))
        ? __dirname
        : process.cwd();
      const localOutDir = path.resolve(rootDir, 'dist');
      const attempts = [
        { outDir: localOutDir, inline: false },
        { outDir: TMP_DIST_DIR, inline: false },
        { outDir: TMP_DIST_DIR, inline: true },
      ];

      for (const attempt of attempts) {
        try {
          await runViteBuild(rootDir, attempt.outDir, attempt.inline);
          if (isBuiltHtml(path.join(attempt.outDir, 'index.html'))) {
            resolvedDistDir = attempt.outDir;
            lastBuildError = null;
            break;
          }
        } catch (err) {
          lastBuildError = err instanceof Error ? err.message : String(err);
          console.error(
            `Falha ao gerar build (${attempt.outDir}, inline=${attempt.inline}):`,
            lastBuildError
          );
        }
      }

      buildPromise = null;
      return resolvedDistDir;
    })();
  }
  return buildPromise;
}

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);
app.use(express.json({ limit: '1mb' }));

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 1 },
});

function handleMulterUpload(req, res, next) {
  upload.single('image')(req, res, (err) => {
    if (!err) {
      next();
      return;
    }
    if (err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE') {
      res.status(400).json({ error: 'A imagem deve ter no máximo 5 MB.' });
      return;
    }
    res.status(400).json({
      error: err instanceof Error ? err.message : 'Falha ao processar upload da imagem.',
    });
  });
}

app.get('/uploads/banners/:filename', (req, res) => {
  const filename = String(req.params.filename || '');
  if (!/^[a-zA-Z0-9._-]+$/.test(filename)) {
    res.status(400).json({ error: 'Nome de arquivo inválido.' });
    return;
  }
  const targetPath = path.resolve(UPLOADS_DIR, filename);
  if (!targetPath.startsWith(UPLOADS_DIR + path.sep) || !fs.existsSync(targetPath)) {
    res.status(404).json({ error: 'Imagem não encontrada.' });
    return;
  }
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'public, max-age=86400');
  res.sendFile(targetPath);
});

app.get('/uploads/products/:filename', (req, res) => {
  const filename = String(req.params.filename || '');
  if (!/^[a-zA-Z0-9._-]+$/.test(filename)) {
    res.status(400).json({ error: 'Nome de arquivo inválido.' });
    return;
  }
  const targetPath = path.resolve(UPLOADS_PRODUCTS_DIR, filename);
  if (!targetPath.startsWith(UPLOADS_PRODUCTS_DIR + path.sep) || !fs.existsSync(targetPath)) {
    res.status(404).json({ error: 'Imagem do produto não encontrada.' });
    return;
  }
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'public, max-age=86400');
  res.sendFile(targetPath);
});

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, distReady: Boolean(findDistDir()) });
});

app.get('/api/config/maps', (_req, res) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  res.json({
    apiKey: process.env.VITE_GOOGLE_MAPS_API_KEY || process.env.GOOGLE_MAPS_API_KEY || '',
  });
});

// MASTER ADMIN Auth (100% parity with server.ts)
app.get('/api/auth/master-status', (req, res) => {
  const requestedEmail = String(req.query.email || '').trim().toLowerCase();
  const targetEmail = isAuthorizedMasterEmail(requestedEmail)
    ? requestedEmail
    : PRIMARY_MASTER_ADMIN_EMAIL;
  const hasEnvPassword = Boolean((process.env.MASTER_ADMIN_PASSWORD || '').trim());
  const hasStored = Boolean(store.adminCredentials[targetEmail]);
  res.json({
    setupRequired: !hasEnvPassword && !hasStored,
    configured: hasEnvPassword || hasStored,
    email: targetEmail,
    authorizedEmails: MASTER_ADMIN_EMAILS,
    source: hasEnvPassword ? 'env' : hasStored ? 'db' : 'unconfigured',
  });
});

app.post('/api/auth/master-setup', (req, res) => {
  if ((process.env.MASTER_ADMIN_PASSWORD || '').trim()) {
    res.status(409).json({
      error: 'A senha do MASTER ADMIN já está configurada nas variáveis de ambiente.',
    });
    return;
  }
  const email = String(req.body?.email || PRIMARY_MASTER_ADMIN_EMAIL).trim().toLowerCase();
  const password = String(req.body?.password || '');
  if (!isAuthorizedMasterEmail(email)) {
    res.status(403).json({ error: 'Este e-mail não está autorizado como MASTER ADMIN.' });
    return;
  }
  if (password.length < 8 || password.length > 128) {
    res.status(400).json({ error: 'A senha do MASTER ADMIN deve ter entre 8 e 128 caracteres.' });
    return;
  }
  if (store.adminCredentials[email]) {
    res.status(409).json({ error: 'A senha deste MASTER ADMIN já foi configurada anteriormente.' });
    return;
  }
  const salt = crypto.randomBytes(16).toString('hex');
  store.adminCredentials[email] = {
    salt,
    passwordHash: hashPassword(password, salt),
    createdAt: new Date().toISOString(),
  };
  saveStore();
  const token = signMasterToken(email);
  setSessionCookie(req, res, token);
  res.status(201).json({
    ok: true,
    token,
    role: 'master_admin',
    email,
  });
});

app.post('/api/auth/master-login', (req, res) => {
  const email = String(req.body?.email || '').trim().toLowerCase();
  const password = String(req.body?.password || '');
  if (!isAuthorizedMasterEmail(email)) {
    res.status(403).json({
      error: 'Somente contas MASTER ADMIN autorizadas têm permissão para autenticar aqui.',
    });
    return;
  }
  const envPwd = (process.env.MASTER_ADMIN_PASSWORD || '').trim();
  if (envPwd) {
    if (!safeEqual(password, envPwd)) {
      res.status(401).json({ error: 'Senha incorreta.' });
      return;
    }
    const token = signMasterToken(email);
    setSessionCookie(req, res, token);
    res.json({ ok: true, token, role: 'master_admin', email });
    return;
  }
  const stored = store.adminCredentials[email];
  if (!stored) {
    res.status(412).json({
      error: 'Configure a senha deste MASTER ADMIN no primeiro acesso.',
      setupRequired: true,
    });
    return;
  }
  if (!safeEqual(hashPassword(password, stored.salt), stored.passwordHash)) {
    res.status(401).json({ error: 'Senha incorreta.' });
    return;
  }
  const token = signMasterToken(email);
  setSessionCookie(req, res, token);
  res.json({ ok: true, token, role: 'master_admin', email });
});

app.post('/api/auth/master-logout', (req, res) => {
  clearSessionCookie(req, res);
  res.json({ ok: true });
});

app.get('/api/auth/master-verify', requireMasterAdmin, (req, res) => {
  const verifiedEmail = isAuthorizedMasterEmail(req.masterAdmin?.sub)
    ? req.masterAdmin.sub
    : PRIMARY_MASTER_ADMIN_EMAIL;
  const token = signMasterToken(verifiedEmail);
  setSessionCookie(req, res, token);
  res.json({
    ok: true,
    role: 'master_admin',
    email: verifiedEmail,
    token,
  });
});

// Banners
const sseClients = new Set();
const activeBanners = () =>
  store.banners
    .filter((b) => b.active)
    .sort((a, b) => a.position - b.position)
    .slice(0, MAX_BANNERS);
const allBanners = () => [...store.banners].sort((a, b) => a.position - b.position);
const broadcastBanners = () => {
  const frame = `event: banners:updated\ndata: ${JSON.stringify({
    banners: activeBanners(),
    version: Date.now(),
  })}\n\n`;
  for (const c of sseClients) {
    try {
      c.write(frame);
    } catch {
      sseClients.delete(c);
    }
  }
};

app.get('/api/banners', (_req, res) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  res.json({ banners: activeBanners(), version: Date.now() });
});

app.get('/api/banners/stream', (req, res) => {
  if (sseClients.size >= 500) {
    res.status(503).json({ error: 'Limite de conexões em tempo real atingido.' });
    return;
  }
  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store, no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();
  res.write(
    `event: banners:init\ndata: ${JSON.stringify({
      banners: activeBanners(),
      version: Date.now(),
    })}\n\n`
  );
  sseClients.add(res);
  const hb = setInterval(() => {
    try {
      res.write(': keep-alive\n\n');
    } catch {
      clearInterval(hb);
      sseClients.delete(res);
    }
  }, 25000);
  req.on('close', () => {
    clearInterval(hb);
    sseClients.delete(res);
  });
});

app.get('/api/admin/banners', requireMasterAdmin, (_req, res) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  res.json({ banners: allBanners(), maxBanners: MAX_BANNERS });
});

app.post('/api/admin/banners', requireMasterAdmin, handleMulterUpload, (req, res) => {
  if (store.banners.length >= MAX_BANNERS) {
    res.status(400).json({
      error: 'Limite máximo de 3 banners atingido. Exclua ou edite um banner existente.',
    });
    return;
  }
  const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
  const subtitle = typeof req.body?.subtitle === 'string' ? req.body.subtitle.trim() : '';
  const ctaText = typeof req.body?.ctaText === 'string' ? req.body.ctaText.trim() : '';
  const active = parseBooleanInput(req.body?.active, true);
  const requestedPos = parsePositionInput(req.body?.position) ?? findAvailablePosition();

  if (title.length < 2 || title.length > 120) {
    res.status(400).json({ error: 'O título principal deve ter entre 2 e 120 caracteres.' });
    return;
  }
  if (subtitle.length > 240) {
    res.status(400).json({ error: 'O texto complementar deve ter no máximo 240 caracteres.' });
    return;
  }
  if (ctaText.length > 40) {
    res.status(400).json({ error: 'O texto do botão deve ter no máximo 40 caracteres.' });
    return;
  }
  const linkCheck = sanitizeBannerLink(req.body?.linkUrl);
  if (!linkCheck.ok) {
    res.status(400).json({ error: linkCheck.error });
    return;
  }

  let imageUrl = '';
  if (req.file) {
    try {
      imageUrl = saveUploadedBannerImage(req.file);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Imagem inválida.' });
      return;
    }
  }

  const now = new Date().toISOString();
  const occupant = store.banners.find((b) => Number(b.position) === requestedPos);
  if (occupant) {
    occupant.position = findAvailablePosition();
    occupant.updatedAt = now;
  }

  const banner = {
    id: `banner-${crypto.randomUUID()}`,
    title,
    subtitle,
    ctaText,
    linkUrl: linkCheck.value,
    imageUrl,
    active,
    position: requestedPos,
    createdAt: now,
    updatedAt: now,
  };
  store.banners.push(banner);
  saveStore();
  broadcastBanners();
  res.status(201).json({ banner, banners: allBanners() });
});

app.put('/api/admin/banners/:id', requireMasterAdmin, handleMulterUpload, (req, res) => {
  const idx = store.banners.findIndex((b) => b.id === req.params.id);
  if (idx === -1) {
    res.status(404).json({ error: 'Banner não encontrado.' });
    return;
  }
  const existing = store.banners[idx];
  const title = typeof req.body?.title === 'string' ? req.body.title.trim() : existing.title;
  const subtitle =
    typeof req.body?.subtitle === 'string' ? req.body.subtitle.trim() : existing.subtitle;
  const ctaText =
    typeof req.body?.ctaText === 'string' ? req.body.ctaText.trim() : existing.ctaText;
  const active =
    req.body?.active !== undefined ? parseBooleanInput(req.body.active, existing.active) : existing.active;
  const requestedPos = parsePositionInput(req.body?.position) ?? existing.position;
  const removeImage = parseBooleanInput(req.body?.removeImage, false);

  if (title.length < 2 || title.length > 120) {
    res.status(400).json({ error: 'O título principal deve ter entre 2 e 120 caracteres.' });
    return;
  }
  if (subtitle.length > 240) {
    res.status(400).json({ error: 'O texto complementar deve ter no máximo 240 caracteres.' });
    return;
  }
  if (ctaText.length > 40) {
    res.status(400).json({ error: 'O texto do botão deve ter no máximo 40 caracteres.' });
    return;
  }
  const linkCheck = sanitizeBannerLink(
    req.body?.linkUrl !== undefined ? req.body.linkUrl : existing.linkUrl
  );
  if (!linkCheck.ok) {
    res.status(400).json({ error: linkCheck.error });
    return;
  }

  let nextImageUrl = removeImage ? '' : existing.imageUrl;
  if (req.file) {
    try {
      nextImageUrl = saveUploadedBannerImage(req.file);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Imagem inválida.' });
      return;
    }
  }

  const now = new Date().toISOString();
  if (requestedPos !== existing.position) {
    const occupant = store.banners.find(
      (b) => b.id !== existing.id && Number(b.position) === requestedPos
    );
    if (occupant) {
      occupant.position = existing.position;
      occupant.updatedAt = now;
    }
  }

  if (existing.imageUrl && existing.imageUrl !== nextImageUrl) {
    deleteLocalBannerImage(existing.imageUrl);
  }

  store.banners[idx] = {
    ...existing,
    title,
    subtitle,
    ctaText,
    linkUrl: linkCheck.value,
    active,
    position: requestedPos,
    imageUrl: nextImageUrl,
    updatedAt: now,
  };
  saveStore();
  broadcastBanners();
  res.json({ banner: store.banners[idx], banners: allBanners() });
});

app.patch('/api/admin/banners/:id/status', requireMasterAdmin, (req, res) => {
  const banner = store.banners.find((b) => b.id === req.params.id);
  if (!banner) {
    res.status(404).json({ error: 'Banner não encontrado.' });
    return;
  }
  banner.active = parseBooleanInput(req.body?.active, !banner.active);
  banner.updatedAt = new Date().toISOString();
  saveStore();
  broadcastBanners();
  res.json({ banner, banners: allBanners() });
});

app.delete('/api/admin/banners/:id', requireMasterAdmin, (req, res) => {
  const existing = store.banners.find((b) => b.id === req.params.id);
  if (!existing) {
    res.status(404).json({ error: 'Banner não encontrado.' });
    return;
  }
  store.banners = store.banners.filter((b) => b.id !== req.params.id);
  if (existing.imageUrl) deleteLocalBannerImage(existing.imageUrl);
  saveStore();
  broadcastBanners();
  res.json({ ok: true, banners: allBanners() });
});

// Store Rotation (100% parity with server.ts)
const VALID_PLANS = new Set(['gratis', 'destaque', 'profissional', 'business']);
const VALID_STORE_STATUSES = new Set(['ativa', 'em_analise', 'pausada', 'recusada']);
const VALID_PLAN_STATUSES = new Set(['ativo', 'expirado', 'suspenso']);
const recentImpressionKeys = new Map();

function normalizeCityKey(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[–—-]/g, '-')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

function isPaidCommercialPlan(plan) {
  return plan === 'destaque' || plan === 'profissional' || plan === 'business';
}

function getCommercialPlanRank(plan) {
  if (plan === 'business') return 4;
  if (plan === 'profissional') return 3;
  if (plan === 'destaque') return 2;
  return 1;
}

function classifyRotationStore(row) {
  if (row.status === 'em_analise') return { category: 'ineligible', reason: 'Cadastro em análise' };
  if (row.status === 'pausada') return { category: 'ineligible', reason: 'Loja pausada' };
  if (row.status === 'recusada') return { category: 'ineligible', reason: 'Cadastro recusado' };
  if (row.rotationSuspended) return { category: 'ineligible', reason: 'Suspensa do rodízio' };
  if (isPaidCommercialPlan(row.plan)) {
    if (row.planStatus === 'expirado') return { category: 'ineligible', reason: 'Plano Premium expirado' };
    if (row.planStatus === 'suspenso') return { category: 'ineligible', reason: 'Plano Premium suspenso' };
    return { category: 'premium', reason: null };
  }
  if (row.planStatus === 'suspenso') return { category: 'ineligible', reason: 'Plano suspenso' };
  return { category: 'free', reason: null };
}

function rotateArrayBy(items, shift) {
  if (items.length <= 1) return [...items];
  const n = items.length;
  const normalized = ((shift % n) + n) % n;
  if (normalized === 0) return [...items];
  return [...items.slice(normalized), ...items.slice(0, normalized)];
}

function orderRotationPool(rows, enabled, cycleIndex, categoryOffset) {
  if (rows.length <= 1) return [...rows];
  if (!enabled) {
    return [...rows].sort((a, b) => {
      const rankDiff = getCommercialPlanRank(b.plan) - getCommercialPlanRank(a.plan);
      if (rankDiff !== 0) return rankDiff;
      const createdDiff = String(a.createdAt || '').localeCompare(String(b.createdAt || ''));
      if (createdDiff !== 0) return createdDiff;
      return a.id.localeCompare(b.id);
    });
  }
  let minImp = rows[0].impressions || 0;
  let maxImp = rows[0].impressions || 0;
  for (const r of rows) {
    const imp = r.impressions || 0;
    if (imp < minImp) minImp = imp;
    if (imp > maxImp) maxImp = imp;
  }
  const stableSorted = [...rows].sort((a, b) => a.id.localeCompare(b.id));
  if (maxImp - minImp >= 2) {
    const lagging = stableSorted
      .filter((r) => (r.impressions || 0) <= minImp)
      .sort((a, b) => {
        if ((a.impressions || 0) !== (b.impressions || 0)) return (a.impressions || 0) - (b.impressions || 0);
        if ((a.leadImpressions || 0) !== (b.leadImpressions || 0)) {
          return (a.leadImpressions || 0) - (b.leadImpressions || 0);
        }
        return a.id.localeCompare(b.id);
      });
    const laggingIds = new Set(lagging.map((r) => r.id));
    const others = stableSorted.filter((r) => !laggingIds.has(r.id));
    return [
      ...rotateArrayBy(lagging, cycleIndex + categoryOffset),
      ...rotateArrayBy(others, cycleIndex + categoryOffset),
    ];
  }
  return rotateArrayBy(stableSorted, cycleIndex + categoryOffset);
}

function buildRotationSnapshot(cityFilter) {
  const intervalSec = Math.min(3600, Math.max(5, Number(store.rotationSettings.intervalSeconds) || 15));
  const settings = {
    premiumEnabled: Boolean(store.rotationSettings.premiumEnabled),
    freeEnabled: Boolean(store.rotationSettings.freeEnabled),
    intervalSeconds: intervalSec,
    updatedAt: store.rotationSettings.updatedAt || new Date().toISOString(),
  };
  const nowMs = Date.now();
  const intervalMs = intervalSec * 1000;
  const cycleIndex = Math.floor(nowMs / intervalMs);
  const nextRotationAt = new Date((cycleIndex + 1) * intervalMs).toISOString();

  const normCity = cityFilter ? normalizeCityKey(cityFilter) : '';
  const scopedRows = normCity
    ? store.rotationStores.filter((r) => normalizeCityKey(r.city) === normCity)
    : store.rotationStores;

  const premiumEligible = [];
  const freeEligible = [];
  for (const row of scopedRows) {
    const cls = classifyRotationStore(row);
    if (cls.category === 'premium') premiumEligible.push(row);
    else if (cls.category === 'free') freeEligible.push(row);
  }

  const orderedPremium = orderRotationPool(premiumEligible, settings.premiumEnabled, cycleIndex, 0);
  const orderedFree = orderRotationPool(freeEligible, settings.freeEnabled, cycleIndex, 1);

  return {
    settings,
    cycleIndex,
    serverTime: new Date(nowMs).toISOString(),
    nextRotationAt,
    premiumStoreIds: orderedPremium.map((r) => r.id),
    freeStoreIds: orderedFree.map((r) => r.id),
    orderedPremium,
    orderedFree,
    allRows: store.rotationStores,
  };
}

function buildAdminRotationResponse() {
  const snapshot = buildRotationSnapshot();
  const classified = snapshot.allRows.map((row) => ({ row, cls: classifyRotationStore(row) }));
  const totalPremiumImpressions = classified
    .filter((x) => x.cls.category === 'premium')
    .reduce((acc, x) => acc + (x.row.impressions || 0), 0);
  const totalFreeImpressions = classified
    .filter((x) => x.cls.category === 'free')
    .reduce((acc, x) => acc + (x.row.impressions || 0), 0);

  const stores = classified.map(({ row, cls }) => {
    const denom =
      cls.category === 'premium'
        ? totalPremiumImpressions
        : cls.category === 'free'
        ? totalFreeImpressions
        : 0;
    const impressions = row.impressions || 0;
    const sharePercent = denom > 0 ? Number(((impressions / denom) * 100).toFixed(1)) : 0;
    return {
      id: row.id,
      name: row.name,
      city: row.city,
      neighborhood: row.neighborhood,
      plan: row.plan,
      status: row.status,
      planStatus: row.planStatus,
      rotationSuspended: Boolean(row.rotationSuspended),
      category: cls.category,
      ineligibleReason: cls.reason,
      impressions,
      leadImpressions: row.leadImpressions || 0,
      sharePercent,
      lastShownAt: row.lastShownAt || null,
      lastLeadAt: row.lastLeadAt || null,
    };
  });

  return {
    settings: snapshot.settings,
    cycleIndex: snapshot.cycleIndex,
    nextRotationAt: snapshot.nextRotationAt,
    premiumOrderIds: snapshot.premiumStoreIds,
    freeOrderIds: snapshot.freeStoreIds,
    summary: {
      premiumCount: snapshot.orderedPremium.length,
      freeCount: snapshot.orderedFree.length,
      ineligibleCount: stores.filter((s) => s.category === 'ineligible').length,
      totalPremiumImpressions,
      totalFreeImpressions,
    },
    stores,
  };
}

app.get('/api/stores/rotation', (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const cityParam = typeof req.query.city === 'string' ? req.query.city.trim().slice(0, 80) : '';
  const snapshot = buildRotationSnapshot(cityParam || undefined);
  res.json({
    settings: snapshot.settings,
    cycleIndex: snapshot.cycleIndex,
    serverTime: snapshot.serverTime,
    nextRotationAt: snapshot.nextRotationAt,
    premiumStoreIds: snapshot.premiumStoreIds,
    freeStoreIds: snapshot.freeStoreIds,
  });
});

app.post('/api/stores/rotation/impressions', (req, res) => {
  const rawSession =
    typeof req.body?.sessionKey === 'string'
      ? req.body.sessionKey.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64)
      : '';
  const sessionKey = rawSession || String(req.ip || 'anon').slice(0, 48);
  const intervalSec = Math.max(5, Number(store.rotationSettings.intervalSeconds) || 15);
  const currentCycle = Math.floor(Date.now() / (intervalSec * 1000));
  const requestedCycle =
    typeof req.body?.cycleIndex === 'number' && Number.isInteger(req.body.cycleIndex)
      ? req.body.cycleIndex
      : currentCycle;
  const safeCycle = Math.abs(requestedCycle - currentCycle) <= 1 ? requestedCycle : currentCycle;

  const premIds = Array.isArray(req.body?.premiumStoreIds)
    ? req.body.premiumStoreIds.filter((x) => typeof x === 'string').slice(0, 20)
    : [];
  const freeIds = Array.isArray(req.body?.freeStoreIds)
    ? req.body.freeStoreIds.filter((x) => typeof x === 'string').slice(0, 20)
    : [];

  if (premIds.length === 0 && freeIds.length === 0) {
    res.json({ ok: true, recorded: 0, deduplicated: false });
    return;
  }

  const nowMs = Date.now();
  const dedupKey = `${sessionKey}:${safeCycle}`;
  const exp = recentImpressionKeys.get(dedupKey);
  if (exp && exp > nowMs) {
    res.json({ ok: true, recorded: 0, deduplicated: true });
    return;
  }
  recentImpressionKeys.set(dedupKey, nowMs + Math.max(intervalSec * 1000, 5000));

  const nowIso = new Date(nowMs).toISOString();
  let recorded = 0;
  const processTier = (ids, expectedCategory) => {
    let leadRecorded = false;
    for (const id of ids) {
      const row = store.rotationStores.find((s) => s.id === id);
      if (!row || classifyRotationStore(row).category !== expectedCategory) continue;
      row.impressions = (row.impressions || 0) + 1;
      row.lastShownAt = nowIso;
      if (!leadRecorded) {
        row.leadImpressions = (row.leadImpressions || 0) + 1;
        row.lastLeadAt = nowIso;
        leadRecorded = true;
      }
      recorded += 1;
    }
  };
  processTier(premIds, 'premium');
  processTier(freeIds, 'free');
  saveStore();
  res.json({ ok: true, recorded, deduplicated: false });
});

app.get('/api/admin/rotation', requireMasterAdmin, (_req, res) => {
  res.json(buildAdminRotationResponse());
});

app.put('/api/admin/rotation/settings', requireMasterAdmin, (req, res) => {
  const rawInterval = Number(req.body?.intervalSeconds);
  if (!Number.isFinite(rawInterval) || !Number.isInteger(rawInterval) || rawInterval < 5 || rawInterval > 3600) {
    res.status(400).json({
      error: 'O intervalo de alternância deve ser um número inteiro entre 5 e 3600 segundos.',
    });
    return;
  }
  store.rotationSettings = {
    premiumEnabled: parseBooleanInput(req.body?.premiumEnabled, store.rotationSettings.premiumEnabled),
    freeEnabled: parseBooleanInput(req.body?.freeEnabled, store.rotationSettings.freeEnabled),
    intervalSeconds: rawInterval,
    updatedAt: new Date().toISOString(),
  };
  saveStore();
  res.json(buildAdminRotationResponse());
});

app.patch('/api/admin/rotation/stores/:storeId', requireMasterAdmin, (req, res) => {
  const st = store.rotationStores.find((s) => s.id === req.params.storeId);
  if (!st) {
    res.status(404).json({ error: 'Loja não encontrada no registro de rodízio.' });
    return;
  }
  if (req.body?.plan !== undefined) {
    const candidate = String(req.body.plan).trim();
    if (!VALID_PLANS.has(candidate)) {
      res.status(400).json({ error: 'Plano comercial inválido.' });
      return;
    }
    st.plan = candidate;
  }
  if (req.body?.status !== undefined) {
    const candidate = String(req.body.status).trim();
    if (!VALID_STORE_STATUSES.has(candidate)) {
      res.status(400).json({ error: 'Status cadastral inválido.' });
      return;
    }
    st.status = candidate;
  }
  if (req.body?.planStatus !== undefined) {
    const candidate = String(req.body.planStatus).trim();
    if (!VALID_PLAN_STATUSES.has(candidate)) {
      res.status(400).json({ error: 'Status do plano inválido. Use ativo, expirado ou suspenso.' });
      return;
    }
    st.planStatus = candidate;
  }
  if (req.body?.rotationSuspended !== undefined) {
    st.rotationSuspended = parseBooleanInput(req.body.rotationSuspended, st.rotationSuspended);
  }
  saveStore();
  res.json(buildAdminRotationResponse());
});

app.post('/api/admin/rotation/sync', requireMasterAdmin, (req, res) => {
  const incoming = Array.isArray(req.body?.stores) ? req.body.stores : [];
  if (incoming.length > 200) {
    res.status(400).json({ error: 'Limite máximo de 200 lojas por sincronização.' });
    return;
  }
  const now = new Date().toISOString();
  for (const item of incoming) {
    if (!item || typeof item !== 'object') continue;
    const id = typeof item.id === 'string' ? item.id.trim().slice(0, 80) : '';
    const name = typeof item.name === 'string' ? item.name.trim().slice(0, 120) : '';
    const plan = typeof item.plan === 'string' ? item.plan.trim() : 'gratis';
    const status = typeof item.status === 'string' ? item.status.trim() : 'ativa';
    if (!id || !name || !VALID_PLANS.has(plan) || !VALID_STORE_STATUSES.has(status)) continue;

    const existing = store.rotationStores.find((s) => s.id === id);
    if (existing) {
      existing.name = name;
      existing.city = typeof item.city === 'string' ? item.city.trim().slice(0, 80) : existing.city;
      existing.neighborhood =
        typeof item.neighborhood === 'string'
          ? item.neighborhood.trim().slice(0, 80)
          : existing.neighborhood;
      existing.plan = plan;
      existing.status = status;
    } else {
      store.rotationStores.push({
        id,
        name,
        city: typeof item.city === 'string' ? item.city.trim().slice(0, 80) : 'Balsas - MA',
        neighborhood:
          typeof item.neighborhood === 'string' ? item.neighborhood.trim().slice(0, 80) : 'Centro',
        plan,
        status,
        planStatus: 'ativo',
        rotationSuspended: false,
        impressions: 0,
        leadImpressions: 0,
        lastShownAt: null,
        lastLeadAt: null,
        createdAt: typeof item.createdAt === 'string' && item.createdAt.trim() ? item.createdAt.trim() : now,
      });
    }
  }
  saveStore();
  res.json(buildAdminRotationResponse());
});

app.post('/api/admin/rotation/reset-impressions', requireMasterAdmin, (_req, res) => {
  for (const s of store.rotationStores) {
    s.impressions = 0;
    s.leadImpressions = 0;
    s.lastShownAt = null;
    s.lastLeadAt = null;
  }
  recentImpressionKeys.clear();
  saveStore();
  res.json(buildAdminRotationResponse());
});

// Store Products & Categories CRUD (100% parity with server.ts)
const DEFAULT_PRODUCT_CATEGORIES = ['Celular', 'Fone', 'Carregador', 'Acessório'];
const VALID_PRODUCT_CONDITIONS = new Set(['Novo', 'Lacrado', 'Seminovo']);

function deriveShortWarranty(label) {
  const clean = String(label || '').trim();
  const daysMatch = clean.match(/(\d+)\s*dias?/i);
  if (daysMatch) return `${daysMatch[1]}d garantia`;
  const yearMatch = clean.match(/(\d+)\s*anos?/i);
  if (yearMatch) return `${yearMatch[1]} ano${yearMatch[1] === '1' ? '' : 's'} garantia`;
  return clean.slice(0, 24) || '90d garantia';
}

function normalizeProductRecord(p) {
  const stockQty = Math.max(0, Number(p.stockQuantity ?? 1) || 0);
  const out = {
    id: p.id,
    storeId: p.storeId,
    name: p.name,
    category: p.category || 'Acessório',
    specs: p.specs || p.description || '',
    description: p.description || p.specs || '',
    condition: VALID_PRODUCT_CONDITIONS.has(p.condition) ? p.condition : 'Novo',
    price: Number(p.price) || 0,
    warrantyLabel: p.warrantyLabel || '90 dias de garantia',
    shortWarranty: p.shortWarranty || deriveShortWarranty(p.warrantyLabel || '90 dias de garantia'),
    stockQuantity: stockQty,
    inStock: Boolean(p.inStock) && stockQty > 0,
    createdAt: p.createdAt || new Date().toISOString(),
    updatedAt: p.updatedAt || new Date().toISOString(),
  };
  if (p.batteryHealth !== undefined && p.batteryHealth !== null) {
    out.batteryHealth = Number(p.batteryHealth);
  }
  if (p.imageUrl) {
    out.imageUrl = p.imageUrl;
  }
  return out;
}

function listStoreProducts(storeId, includeOutOfStock = true) {
  return store.storeProducts
    .map(normalizeProductRecord)
    .filter((p) => (!storeId || p.storeId === storeId) && (includeOutOfStock || (p.inStock && p.stockQuantity > 0)))
    .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
}

function listStoreCategories(storeId) {
  return store.storeProductCategories
    .filter((c) => !storeId || c.storeId === storeId)
    .sort((a, b) => String(a.name).localeCompare(String(b.name)));
}

function ensureCustomCategoryInStore(storeId, categoryName) {
  const normalized = String(categoryName || '').trim();
  if (!normalized) return;
  if (DEFAULT_PRODUCT_CATEGORIES.some((c) => c.toLowerCase() === normalized.toLowerCase())) return;
  const exists = store.storeProductCategories.some(
    (c) => c.storeId === storeId && String(c.name).toLowerCase() === normalized.toLowerCase()
  );
  if (!exists) {
    store.storeProductCategories.push({
      id: `cat-${crypto.randomUUID()}`,
      storeId,
      name: normalized,
      createdAt: new Date().toISOString(),
    });
  }
}

app.get('/api/store-products', (req, res) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  const storeId =
    typeof req.query.storeId === 'string' && req.query.storeId.trim()
      ? req.query.storeId.trim().slice(0, 80)
      : undefined;
  const includeOutOfStock = req.query.includeOutOfStock !== '0';
  res.json({
    products: listStoreProducts(storeId, includeOutOfStock),
    categories: listStoreCategories(storeId),
  });
});

app.post('/api/store-products', handleMulterUpload, (req, res) => {
  const storeId = typeof req.body?.storeId === 'string' ? req.body.storeId.trim() : '';
  if (!storeId || storeId.length > 80 || !/^[a-zA-Z0-9_-]+$/.test(storeId)) {
    res.status(400).json({ error: 'Identificador da loja inválido.' });
    return;
  }
  const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
  if (name.length < 2 || name.length > 120) {
    res.status(400).json({ error: 'O nome do produto deve ter entre 2 e 120 caracteres.' });
    return;
  }
  const category =
    typeof req.body?.category === 'string' && req.body.category.trim()
      ? req.body.category.trim().slice(0, 40)
      : 'Acessório';
  if (category.length < 2) {
    res.status(400).json({ error: 'Informe uma categoria válida.' });
    return;
  }
  const description =
    typeof req.body?.description === 'string' ? req.body.description.trim().slice(0, 500) : '';
  const specsRaw =
    typeof req.body?.specs === 'string' ? req.body.specs.trim().slice(0, 200) : '';
  const specs = specsRaw || description.slice(0, 120);
  const rawCondition = typeof req.body?.condition === 'string' ? req.body.condition.trim() : 'Novo';
  const condition = VALID_PRODUCT_CONDITIONS.has(rawCondition) ? rawCondition : 'Novo';
  const price = Number(String(req.body?.price ?? '').replace(',', '.'));
  if (!Number.isFinite(price) || price <= 0 || price > 1000000) {
    res.status(400).json({ error: 'Informe um preço válido maior que zero.' });
    return;
  }
  const rawStock =
    req.body?.stockQuantity !== undefined && req.body?.stockQuantity !== ''
      ? Number(req.body.stockQuantity)
      : 1;
  if (!Number.isFinite(rawStock) || !Number.isInteger(rawStock) || rawStock < 0 || rawStock > 99999) {
    res.status(400).json({ error: 'Informe uma quantidade de estoque inteira entre 0 e 99.999.' });
    return;
  }
  const requestedInStock = parseBooleanInput(req.body?.inStock, rawStock > 0);
  const inStock = rawStock > 0 ? requestedInStock : false;
  const warrantyLabel =
    typeof req.body?.warrantyLabel === 'string' && req.body.warrantyLabel.trim()
      ? req.body.warrantyLabel.trim().slice(0, 80)
      : '90 dias de garantia';
  const shortWarranty = deriveShortWarranty(warrantyLabel);

  let batteryHealth = undefined;
  if (condition === 'Seminovo' && req.body?.batteryHealth !== undefined && req.body?.batteryHealth !== '') {
    const bh = Number(req.body.batteryHealth);
    if (!Number.isFinite(bh) || !Number.isInteger(bh) || bh < 50 || bh > 100) {
      res.status(400).json({ error: 'A saúde da bateria deve ser um número inteiro entre 50% e 100%.' });
      return;
    }
    batteryHealth = bh;
  }

  let imageUrl = '';
  if (req.file) {
    try {
      imageUrl = saveUploadedProductImage(req.file);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Imagem do produto inválida.' });
      return;
    }
  }

  const now = new Date().toISOString();
  const product = {
    id: `prod-${crypto.randomUUID()}`,
    storeId,
    name,
    category,
    specs,
    description: description || specs,
    condition,
    price: Number(price.toFixed(2)),
    warrantyLabel,
    shortWarranty,
    ...(batteryHealth !== undefined ? { batteryHealth } : {}),
    imageUrl,
    stockQuantity: rawStock,
    inStock,
    createdAt: now,
    updatedAt: now,
  };

  ensureCustomCategoryInStore(storeId, category);
  store.storeProducts.unshift(product);
  saveStore();
  res.status(201).json({
    product: normalizeProductRecord(product),
    products: listStoreProducts(),
    categories: listStoreCategories(),
  });
});

app.put('/api/store-products/:id', handleMulterUpload, (req, res) => {
  const idx = store.storeProducts.findIndex((p) => p.id === req.params.id);
  if (idx === -1) {
    res.status(404).json({ error: 'Produto não encontrado.' });
    return;
  }
  const existing = store.storeProducts[idx];
  const reqStoreId = typeof req.body?.storeId === 'string' ? req.body.storeId.trim() : '';
  if (reqStoreId && reqStoreId !== existing.storeId) {
    res.status(403).json({ error: 'Este produto pertence a outra loja.' });
    return;
  }

  const name = typeof req.body?.name === 'string' ? req.body.name.trim() : existing.name;
  if (name.length < 2 || name.length > 120) {
    res.status(400).json({ error: 'O nome do produto deve ter entre 2 e 120 caracteres.' });
    return;
  }
  const category =
    typeof req.body?.category === 'string' && req.body.category.trim()
      ? req.body.category.trim().slice(0, 40)
      : existing.category;
  const description =
    typeof req.body?.description === 'string'
      ? req.body.description.trim().slice(0, 500)
      : existing.description || '';
  const specs =
    typeof req.body?.specs === 'string'
      ? req.body.specs.trim().slice(0, 200) || description.slice(0, 120)
      : description.slice(0, 120) || existing.specs || '';
  const rawCondition =
    typeof req.body?.condition === 'string' ? req.body.condition.trim() : existing.condition;
  const condition = VALID_PRODUCT_CONDITIONS.has(rawCondition) ? rawCondition : existing.condition;
  const price =
    req.body?.price !== undefined && req.body?.price !== ''
      ? Number(String(req.body.price).replace(',', '.'))
      : Number(existing.price);
  if (!Number.isFinite(price) || price <= 0 || price > 1000000) {
    res.status(400).json({ error: 'Informe um preço válido maior que zero.' });
    return;
  }
  const stockQuantity =
    req.body?.stockQuantity !== undefined && req.body?.stockQuantity !== ''
      ? Number(req.body.stockQuantity)
      : Number(existing.stockQuantity ?? 1);
  if (!Number.isFinite(stockQuantity) || !Number.isInteger(stockQuantity) || stockQuantity < 0 || stockQuantity > 99999) {
    res.status(400).json({ error: 'Informe uma quantidade de estoque inteira entre 0 e 99.999.' });
    return;
  }
  const requestedInStock =
    req.body?.inStock !== undefined ? parseBooleanInput(req.body.inStock, existing.inStock) : existing.inStock;
  const inStock = stockQuantity > 0 ? requestedInStock : false;
  const warrantyLabel =
    typeof req.body?.warrantyLabel === 'string' && req.body.warrantyLabel.trim()
      ? req.body.warrantyLabel.trim().slice(0, 80)
      : existing.warrantyLabel;
  const shortWarranty = deriveShortWarranty(warrantyLabel);

  let batteryHealth = existing.batteryHealth;
  if (condition !== 'Seminovo') {
    batteryHealth = undefined;
  } else if (req.body?.batteryHealth !== undefined) {
    if (req.body.batteryHealth === '' || req.body.batteryHealth === null) {
      batteryHealth = undefined;
    } else {
      const bh = Number(req.body.batteryHealth);
      if (!Number.isFinite(bh) || !Number.isInteger(bh) || bh < 50 || bh > 100) {
        res.status(400).json({ error: 'A saúde da bateria deve ser um número inteiro entre 50% e 100%.' });
        return;
      }
      batteryHealth = bh;
    }
  }

  const removeImage = parseBooleanInput(req.body?.removeImage, false);
  let nextImageUrl = removeImage ? '' : existing.imageUrl || '';
  if (req.file) {
    try {
      nextImageUrl = saveUploadedProductImage(req.file);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Imagem do produto inválida.' });
      return;
    }
  }
  if (existing.imageUrl && existing.imageUrl !== nextImageUrl) {
    deleteLocalProductImage(existing.imageUrl);
  }

  const updated = {
    ...existing,
    name,
    category,
    specs,
    description: description || specs,
    condition,
    price: Number(price.toFixed(2)),
    warrantyLabel,
    shortWarranty,
    imageUrl: nextImageUrl,
    stockQuantity,
    inStock,
    updatedAt: new Date().toISOString(),
  };
  if (batteryHealth !== undefined) updated.batteryHealth = batteryHealth;
  else delete updated.batteryHealth;

  ensureCustomCategoryInStore(existing.storeId, category);
  store.storeProducts[idx] = updated;
  saveStore();
  res.json({
    product: normalizeProductRecord(updated),
    products: listStoreProducts(),
    categories: listStoreCategories(),
  });
});

app.patch('/api/store-products/:id', (req, res) => {
  const existing = store.storeProducts.find((p) => p.id === req.params.id);
  if (!existing) {
    res.status(404).json({ error: 'Produto não encontrado.' });
    return;
  }
  const reqStoreId = typeof req.body?.storeId === 'string' ? req.body.storeId.trim() : '';
  if (reqStoreId && reqStoreId !== existing.storeId) {
    res.status(403).json({ error: 'Este produto pertence a outra loja.' });
    return;
  }
  if (req.body?.price !== undefined) {
    const candidate = Number(String(req.body.price).replace(',', '.'));
    if (!Number.isFinite(candidate) || candidate <= 0 || candidate > 1000000) {
      res.status(400).json({ error: 'Informe um preço válido maior que zero.' });
      return;
    }
    existing.price = Number(candidate.toFixed(2));
  }
  if (req.body?.stockQuantity !== undefined) {
    const candidate = Number(req.body.stockQuantity);
    if (!Number.isFinite(candidate) || !Number.isInteger(candidate) || candidate < 0 || candidate > 99999) {
      res.status(400).json({ error: 'Quantidade de estoque inválida.' });
      return;
    }
    existing.stockQuantity = candidate;
  }
  if (req.body?.inStock !== undefined) {
    existing.inStock = parseBooleanInput(req.body.inStock, existing.inStock);
    if (existing.inStock && (existing.stockQuantity || 0) === 0 && req.body?.stockQuantity === undefined) {
      existing.stockQuantity = 1;
    }
  } else if (req.body?.stockQuantity !== undefined) {
    existing.inStock = existing.stockQuantity > 0;
  }
  if ((existing.stockQuantity || 0) === 0) {
    existing.inStock = false;
  }
  if (typeof req.body?.category === 'string' && req.body.category.trim().length >= 2) {
    existing.category = req.body.category.trim().slice(0, 40);
    ensureCustomCategoryInStore(existing.storeId, existing.category);
  }
  existing.updatedAt = new Date().toISOString();
  saveStore();
  res.json({
    product: normalizeProductRecord(existing),
    products: listStoreProducts(),
    categories: listStoreCategories(),
  });
});

app.delete('/api/store-products/:id', (req, res) => {
  const existing = store.storeProducts.find((p) => p.id === req.params.id);
  if (!existing) {
    res.status(404).json({ error: 'Produto não encontrado.' });
    return;
  }
  const reqStoreId =
    typeof req.query.storeId === 'string'
      ? req.query.storeId.trim()
      : typeof req.body?.storeId === 'string'
      ? req.body.storeId.trim()
      : '';
  if (reqStoreId && reqStoreId !== existing.storeId) {
    res.status(403).json({ error: 'Este produto pertence a outra loja.' });
    return;
  }
  store.storeProducts = store.storeProducts.filter((p) => p.id !== req.params.id);
  if (existing.imageUrl) deleteLocalProductImage(existing.imageUrl);
  saveStore();
  res.json({
    ok: true,
    products: listStoreProducts(),
    categories: listStoreCategories(),
  });
});

app.post('/api/store-products/categories', (req, res) => {
  const storeId = typeof req.body?.storeId === 'string' ? req.body.storeId.trim() : '';
  const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
  if (!storeId || storeId.length > 80 || !/^[a-zA-Z0-9_-]+$/.test(storeId)) {
    res.status(400).json({ error: 'Identificador da loja inválido.' });
    return;
  }
  if (name.length < 2 || name.length > 40) {
    res.status(400).json({ error: 'O nome da categoria deve ter entre 2 e 40 caracteres.' });
    return;
  }
  if (DEFAULT_PRODUCT_CATEGORIES.some((c) => c.toLowerCase() === name.toLowerCase())) {
    res.status(409).json({ error: 'Esta categoria padrão já existe na loja.' });
    return;
  }
  const dup = store.storeProductCategories.some(
    (c) => c.storeId === storeId && String(c.name).toLowerCase() === name.toLowerCase()
  );
  if (dup) {
    res.status(409).json({ error: 'Já existe uma categoria com este nome.' });
    return;
  }
  const category = {
    id: `cat-${crypto.randomUUID()}`,
    storeId,
    name,
    createdAt: new Date().toISOString(),
  };
  store.storeProductCategories.push(category);
  saveStore();
  res.status(201).json({ category, categories: listStoreCategories() });
});

app.delete('/api/store-products/categories/:id', (req, res) => {
  const existing = store.storeProductCategories.find((c) => c.id === req.params.id);
  if (!existing) {
    res.status(404).json({ error: 'Categoria não encontrada.' });
    return;
  }
  const reqStoreId =
    typeof req.query.storeId === 'string'
      ? req.query.storeId.trim()
      : typeof req.body?.storeId === 'string'
      ? req.body.storeId.trim()
      : '';
  if (reqStoreId && reqStoreId !== existing.storeId) {
    res.status(403).json({ error: 'Esta categoria pertence a outra loja.' });
    return;
  }
  const now = new Date().toISOString();
  for (const p of store.storeProducts) {
    if (p.storeId === existing.storeId && String(p.category).toLowerCase() === String(existing.name).toLowerCase()) {
      p.category = 'Acessório';
      p.updatedAt = now;
    }
  }
  store.storeProductCategories = store.storeProductCategories.filter((c) => c.id !== req.params.id);
  saveStore();
  res.json({
    ok: true,
    products: listStoreProducts(),
    categories: listStoreCategories(),
  });
});

// Static dist/ + SPA fallback (never blocks port binding on startup)
app.use(async (req, res, next) => {
  if (req.path.startsWith('/api/') || req.path.startsWith('/uploads/')) return next();
  const distDir = await ensureDistReady();
  if (!distDir) return next();
  express.static(distDir, { index: 'index.html' })(req, res, next);
});

const publicDir = path.resolve(__dirname, 'public');
if (fs.existsSync(publicDir)) {
  app.use(express.static(publicDir));
}

app.use(async (req, res, next) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') return next();
  if (req.path.startsWith('/api/') || req.path.startsWith('/uploads/')) return next();
  const distDir = await ensureDistReady();
  if (!distDir) {
    res
      .status(503)
      .type('text/plain')
      .send('Build do aplicativo indisponivel. Execute npm run build.');
    return;
  }
  const indexPath = path.join(distDir, 'index.html');
  if (!fs.existsSync(indexPath)) {
    res
      .status(503)
      .type('text/plain')
      .send('Build do aplicativo indisponivel. Execute npm run build.');
    return;
  }
  res.sendFile(indexPath);
});

process.on('uncaughtException', (err) => {
  console.error('ZUNET uncaughtException:', err);
});

process.on('unhandledRejection', (reason) => {
  console.error('ZUNET unhandledRejection:', reason);
});

if (typeof LISTEN_PORT === 'string') {
  app.listen(LISTEN_PORT, () => {
    console.log(`ZUNET server rodando em socket ${LISTEN_PORT}`);
    void ensureDistReady();
  });
} else {
  app.listen(LISTEN_PORT, '0.0.0.0', () => {
    console.log(`ZUNET server rodando em http://0.0.0.0:${LISTEN_PORT}`);
    void ensureDistReady();
  });
}
