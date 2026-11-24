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
    return preferred;
  } catch {
    const fallback = path.join(os.tmpdir(), 'zunet-data');
    try {
      fs.mkdirSync(path.resolve(fallback, 'uploads', 'banners'), { recursive: true });
    } catch {
      // Ignore if tmpdir is also restricted
    }
    return fallback;
  }
}

const DATA_DIR = resolveWritableDataDir();
const UPLOADS_DIR = path.resolve(DATA_DIR, 'uploads', 'banners');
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
    banners: [
      {
        id: 'banner-seed-1',
        title: 'Seu celular quebrou?',
        subtitle: 'Encontre assistências confiáveis em Balsas com orçamento rápido.',
        ctaText: 'Ver lojas',
        linkUrl: '#lojas',
        imageUrl: '',
        active: true,
        position: 1,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'banner-seed-2',
        title: 'Entrega grátis na sua região',
        subtitle: 'Peça conserto ou seminovo sem sair de casa com lojas parceiras.',
        ctaText: 'Entrega grátis',
        linkUrl: '#entrega-gratis',
        imageUrl: '',
        active: true,
        position: 2,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'banner-seed-3',
        title: 'Troca de tela e bateria hoje',
        subtitle: 'Compare garantia, avaliações reais e agende em poucos toques.',
        ctaText: 'Ver serviços',
        linkUrl: '#tela',
        imageUrl: '',
        active: true,
        position: 3,
        createdAt: now,
        updatedAt: now,
      },
    ],
    rotationSettings: {
      premiumEnabled: true,
      freeEnabled: true,
      intervalSeconds: 15,
      updatedAt: now,
    },
    rotationStores: [
      {
        id: 'store-zunet-centro',
        name: 'ZUNET Centro',
        city: 'Balsas - MA',
        neighborhood: 'Centro',
        plan: 'business',
        status: 'ativa',
        planStatus: 'ativo',
        rotationSuspended: false,
        impressions: 0,
        leadImpressions: 0,
        lastShownAt: null,
        lastLeadAt: null,
      },
      {
        id: 'store-balsas-tech',
        name: 'Balsas Tech',
        city: 'Balsas - MA',
        neighborhood: 'Centro',
        plan: 'profissional',
        status: 'ativa',
        planStatus: 'ativo',
        rotationSuspended: false,
        impressions: 0,
        leadImpressions: 0,
        lastShownAt: null,
        lastLeadAt: null,
      },
      {
        id: 'store-iphone-fix-ma',
        name: 'iPhone Fix MA',
        city: 'Balsas - MA',
        neighborhood: 'São Félix',
        plan: 'destaque',
        status: 'ativa',
        planStatus: 'ativo',
        rotationSuspended: false,
        impressions: 0,
        leadImpressions: 0,
        lastShownAt: null,
        lastLeadAt: null,
      },
      {
        id: 'store-celular-express',
        name: 'Celular Express Balsas',
        city: 'Balsas - MA',
        neighborhood: 'Potosi',
        plan: 'gratis',
        status: 'ativa',
        planStatus: 'ativo',
        rotationSuspended: false,
        impressions: 0,
        leadImpressions: 0,
        lastShownAt: null,
        lastLeadAt: null,
      },
      {
        id: 'store-smart-point',
        name: 'Smart Point Assistência',
        city: 'Balsas - MA',
        neighborhood: 'Fátima',
        plan: 'gratis',
        status: 'ativa',
        planStatus: 'ativo',
        rotationSuspended: false,
        impressions: 0,
        leadImpressions: 0,
        lastShownAt: null,
        lastLeadAt: null,
      },
      {
        id: 'store-maranhao-cell',
        name: 'Maranhão Cell & Acessórios',
        city: 'Balsas - MA',
        neighborhood: 'Trizidela',
        plan: 'gratis',
        status: 'ativa',
        planStatus: 'ativo',
        rotationSuspended: false,
        impressions: 0,
        leadImpressions: 0,
        lastShownAt: null,
        lastLeadAt: null,
      },
    ],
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
    JSON.stringify({ sub: email, role: 'MASTER_ADMIN', exp: Date.now() + TOKEN_TTL_MS }),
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
      payload.role !== 'MASTER_ADMIN' ||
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
    'SameSite=Lax',
    `Max-Age=${Math.floor(TOKEN_TTL_MS / 1000)}`,
  ];
  if (isSecureRequest(req)) attrs.push('Secure');
  res.setHeader('Set-Cookie', attrs.join('; '));
}

function clearSessionCookie(res) {
  res.setHeader(
    'Set-Cookie',
    `${SESSION_COOKIE_NAME}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`
  );
}

function extractToken(req) {
  const auth = req.headers.authorization || '';
  if (auth.startsWith('Bearer ')) return auth.slice(7).trim();
  const cookies = parseCookieHeader(req.headers.cookie);
  return cookies[SESSION_COOKIE_NAME] || null;
}

function requireMasterAdmin(req, res, next) {
  const token = extractToken(req);
  const payload = verifyMasterToken(token);
  if (!payload) {
    res.status(401).json({ error: 'Sessão MASTER ADMIN inválida ou expirada.' });
    return;
  }
  req.masterAdmin = payload;
  next();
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
app.set('trust proxy', 1);
app.use(express.json({ limit: '4mb' }));

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
});

app.use('/uploads/banners', express.static(UPLOADS_DIR));

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, distReady: Boolean(findDistDir()) });
});

app.get('/api/config/maps', (_req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.json({
    apiKey: process.env.VITE_GOOGLE_MAPS_API_KEY || process.env.GOOGLE_MAPS_API_KEY || '',
  });
});

// MASTER ADMIN Auth
app.get('/api/auth/master-status', (req, res) => {
  const requestedEmail = String(req.query.email || '').trim().toLowerCase();
  const targetEmail = isAuthorizedMasterEmail(requestedEmail)
    ? requestedEmail
    : PRIMARY_MASTER_ADMIN_EMAIL;
  const hasEnvPassword = Boolean((process.env.MASTER_ADMIN_PASSWORD || '').trim());
  const hasStored = Boolean(store.adminCredentials[targetEmail]);
  res.json({
    configured: hasEnvPassword || hasStored,
    requiresSetup: !hasEnvPassword && !hasStored,
    email: targetEmail,
    authorizedEmails: MASTER_ADMIN_EMAILS,
  });
});

app.post('/api/auth/master-setup', (req, res) => {
  const email = String(req.body?.email || PRIMARY_MASTER_ADMIN_EMAIL).trim().toLowerCase();
  const password = String(req.body?.password || '');
  if (!isAuthorizedMasterEmail(email)) {
    res.status(403).json({ error: 'E-mail não autorizado para acesso MASTER ADMIN.' });
    return;
  }
  if (password.length < 8) {
    res.status(400).json({ error: 'A senha deve ter pelo menos 8 caracteres.' });
    return;
  }
  if (store.adminCredentials[email] || (process.env.MASTER_ADMIN_PASSWORD || '').trim()) {
    res.status(409).json({ error: 'Senha MASTER ADMIN já configurada.' });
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
    token,
    user: { email, role: 'MASTER_ADMIN' },
    expiresInMs: TOKEN_TTL_MS,
  });
});

app.post('/api/auth/master-login', (req, res) => {
  const email = String(req.body?.email || '').trim().toLowerCase();
  const password = String(req.body?.password || '');
  if (!isAuthorizedMasterEmail(email)) {
    res.status(403).json({ error: 'Esta conta não tem permissão de Admin mestre.' });
    return;
  }
  const envPwd = (process.env.MASTER_ADMIN_PASSWORD || '').trim();
  const stored = store.adminCredentials[email];
  let ok = false;
  if (stored) {
    ok = safeEqual(hashPassword(password, stored.salt), stored.passwordHash);
  } else if (envPwd) {
    ok = safeEqual(password, envPwd);
  }
  if (!ok) {
    res.status(401).json({ error: 'Credenciais MASTER ADMIN inválidas.' });
    return;
  }
  const token = signMasterToken(email);
  setSessionCookie(req, res, token);
  res.json({
    token,
    user: { email, role: 'MASTER_ADMIN' },
    expiresInMs: TOKEN_TTL_MS,
  });
});

app.post('/api/auth/master-logout', (_req, res) => {
  clearSessionCookie(res);
  res.json({ ok: true });
});

app.get('/api/auth/master-verify', requireMasterAdmin, (req, res) => {
  const token = extractToken(req) || signMasterToken(req.masterAdmin.sub);
  res.json({
    valid: true,
    token,
    user: { email: req.masterAdmin.sub, role: 'MASTER_ADMIN' },
  });
});

// Banners
const sseClients = new Set();
const activeBanners = () =>
  store.banners.filter((b) => b.active).sort((a, b) => a.position - b.position);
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
  res.setHeader('Cache-Control', 'no-store');
  res.json({ banners: activeBanners(), version: Date.now() });
});

app.get('/api/banners/stream', (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store, no-transform');
  res.setHeader('Connection', 'keep-alive');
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
  res.json({ banners: allBanners(), maxBanners: MAX_BANNERS });
});

app.post('/api/admin/banners', requireMasterAdmin, upload.single('image'), (req, res) => {
  if (store.banners.length >= MAX_BANNERS) {
    res.status(400).json({ error: 'Limite máximo de 3 banners atingido.' });
    return;
  }
  const now = new Date().toISOString();
  let imageUrl = '';
  if (req.file) {
    const ext =
      req.file.mimetype === 'image/png'
        ? 'png'
        : req.file.mimetype === 'image/webp'
        ? 'webp'
        : 'jpg';
    const filename = `banner-${crypto.randomUUID()}.${ext}`;
    fs.writeFileSync(path.join(UPLOADS_DIR, filename), req.file.buffer);
    imageUrl = `/uploads/banners/${filename}`;
  }
  const banner = {
    id: `banner-${crypto.randomUUID()}`,
    title: String(req.body?.title || 'Novo banner').trim(),
    subtitle: String(req.body?.subtitle || '').trim(),
    ctaText: String(req.body?.ctaText || '').trim(),
    linkUrl: String(req.body?.linkUrl || '#lojas').trim(),
    imageUrl,
    active: req.body?.active !== 'false' && req.body?.active !== false,
    position: Number(req.body?.position) || store.banners.length + 1,
    createdAt: now,
    updatedAt: now,
  };
  store.banners.push(banner);
  saveStore();
  broadcastBanners();
  res.status(201).json({ banner, banners: allBanners() });
});

app.put('/api/admin/banners/:id', requireMasterAdmin, upload.single('image'), (req, res) => {
  const idx = store.banners.findIndex((b) => b.id === req.params.id);
  if (idx === -1) {
    res.status(404).json({ error: 'Banner não encontrado.' });
    return;
  }
  const existing = store.banners[idx];
  let imageUrl = existing.imageUrl;
  if (req.body?.removeImage === 'true' || req.body?.removeImage === true) {
    imageUrl = '';
  }
  if (req.file) {
    const ext =
      req.file.mimetype === 'image/png'
        ? 'png'
        : req.file.mimetype === 'image/webp'
        ? 'webp'
        : 'jpg';
    const filename = `banner-${crypto.randomUUID()}.${ext}`;
    fs.writeFileSync(path.join(UPLOADS_DIR, filename), req.file.buffer);
    imageUrl = `/uploads/banners/${filename}`;
  }
  store.banners[idx] = {
    ...existing,
    title: req.body?.title !== undefined ? String(req.body.title).trim() : existing.title,
    subtitle:
      req.body?.subtitle !== undefined ? String(req.body.subtitle).trim() : existing.subtitle,
    ctaText:
      req.body?.ctaText !== undefined ? String(req.body.ctaText).trim() : existing.ctaText,
    linkUrl:
      req.body?.linkUrl !== undefined ? String(req.body.linkUrl).trim() : existing.linkUrl,
    active:
      req.body?.active !== undefined
        ? req.body.active !== 'false' && req.body.active !== false
        : existing.active,
    position: req.body?.position ? Number(req.body.position) : existing.position,
    imageUrl,
    updatedAt: new Date().toISOString(),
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
  banner.active = Boolean(req.body?.active);
  banner.updatedAt = new Date().toISOString();
  saveStore();
  broadcastBanners();
  res.json({ banner, banners: allBanners() });
});

app.delete('/api/admin/banners/:id', requireMasterAdmin, (req, res) => {
  store.banners = store.banners.filter((b) => b.id !== req.params.id);
  saveStore();
  broadcastBanners();
  res.json({ ok: true, banners: allBanners() });
});

// Store Rotation
function rotateList(list, cycleIndex, enabled) {
  if (!enabled || list.length <= 1) return list;
  const shift = cycleIndex % list.length;
  return [...list.slice(shift), ...list.slice(0, shift)];
}

function buildRotationPayload() {
  const intervalSec = Math.max(5, Number(store.rotationSettings.intervalSeconds) || 15);
  const cycleIndex = Math.floor(Date.now() / (intervalSec * 1000));
  const eligible = store.rotationStores.filter(
    (s) => s.status === 'ativa' && s.planStatus === 'ativo' && !s.rotationSuspended
  );
  const prem = rotateList(
    eligible.filter((s) => s.plan !== 'gratis'),
    cycleIndex,
    store.rotationSettings.premiumEnabled
  );
  const free = rotateList(
    eligible.filter((s) => s.plan === 'gratis'),
    cycleIndex,
    store.rotationSettings.freeEnabled
  );
  return {
    settings: store.rotationSettings,
    cycleIndex,
    nextRotationInSeconds: intervalSec - (Math.floor(Date.now() / 1000) % intervalSec),
    premiumStoreIds: prem.map((s) => s.id),
    freeStoreIds: free.map((s) => s.id),
    stores: store.rotationStores,
  };
}

app.get('/api/stores/rotation', (_req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.json(buildRotationPayload());
});

app.post('/api/stores/rotation/impressions', (req, res) => {
  const premIds = Array.isArray(req.body?.premiumStoreIds) ? req.body.premiumStoreIds : [];
  const freeIds = Array.isArray(req.body?.freeStoreIds) ? req.body.freeStoreIds : [];
  const allIds = new Set([...premIds, ...freeIds]);
  const now = new Date().toISOString();
  for (const s of store.rotationStores) {
    if (allIds.has(s.id)) {
      s.impressions = (s.impressions || 0) + 1;
      s.lastShownAt = now;
      if (premIds[0] === s.id || freeIds[0] === s.id) {
        s.leadImpressions = (s.leadImpressions || 0) + 1;
        s.lastLeadAt = now;
      }
    }
  }
  saveStore();
  res.json({ ok: true });
});

app.get('/api/admin/rotation', requireMasterAdmin, (_req, res) => {
  res.json(buildRotationPayload());
});

app.put('/api/admin/rotation/settings', requireMasterAdmin, (req, res) => {
  store.rotationSettings = {
    premiumEnabled:
      req.body?.premiumEnabled !== undefined
        ? Boolean(req.body.premiumEnabled)
        : store.rotationSettings.premiumEnabled,
    freeEnabled:
      req.body?.freeEnabled !== undefined
        ? Boolean(req.body.freeEnabled)
        : store.rotationSettings.freeEnabled,
    intervalSeconds: Math.min(
      3600,
      Math.max(5, Number(req.body?.intervalSeconds) || store.rotationSettings.intervalSeconds)
    ),
    updatedAt: new Date().toISOString(),
  };
  saveStore();
  res.json(buildRotationPayload());
});

app.patch('/api/admin/rotation/stores/:storeId', requireMasterAdmin, (req, res) => {
  const st = store.rotationStores.find((s) => s.id === req.params.storeId);
  if (!st) {
    res.status(404).json({ error: 'Loja não encontrada no rodízio.' });
    return;
  }
  if (req.body?.plan) st.plan = req.body.plan;
  if (req.body?.status) st.status = req.body.status;
  if (req.body?.planStatus) st.planStatus = req.body.planStatus;
  if (req.body?.rotationSuspended !== undefined) {
    st.rotationSuspended = Boolean(req.body.rotationSuspended);
  }
  saveStore();
  res.json(buildRotationPayload());
});

app.post('/api/admin/rotation/sync', requireMasterAdmin, (req, res) => {
  const incoming = Array.isArray(req.body?.stores) ? req.body.stores : [];
  for (const item of incoming) {
    if (!item?.id) continue;
    const existing = store.rotationStores.find((s) => s.id === item.id);
    if (existing) {
      existing.name = item.name || existing.name;
      existing.city = item.city || existing.city;
      existing.neighborhood = item.neighborhood || existing.neighborhood;
      existing.plan = item.plan || existing.plan;
      existing.status = item.status || existing.status;
    } else {
      store.rotationStores.push({
        id: item.id,
        name: item.name || 'Loja ZUNET',
        city: item.city || 'Balsas - MA',
        neighborhood: item.neighborhood || 'Centro',
        plan: item.plan || 'gratis',
        status: item.status || 'ativa',
        planStatus: 'ativo',
        rotationSuspended: false,
        impressions: 0,
        leadImpressions: 0,
        lastShownAt: null,
        lastLeadAt: null,
      });
    }
  }
  saveStore();
  res.json(buildRotationPayload());
});

app.post('/api/admin/rotation/reset-impressions', requireMasterAdmin, (_req, res) => {
  for (const s of store.rotationStores) {
    s.impressions = 0;
    s.leadImpressions = 0;
    s.lastShownAt = null;
    s.lastLeadAt = null;
  }
  saveStore();
  res.json(buildRotationPayload());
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
