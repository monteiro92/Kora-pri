import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import multer from 'multer';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const IS_PROD = process.env.NODE_ENV === 'production';
const PORT = Number(process.env.PORT) || 3000;
const HOST = '0.0.0.0';

const DATA_DIR = path.resolve(__dirname, 'data');
const UPLOADS_DIR = path.resolve(DATA_DIR, 'uploads', 'banners');
const DB_PATH = path.resolve(DATA_DIR, 'zunet.db');

fs.mkdirSync(UPLOADS_DIR, { recursive: true });

// =====================================================================
// SQLite Database (Persistent Storage)
// =====================================================================
const db = new DatabaseSync(DB_PATH);
db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');

db.exec(`
  CREATE TABLE IF NOT EXISTS app_meta (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS admin_credentials (
    email TEXT PRIMARY KEY,
    password_hash TEXT NOT NULL,
    salt TEXT NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS banners (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    subtitle TEXT NOT NULL DEFAULT '',
    cta_text TEXT NOT NULL DEFAULT '',
    link_url TEXT NOT NULL DEFAULT '',
    image_url TEXT NOT NULL DEFAULT '',
    active INTEGER NOT NULL DEFAULT 1,
    position INTEGER NOT NULL CHECK (position IN (1, 2, 3)),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS store_rotation_settings (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    premium_enabled INTEGER NOT NULL DEFAULT 1,
    free_enabled INTEGER NOT NULL DEFAULT 1,
    interval_seconds INTEGER NOT NULL DEFAULT 15 CHECK (interval_seconds >= 5 AND interval_seconds <= 3600),
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS store_rotation_registry (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    city TEXT NOT NULL DEFAULT 'Balsas - MA',
    neighborhood TEXT NOT NULL DEFAULT 'Centro',
    plan TEXT NOT NULL DEFAULT 'gratis' CHECK (plan IN ('gratis', 'destaque', 'profissional', 'business')),
    status TEXT NOT NULL DEFAULT 'ativa' CHECK (status IN ('ativa', 'em_analise', 'pausada', 'recusada')),
    plan_status TEXT NOT NULL DEFAULT 'ativo' CHECK (plan_status IN ('ativo', 'expirado', 'suspenso')),
    rotation_suspended INTEGER NOT NULL DEFAULT 0,
    impressions INTEGER NOT NULL DEFAULT 0,
    lead_impressions INTEGER NOT NULL DEFAULT 0,
    last_shown_at TEXT,
    last_lead_at TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
`);

interface BannerRow {
  id: string;
  title: string;
  subtitle: string;
  cta_text: string;
  link_url: string;
  image_url: string;
  active: number;
  position: number;
  created_at: string;
  updated_at: string;
}

interface HomeBannerDTO {
  id: string;
  title: string;
  subtitle: string;
  ctaText: string;
  linkUrl: string;
  imageUrl: string;
  active: boolean;
  position: 1 | 2 | 3;
  createdAt: string;
  updatedAt: string;
}

function mapBannerRow(row: BannerRow): HomeBannerDTO {
  const pos = row.position === 1 || row.position === 2 || row.position === 3 ? row.position : 1;
  return {
    id: row.id,
    title: row.title,
    subtitle: row.subtitle,
    ctaText: row.cta_text,
    linkUrl: row.link_url,
    imageUrl: row.image_url,
    active: row.active === 1,
    position: pos,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function seedInitialBannersOnce() {
  const seeded = db
    .prepare('SELECT value FROM app_meta WHERE key = ?')
    .get('banners_seeded') as { value: string } | undefined;
  if (seeded) return;

  const existingCount = db
    .prepare('SELECT COUNT(*) AS cnt FROM banners')
    .get() as { cnt: number };

  if (existingCount.cnt === 0) {
    const now = new Date().toISOString();
    const insertStmt = db.prepare(`
      INSERT INTO banners (id, title, subtitle, cta_text, link_url, image_url, active, position, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    insertStmt.run(
      'banner-1',
      'Diagnóstico Grátis',
      'Orçamento rápido sem compromisso nas lojas parceiras',
      'Ver lojas',
      '#lojas',
      '',
      1,
      1,
      now,
      now
    );
    insertStmt.run(
      'banner-2',
      'Entrega Express',
      'Receba peças e acessórios em até 50 min em Balsas',
      'Ver entregas',
      '#entrega-gratis',
      '',
      1,
      2,
      now,
      now
    );
    insertStmt.run(
      'banner-3',
      'Garantia de 90 Dias',
      'Segurança total em trocas de tela e bateria',
      'Ver assistências',
      '#tela',
      '',
      1,
      3,
      now,
      now
    );
  }

  db.prepare('INSERT OR REPLACE INTO app_meta (key, value) VALUES (?, ?)').run(
    'banners_seeded',
    '1'
  );
}

seedInitialBannersOnce();

// =====================================================================
// Store Rotation Engine & SQLite Persistence
// =====================================================================
type PlanIdValue = 'gratis' | 'destaque' | 'profissional' | 'business';
type StoreStatusValue = 'ativa' | 'em_analise' | 'pausada' | 'recusada';
type StorePlanStatusValue = 'ativo' | 'expirado' | 'suspenso';

interface RotationSettingsRow {
  id: number;
  premium_enabled: number;
  free_enabled: number;
  interval_seconds: number;
  updated_at: string;
}

interface RotationStoreRow {
  id: string;
  name: string;
  city: string;
  neighborhood: string;
  plan: PlanIdValue;
  status: StoreStatusValue;
  plan_status: StorePlanStatusValue;
  rotation_suspended: number;
  impressions: number;
  lead_impressions: number;
  last_shown_at: string | null;
  last_lead_at: string | null;
  created_at: string;
  updated_at: string;
}

interface RotationSettingsDTO {
  premiumEnabled: boolean;
  freeEnabled: boolean;
  intervalSeconds: number;
  updatedAt: string;
}

interface RotationStoreDTO {
  id: string;
  name: string;
  city: string;
  neighborhood: string;
  plan: PlanIdValue;
  status: StoreStatusValue;
  planStatus: StorePlanStatusValue;
  rotationSuspended: boolean;
  category: 'premium' | 'free' | 'ineligible';
  ineligibleReason: string | null;
  impressions: number;
  leadImpressions: number;
  sharePercent: number;
  lastShownAt: string | null;
  lastLeadAt: string | null;
}

const VALID_PLANS = new Set<PlanIdValue>(['gratis', 'destaque', 'profissional', 'business']);
const VALID_STORE_STATUSES = new Set<StoreStatusValue>(['ativa', 'em_analise', 'pausada', 'recusada']);
const VALID_PLAN_STATUSES = new Set<StorePlanStatusValue>(['ativo', 'expirado', 'suspenso']);

function normalizeCityKey(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[–—-]/g, '-')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

function isPaidCommercialPlan(plan: PlanIdValue): boolean {
  return plan === 'destaque' || plan === 'profissional' || plan === 'business';
}

function getCommercialPlanRank(plan: PlanIdValue): number {
  if (plan === 'business') return 4;
  if (plan === 'profissional') return 3;
  if (plan === 'destaque') return 2;
  return 1;
}

function classifyRotationStore(row: RotationStoreRow): {
  category: 'premium' | 'free' | 'ineligible';
  reason: string | null;
} {
  if (row.status === 'em_analise') {
    return { category: 'ineligible', reason: 'Cadastro em análise' };
  }
  if (row.status === 'pausada') {
    return { category: 'ineligible', reason: 'Loja pausada' };
  }
  if (row.status === 'recusada') {
    return { category: 'ineligible', reason: 'Cadastro recusado' };
  }
  if (row.rotation_suspended === 1) {
    return { category: 'ineligible', reason: 'Suspensa do rodízio' };
  }
  if (isPaidCommercialPlan(row.plan)) {
    if (row.plan_status === 'expirado') {
      return { category: 'ineligible', reason: 'Plano Premium expirado' };
    }
    if (row.plan_status === 'suspenso') {
      return { category: 'ineligible', reason: 'Plano Premium suspenso' };
    }
    return { category: 'premium', reason: null };
  }
  if (row.plan_status === 'suspenso') {
    return { category: 'ineligible', reason: 'Plano suspenso' };
  }
  return { category: 'free', reason: null };
}

function seedInitialRotationDataOnce() {
  const now = new Date().toISOString();
  db.prepare(`
    INSERT OR IGNORE INTO store_rotation_settings (id, premium_enabled, free_enabled, interval_seconds, updated_at)
    VALUES (1, 1, 1, 15, ?)
  `).run(now);

  const seeded = db
    .prepare('SELECT value FROM app_meta WHERE key = ?')
    .get('rotation_stores_seeded') as { value: string } | undefined;
  if (seeded) return;

  const existingCount = db
    .prepare('SELECT COUNT(*) AS cnt FROM store_rotation_registry')
    .get() as { cnt: number };

  if (existingCount.cnt === 0) {
    const insertStore = db.prepare(`
      INSERT INTO store_rotation_registry
        (id, name, city, neighborhood, plan, status, plan_status, rotation_suspended, impressions, lead_impressions, last_shown_at, last_lead_at, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, 0, 0, 0, NULL, NULL, ?, ?)
    `);

    const initialStores: Array<{
      id: string;
      name: string;
      city: string;
      neighborhood: string;
      plan: PlanIdValue;
      status: StoreStatusValue;
      createdAt: string;
    }> = [
      {
        id: 'store-kora-centro',
        name: 'ZUNET Centro',
        city: 'Balsas - MA',
        neighborhood: 'Centro',
        plan: 'profissional',
        status: 'ativa',
        createdAt: '2026-09-01T09:00:00Z',
      },
      {
        id: 'store-inforcell-balsas',
        name: 'Inforcell Celulares',
        city: 'Balsas - MA',
        neighborhood: 'Centro',
        plan: 'destaque',
        status: 'ativa',
        createdAt: '2026-10-05T10:00:00Z',
      },
      {
        id: 'store-tecnobalsas',
        name: 'Master Reparos',
        city: 'Balsas - MA',
        neighborhood: 'Fátima',
        plan: 'gratis',
        status: 'ativa',
        createdAt: '2026-11-21T08:00:00Z',
      },
      {
        id: 'store-balsas-tech',
        name: 'Balsas Tech',
        city: 'Balsas - MA',
        neighborhood: 'Potosi',
        plan: 'gratis',
        status: 'ativa',
        createdAt: '2026-09-18T11:00:00Z',
      },
      {
        id: 'store-icell-balsas',
        name: 'iCell Balsas',
        city: 'Balsas - MA',
        neighborhood: 'Fátima',
        plan: 'gratis',
        status: 'em_analise',
        createdAt: '2026-11-20T14:20:00Z',
      },
      {
        id: 'store-smartfix-pro',
        name: 'SmartFix Pro',
        city: 'Balsas - MA',
        neighborhood: 'Bacaba',
        plan: 'profissional',
        status: 'pausada',
        createdAt: '2026-08-22T15:00:00Z',
      },
    ];

    for (const s of initialStores) {
      insertStore.run(
        s.id,
        s.name,
        s.city,
        s.neighborhood,
        s.plan,
        s.status,
        'ativo',
        s.createdAt,
        now
      );
    }
  }

  db.prepare('INSERT OR REPLACE INTO app_meta (key, value) VALUES (?, ?)').run(
    'rotation_stores_seeded',
    '1'
  );
}

seedInitialRotationDataOnce();

function getRotationSettings(): RotationSettingsDTO {
  const row = db
    .prepare('SELECT * FROM store_rotation_settings WHERE id = 1')
    .get() as unknown as RotationSettingsRow | undefined;
  if (!row) {
    return {
      premiumEnabled: true,
      freeEnabled: true,
      intervalSeconds: 15,
      updatedAt: new Date().toISOString(),
    };
  }
  return {
    premiumEnabled: row.premium_enabled === 1,
    freeEnabled: row.free_enabled === 1,
    intervalSeconds: Math.min(3600, Math.max(5, Number(row.interval_seconds) || 15)),
    updatedAt: row.updated_at,
  };
}

function listAllRotationStoreRows(): RotationStoreRow[] {
  return db
    .prepare('SELECT * FROM store_rotation_registry ORDER BY created_at ASC, id ASC')
    .all() as unknown as RotationStoreRow[];
}

function rotateArrayBy<T>(items: T[], shift: number): T[] {
  if (items.length <= 1) return [...items];
  const n = items.length;
  const normalized = ((shift % n) + n) % n;
  if (normalized === 0) return [...items];
  return [...items.slice(normalized), ...items.slice(0, normalized)];
}

/**
 * Ordenação justa e independente por categoria:
 * - Quando o rodízio está ativo:
 *   1. Lojas significativamente atrás em impressões (diferença >= 2) entram na frente para equilibrar a visibilidade.
 *   2. Dentro do grupo equilibrado, rotaciona ciclicamente pelo intervalo configurado (cycleIndex + categoryOffset),
 *      garantindo alternância automática sem repetir a mesma loja na liderança em sequência.
 * - Quando o rodízio está desativado: mantém ordem estável determinística.
 */
function orderRotationPool(
  rows: RotationStoreRow[],
  enabled: boolean,
  cycleIndex: number,
  categoryOffset: number
): RotationStoreRow[] {
  if (rows.length <= 1) return [...rows];

  if (!enabled) {
    return [...rows].sort((a, b) => {
      const rankDiff = getCommercialPlanRank(b.plan) - getCommercialPlanRank(a.plan);
      if (rankDiff !== 0) return rankDiff;
      const createdDiff = a.created_at.localeCompare(b.created_at);
      if (createdDiff !== 0) return createdDiff;
      return a.id.localeCompare(b.id);
    });
  }

  let minImp = rows[0].impressions;
  let maxImp = rows[0].impressions;
  for (const r of rows) {
    if (r.impressions < minImp) minImp = r.impressions;
    if (r.impressions > maxImp) maxImp = r.impressions;
  }

  const stableSorted = [...rows].sort((a, b) => a.id.localeCompare(b.id));

  if (maxImp - minImp >= 2) {
    const lagging = stableSorted
      .filter((r) => r.impressions <= minImp)
      .sort((a, b) => {
        if (a.impressions !== b.impressions) return a.impressions - b.impressions;
        if (a.lead_impressions !== b.lead_impressions) return a.lead_impressions - b.lead_impressions;
        return a.id.localeCompare(b.id);
      });
    const laggingIds = new Set(lagging.map((r) => r.id));
    const others = stableSorted.filter((r) => !laggingIds.has(r.id));

    return [
      ...rotateArrayBy(lagging, cycleIndex + categoryOffset),
      ...rotateArrayBy(others, cycleIndex + categoryOffset),
    ];
  }

  // Grupo equilibrado: aplica alternância cíclica justa pelo cycleIndex independente da categoria
  return rotateArrayBy(stableSorted, cycleIndex + categoryOffset);
}

function buildRotationSnapshot(cityFilter?: string) {
  const settings = getRotationSettings();
  const intervalMs = settings.intervalSeconds * 1000;
  const nowMs = Date.now();
  const cycleIndex = Math.floor(nowMs / intervalMs);
  const nextRotationAt = new Date((cycleIndex + 1) * intervalMs).toISOString();

  const allRows = listAllRotationStoreRows();
  const normCity = cityFilter ? normalizeCityKey(cityFilter) : '';
  const scopedRows = normCity
    ? allRows.filter((r) => normalizeCityKey(r.city) === normCity)
    : allRows;

  const premiumEligible: RotationStoreRow[] = [];
  const freeEligible: RotationStoreRow[] = [];

  for (const row of scopedRows) {
    const cls = classifyRotationStore(row);
    if (cls.category === 'premium') {
      premiumEligible.push(row);
    } else if (cls.category === 'free') {
      freeEligible.push(row);
    }
  }

  // Filas totalmente independentes (offsets distintos para não travarem em sincronia)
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
    allRows,
  };
}

// Deduplicação em memória para evitar contagem dupla de impressões no mesmo ciclo/sessão
const recentImpressionKeys = new Map<string, number>();

function pruneImpressionDedupCache(nowMs: number) {
  if (recentImpressionKeys.size < 2000) return;
  for (const [k, exp] of recentImpressionKeys.entries()) {
    if (exp <= nowMs) recentImpressionKeys.delete(k);
  }
}

// =====================================================================
// Security & MASTER ADMIN Authentication (Server-Side Enforced)
// =====================================================================
const DEFAULT_MASTER_EMAILS = ['kaciomt@gmail.com', 'admin@zunet.com.br'];
const MASTER_ADMIN_EMAILS: string[] = Array.from(
  new Set(
    [
      ...(process.env.MASTER_ADMIN_EMAILS
        ? process.env.MASTER_ADMIN_EMAILS.split(',')
        : []),
      ...(process.env.MASTER_ADMIN_EMAIL ? [process.env.MASTER_ADMIN_EMAIL] : []),
      ...DEFAULT_MASTER_EMAILS,
    ]
      .map((e) => e.trim().toLowerCase())
      .filter((e) => e.length > 0 && e.includes('@'))
  )
);
const PRIMARY_MASTER_ADMIN_EMAIL = MASTER_ADMIN_EMAILS[0] ?? 'kaciomt@gmail.com';

function isAuthorizedMasterEmail(email: string): boolean {
  return MASTER_ADMIN_EMAILS.includes(email.trim().toLowerCase());
}

const SESSION_SECRET =
  process.env.SESSION_SECRET && process.env.SESSION_SECRET.length >= 16
    ? process.env.SESSION_SECRET
    : crypto.randomBytes(32).toString('hex');
const TOKEN_TTL_MS = 12 * 60 * 60 * 1000; // 12 hours

interface SessionPayload {
  sub: string;
  role: 'master_admin';
  exp: number;
}

function getEnvMasterPassword(): string | null {
  const val = process.env.MASTER_ADMIN_PASSWORD?.trim();
  return val && val.length > 0 ? val : null;
}

function getStoredMasterCredential(email: string): {
  email: string;
  password_hash: string;
  salt: string;
} | null {
  const normalized = email.trim().toLowerCase();
  const row = db
    .prepare('SELECT email, password_hash, salt FROM admin_credentials WHERE email = ?')
    .get(normalized) as
    | { email: string; password_hash: string; salt: string }
    | undefined;
  return row ?? null;
}

function hashPasswordScrypt(password: string, saltHex: string): string {
  return crypto.scryptSync(password, saltHex, 64).toString('hex');
}

function safeEqualStrings(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function signMasterToken(email: string): string {
  const payload: SessionPayload = {
    sub: email,
    role: 'master_admin',
    exp: Date.now() + TOKEN_TTL_MS,
  };
  const encodedPayload = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const signature = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encodedPayload)
    .digest('base64url');
  return `${encodedPayload}.${signature}`;
}

function verifyMasterToken(token: string): SessionPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encodedPayload, signature] = parts;
  if (!encodedPayload || !signature) return null;

  const expectedSignature = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encodedPayload)
    .digest('base64url');

  if (!safeEqualStrings(signature, expectedSignature)) return null;

  try {
    const parsed = JSON.parse(
      Buffer.from(encodedPayload, 'base64url').toString('utf8')
    ) as Partial<SessionPayload>;
    if (
      parsed.role !== 'master_admin' ||
      typeof parsed.sub !== 'string' ||
      typeof parsed.exp !== 'number' ||
      parsed.exp < Date.now()
    ) {
      return null;
    }
    return {
      sub: parsed.sub,
      role: 'master_admin',
      exp: parsed.exp,
    };
  } catch {
    return null;
  }
}

const MASTER_COOKIE_NAME = 'zunet_master_session';

function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const result: Record<string, string> = {};
  if (!cookieHeader) return result;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const rawVal = part.slice(idx + 1).trim();
    if (!key) continue;
    try {
      result[key] = decodeURIComponent(rawVal);
    } catch {
      result[key] = rawVal;
    }
  }
  return result;
}

function isSecureRequest(req: Request): boolean {
  const proto = String(req.headers['x-forwarded-proto'] ?? '').toLowerCase();
  return req.secure || proto.includes('https');
}

function setMasterSessionCookie(req: Request, res: Response, token: string) {
  const maxAgeSeconds = Math.floor(TOKEN_TTL_MS / 1000);
  const parts = [
    `${MASTER_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    `Max-Age=${maxAgeSeconds}`,
  ];
  if (isSecureRequest(req)) {
    parts.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

function clearMasterSessionCookie(req: Request, res: Response) {
  const parts = [
    `${MASTER_COOKIE_NAME}=`,
    'Path=/',
    'HttpOnly',
    'Max-Age=0',
  ];
  if (isSecureRequest(req)) {
    parts.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

function hasValidCsrfProtection(req: Request): boolean {
  const requestedWith = String(req.headers['x-requested-with'] ?? '').trim();
  if (requestedWith === 'XMLHttpRequest') return true;

  const origin = typeof req.headers.origin === 'string' ? req.headers.origin.trim() : '';
  const expectedHost = String(req.headers['x-forwarded-host'] ?? req.headers.host ?? '')
    .split(',')[0]
    .trim()
    .toLowerCase();
  if (!origin || !expectedHost) return false;
  try {
    const parsed = new URL(origin);
    return parsed.host.toLowerCase() === expectedHost;
  } catch {
    return false;
  }
}

function requireMasterAdmin(req: Request, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const bearerToken = authHeader.slice('Bearer '.length).trim();
    const payload = verifyMasterToken(bearerToken);
    if (payload && payload.role === 'master_admin') {
      next();
      return;
    }
    res.status(403).json({
      error: 'Acesso negado. Permissão exclusiva de MASTER ADMIN.',
    });
    return;
  }

  const cookies = parseCookies(req.headers.cookie);
  const cookieToken = cookies[MASTER_COOKIE_NAME];
  if (cookieToken) {
    const payload = verifyMasterToken(cookieToken);
    if (payload && payload.role === 'master_admin') {
      const method = req.method.toUpperCase();
      const isMutation =
        method === 'POST' || method === 'PUT' || method === 'PATCH' || method === 'DELETE';
      if (isMutation && !hasValidCsrfProtection(req)) {
        res.status(403).json({
          error: 'Origem da requisição administrativa não autorizada.',
        });
        return;
      }
      next();
      return;
    }
  }

  res.status(401).json({
    error: 'Autenticação MASTER ADMIN obrigatória.',
  });
}

// =====================================================================
// Validation & Safe File Upload Helpers
// =====================================================================
const MAX_BANNERS = 3;
const MAX_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MB

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_UPLOAD_BYTES,
    files: 1,
  },
});

function detectImageExtension(buffer: Buffer, mimetype: string): 'png' | 'jpg' | 'webp' | null {
  if (buffer.length < 12) return null;

  // PNG magic bytes: 89 50 4E 47 0D 0A 1A 0A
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

  // JPEG magic bytes: FF D8 FF
  const isJpeg = buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  if (
    isJpeg &&
    (mimetype === 'image/jpeg' || mimetype === 'image/jpg' || mimetype === 'application/octet-stream')
  ) {
    return 'jpg';
  }

  // WebP magic bytes: RIFF....WEBP
  const isWebp =
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP';
  if (isWebp && (mimetype === 'image/webp' || mimetype === 'application/octet-stream')) {
    return 'webp';
  }

  return null;
}

function saveUploadedBannerImage(file: Express.Multer.File): string {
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

function deleteLocalBannerImage(imageUrl: string) {
  if (!imageUrl || !imageUrl.startsWith('/uploads/banners/')) return;
  const filename = imageUrl.slice('/uploads/banners/'.length);
  if (!/^[a-zA-Z0-9._-]+$/.test(filename)) return;
  const targetPath = path.resolve(UPLOADS_DIR, filename);
  if (!targetPath.startsWith(UPLOADS_DIR + path.sep)) return;
  try {
    if (fs.existsSync(targetPath)) {
      fs.unlinkSync(targetPath);
    }
  } catch {
    // Ignore file cleanup errors
  }
}

function sanitizeBannerLink(raw: unknown): { ok: true; value: string } | { ok: false; error: string } {
  if (typeof raw !== 'string') return { ok: true, value: '' };
  const trimmed = raw.trim();
  if (!trimmed) return { ok: true, value: '' };
  if (trimmed.length > 300) {
    return { ok: false, error: 'O link de destino deve ter no máximo 300 caracteres.' };
  }

  // Allow safe internal hash anchors (#lojas, #entrega-gratis, etc.)
  if (/^#[a-zA-Z0-9_-]+$/.test(trimmed)) {
    return { ok: true, value: trimmed };
  }

  // Allow safe relative app paths (/planos, /cadastro) but disallow protocol-relative (//)
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) {
    return { ok: true, value: trimmed };
  }

  // Allow http:// and https:// URLs only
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

function parseBooleanInput(raw: unknown, fallback = true): boolean {
  if (typeof raw === 'boolean') return raw;
  if (typeof raw === 'number') return raw === 1;
  if (typeof raw === 'string') {
    const lower = raw.trim().toLowerCase();
    if (lower === 'true' || lower === '1' || lower === 'ativo') return true;
    if (lower === 'false' || lower === '0' || lower === 'inativo') return false;
  }
  return fallback;
}

function parsePositionInput(raw: unknown): 1 | 2 | 3 | null {
  const num = Number(raw);
  if (num === 1 || num === 2 || num === 3) return num;
  return null;
}

function listAllBanners(): HomeBannerDTO[] {
  const rows = db
    .prepare('SELECT * FROM banners ORDER BY position ASC, updated_at DESC')
    .all() as unknown as BannerRow[];
  return rows.map(mapBannerRow);
}

function listActiveBanners(): HomeBannerDTO[] {
  const rows = db
    .prepare('SELECT * FROM banners WHERE active = 1 ORDER BY position ASC, updated_at DESC LIMIT 3')
    .all() as unknown as BannerRow[];
  return rows.map(mapBannerRow);
}

function findAvailablePosition(excludeId?: string): 1 | 2 | 3 {
  const rows = (
    excludeId
      ? db.prepare('SELECT position FROM banners WHERE id != ?').all(excludeId)
      : db.prepare('SELECT position FROM banners').all()
  ) as unknown as { position: number }[];

  const used = new Set(rows.map((r) => r.position));
  for (const pos of [1, 2, 3] as const) {
    if (!used.has(pos)) return pos;
  }
  return 1;
}

function handleMulterUpload(req: Request, res: Response, next: NextFunction) {
  upload.single('image')(req, res, (err: unknown) => {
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

// =====================================================================
// Express Application
// =====================================================================
async function createServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '1mb' }));

  // Serve uploaded banner images safely
  app.get('/uploads/banners/:filename', (req: Request, res: Response) => {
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

  // =====================================================================
  // Auth Routes (MASTER ADMIN server-side verification)
  // =====================================================================
  app.get('/api/auth/master-status', (req: Request, res: Response) => {
    const requestedEmail =
      typeof req.query.email === 'string' ? req.query.email.trim().toLowerCase() : '';
    const targetEmail = isAuthorizedMasterEmail(requestedEmail)
      ? requestedEmail
      : PRIMARY_MASTER_ADMIN_EMAIL;

    const envPass = getEnvMasterPassword();
    if (envPass) {
      res.json({
        setupRequired: false,
        email: targetEmail,
        authorizedEmails: MASTER_ADMIN_EMAILS,
        source: 'env',
      });
      return;
    }
    const stored = getStoredMasterCredential(targetEmail);
    res.json({
      setupRequired: !stored,
      email: targetEmail,
      authorizedEmails: MASTER_ADMIN_EMAILS,
      source: stored ? 'db' : 'unconfigured',
    });
  });

  app.post('/api/auth/master-setup', (req: Request, res: Response) => {
    if (getEnvMasterPassword()) {
      res.status(409).json({
        error: 'A senha do MASTER ADMIN já está configurada nas variáveis de ambiente.',
      });
      return;
    }

    const rawEmail =
      typeof req.body?.email === 'string'
        ? req.body.email.trim().toLowerCase()
        : PRIMARY_MASTER_ADMIN_EMAIL;
    if (!isAuthorizedMasterEmail(rawEmail)) {
      res.status(403).json({
        error: 'Este e-mail não está autorizado como MASTER ADMIN.',
      });
      return;
    }

    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    if (password.length < 8 || password.length > 128) {
      res.status(400).json({
        error: 'A senha do MASTER ADMIN deve ter entre 8 e 128 caracteres.',
      });
      return;
    }

    const salt = crypto.randomBytes(16).toString('hex');
    const hash = hashPasswordScrypt(password, salt);
    const now = new Date().toISOString();

    try {
      db.prepare(
        'INSERT INTO admin_credentials (email, password_hash, salt, created_at) VALUES (?, ?, ?, ?)'
      ).run(rawEmail, hash, salt, now);
    } catch {
      res.status(409).json({
        error: 'A senha deste MASTER ADMIN já foi configurada anteriormente.',
      });
      return;
    }

    const token = signMasterToken(rawEmail);
    setMasterSessionCookie(req, res, token);
    res.status(201).json({
      ok: true,
      token,
      role: 'master_admin',
      email: rawEmail,
    });
  });

  app.post('/api/auth/master-login', (req: Request, res: Response) => {
    const email =
      typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!isAuthorizedMasterEmail(email)) {
      res.status(403).json({
        error: 'Somente contas MASTER ADMIN autorizadas têm permissão para autenticar aqui.',
      });
      return;
    }

    const envPass = getEnvMasterPassword();
    if (envPass) {
      if (!safeEqualStrings(password, envPass)) {
        res.status(401).json({ error: 'Senha MASTER ADMIN incorreta.' });
        return;
      }
      const token = signMasterToken(email);
      setMasterSessionCookie(req, res, token);
      res.json({ ok: true, token, role: 'master_admin', email });
      return;
    }

    const stored = getStoredMasterCredential(email);
    if (!stored) {
      res.status(412).json({
        error: 'Configure a senha deste MASTER ADMIN no primeiro acesso.',
        setupRequired: true,
      });
      return;
    }

    const candidateHash = hashPasswordScrypt(password, stored.salt);
    if (!safeEqualStrings(candidateHash, stored.password_hash)) {
      res.status(401).json({ error: 'Senha MASTER ADMIN incorreta.' });
      return;
    }

    const token = signMasterToken(email);
    setMasterSessionCookie(req, res, token);
    res.json({ ok: true, token, role: 'master_admin', email });
  });

  app.post('/api/auth/master-logout', (req: Request, res: Response) => {
    clearMasterSessionCookie(req, res);
    res.json({ ok: true });
  });

  app.get('/api/auth/master-verify', requireMasterAdmin, (req: Request, res: Response) => {
    let verifiedEmail = PRIMARY_MASTER_ADMIN_EMAIL;
    const authHeader = req.headers.authorization;
    const cookies = parseCookies(req.headers.cookie);
    const rawToken =
      authHeader && authHeader.startsWith('Bearer ')
        ? authHeader.slice('Bearer '.length).trim()
        : cookies[MASTER_COOKIE_NAME] ?? '';
    const payload = rawToken ? verifyMasterToken(rawToken) : null;
    if (payload?.sub && isAuthorizedMasterEmail(payload.sub)) {
      verifiedEmail = payload.sub;
    }

    const token = signMasterToken(verifiedEmail);
    setMasterSessionCookie(req, res, token);
    res.json({ ok: true, role: 'master_admin', email: verifiedEmail, token });
  });

  // =====================================================================
  // Public Banner Endpoint + Real-Time SSE Stream (Home Screen)
  // =====================================================================
  const bannerSseClients = new Set<Response>();
  const MAX_SSE_CLIENTS = 500;

  function broadcastActiveBanners() {
    if (bannerSseClients.size === 0) return;
    const payload = JSON.stringify({
      banners: listActiveBanners(),
      version: Date.now(),
    });
    const frame = `event: banners:updated\ndata: ${payload}\n\n`;
    for (const client of bannerSseClients) {
      try {
        client.write(frame);
      } catch {
        bannerSseClients.delete(client);
      }
    }
  }

  app.get('/api/config/maps', (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    const apiKey =
      process.env.VITE_GOOGLE_MAPS_API_KEY || process.env.GOOGLE_MAPS_API_KEY || '';
    res.json({ apiKey });
  });

  app.get('/api/banners', (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    res.json({ banners: listActiveBanners(), version: Date.now() });
  });

  app.get('/api/banners/stream', (req: Request, res: Response) => {
    if (bannerSseClients.size >= MAX_SSE_CLIENTS) {
      res.status(503).json({ error: 'Limite de conexões em tempo real atingido.' });
      return;
    }

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store, no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    const initPayload = JSON.stringify({
      banners: listActiveBanners(),
      version: Date.now(),
    });
    res.write(`event: banners:init\ndata: ${initPayload}\n\n`);

    bannerSseClients.add(res);

    const heartbeat = setInterval(() => {
      try {
        res.write(': keep-alive\n\n');
      } catch {
        clearInterval(heartbeat);
        bannerSseClients.delete(res);
      }
    }, 25000);

    req.on('close', () => {
      clearInterval(heartbeat);
      bannerSseClients.delete(res);
    });
  });

  // =====================================================================
  // Protected MASTER ADMIN Banner CRUD Endpoints
  // =====================================================================
  app.get('/api/admin/banners', requireMasterAdmin, (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    res.json({
      banners: listAllBanners(),
      maxBanners: MAX_BANNERS,
    });
  });

  app.post(
    '/api/admin/banners',
    requireMasterAdmin,
    handleMulterUpload,
    (req: Request, res: Response) => {
      const countRow = db.prepare('SELECT COUNT(*) AS cnt FROM banners').get() as { cnt: number };
      if (countRow.cnt >= MAX_BANNERS) {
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
          res.status(400).json({
            error: err instanceof Error ? err.message : 'Imagem inválida.',
          });
          return;
        }
      }

      const id = `banner-${crypto.randomUUID()}`;
      const now = new Date().toISOString();

      try {
        db.exec('BEGIN IMMEDIATE');
        const occupant = db
          .prepare('SELECT id FROM banners WHERE position = ?')
          .get(requestedPos) as { id: string } | undefined;

        if (occupant) {
          const freePos = findAvailablePosition();
          db.prepare('UPDATE banners SET position = ?, updated_at = ? WHERE id = ?').run(
            freePos,
            now,
            occupant.id
          );
        }

        db.prepare(`
          INSERT INTO banners (id, title, subtitle, cta_text, link_url, image_url, active, position, created_at, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(
          id,
          title,
          subtitle,
          ctaText,
          linkCheck.value,
          imageUrl,
          active ? 1 : 0,
          requestedPos,
          now,
          now
        );
        db.exec('COMMIT');
      } catch (err) {
        try {
          db.exec('ROLLBACK');
        } catch {
          // ignore
        }
        if (imageUrl) deleteLocalBannerImage(imageUrl);
        console.error('Erro ao criar banner:', err);
        res.status(500).json({ error: 'Não foi possível salvar o banner no banco de dados.' });
        return;
      }

      const created = db
        .prepare('SELECT * FROM banners WHERE id = ?')
        .get(id) as unknown as BannerRow;
      broadcastActiveBanners();
      res.status(201).json({
        banner: mapBannerRow(created),
        banners: listAllBanners(),
      });
    }
  );

  app.put(
    '/api/admin/banners/:id',
    requireMasterAdmin,
    handleMulterUpload,
    (req: Request, res: Response) => {
      const id = String(req.params.id || '').trim();
      const existing = db
        .prepare('SELECT * FROM banners WHERE id = ?')
        .get(id) as unknown as BannerRow | undefined;

      if (!existing) {
        res.status(404).json({ error: 'Banner não encontrado.' });
        return;
      }

      const title =
        typeof req.body?.title === 'string' ? req.body.title.trim() : existing.title;
      const subtitle =
        typeof req.body?.subtitle === 'string' ? req.body.subtitle.trim() : existing.subtitle;
      const ctaText =
        typeof req.body?.ctaText === 'string' ? req.body.ctaText.trim() : existing.cta_text;
      const active =
        req.body?.active !== undefined
          ? parseBooleanInput(req.body.active, existing.active === 1)
          : existing.active === 1;
      const requestedPos =
        parsePositionInput(req.body?.position) ??
        (existing.position === 1 || existing.position === 2 || existing.position === 3
          ? existing.position
          : 1);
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
        req.body?.linkUrl !== undefined ? req.body.linkUrl : existing.link_url
      );
      if (!linkCheck.ok) {
        res.status(400).json({ error: linkCheck.error });
        return;
      }

      let nextImageUrl = removeImage ? '' : existing.image_url;
      let uploadedNewImageUrl = '';
      if (req.file) {
        try {
          uploadedNewImageUrl = saveUploadedBannerImage(req.file);
          nextImageUrl = uploadedNewImageUrl;
        } catch (err) {
          res.status(400).json({
            error: err instanceof Error ? err.message : 'Imagem inválida.',
          });
          return;
        }
      }

      const now = new Date().toISOString();

      try {
        db.exec('BEGIN IMMEDIATE');
        if (requestedPos !== existing.position) {
          const occupant = db
            .prepare('SELECT id FROM banners WHERE position = ? AND id != ?')
            .get(requestedPos, id) as { id: string } | undefined;

          if (occupant) {
            db.prepare('UPDATE banners SET position = ?, updated_at = ? WHERE id = ?').run(
              existing.position,
              now,
              occupant.id
            );
          }
        }

        db.prepare(`
          UPDATE banners
          SET title = ?, subtitle = ?, cta_text = ?, link_url = ?, image_url = ?, active = ?, position = ?, updated_at = ?
          WHERE id = ?
        `).run(
          title,
          subtitle,
          ctaText,
          linkCheck.value,
          nextImageUrl,
          active ? 1 : 0,
          requestedPos,
          now,
          id
        );
        db.exec('COMMIT');
      } catch (err) {
        try {
          db.exec('ROLLBACK');
        } catch {
          // ignore
        }
        if (uploadedNewImageUrl) deleteLocalBannerImage(uploadedNewImageUrl);
        console.error('Erro ao atualizar banner:', err);
        res.status(500).json({ error: 'Não foi possível atualizar o banner.' });
        return;
      }

      // Clean up old replaced/removed uploaded file
      if (existing.image_url && existing.image_url !== nextImageUrl) {
        deleteLocalBannerImage(existing.image_url);
      }

      const updated = db
        .prepare('SELECT * FROM banners WHERE id = ?')
        .get(id) as unknown as BannerRow;
      broadcastActiveBanners();
      res.json({
        banner: mapBannerRow(updated),
        banners: listAllBanners(),
      });
    }
  );

  app.patch('/api/admin/banners/:id/status', requireMasterAdmin, (req: Request, res: Response) => {
    const id = String(req.params.id || '').trim();
    const existing = db
      .prepare('SELECT * FROM banners WHERE id = ?')
      .get(id) as unknown as BannerRow | undefined;

    if (!existing) {
      res.status(404).json({ error: 'Banner não encontrado.' });
      return;
    }

    const nextActive = parseBooleanInput(req.body?.active, existing.active !== 1);
    const now = new Date().toISOString();

    db.prepare('UPDATE banners SET active = ?, updated_at = ? WHERE id = ?').run(
      nextActive ? 1 : 0,
      now,
      id
    );

    const updated = db
      .prepare('SELECT * FROM banners WHERE id = ?')
      .get(id) as unknown as BannerRow;
    broadcastActiveBanners();
    res.json({
      banner: mapBannerRow(updated),
      banners: listAllBanners(),
    });
  });

  app.delete('/api/admin/banners/:id', requireMasterAdmin, (req: Request, res: Response) => {
    const id = String(req.params.id || '').trim();
    const existing = db
      .prepare('SELECT * FROM banners WHERE id = ?')
      .get(id) as unknown as BannerRow | undefined;

    if (!existing) {
      res.status(404).json({ error: 'Banner não encontrado.' });
      return;
    }

    db.prepare('DELETE FROM banners WHERE id = ?').run(id);
    if (existing.image_url) {
      deleteLocalBannerImage(existing.image_url);
    }

    broadcastActiveBanners();
    res.json({
      ok: true,
      banners: listAllBanners(),
    });
  });

  // =====================================================================
  // Store Rotation Routes (Public & MASTER ADMIN Protected)
  // =====================================================================
  app.get('/api/stores/rotation', (req: Request, res: Response) => {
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

  app.post('/api/stores/rotation/impressions', (req: Request, res: Response) => {
    const rawSession =
      typeof req.body?.sessionKey === 'string'
        ? req.body.sessionKey.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64)
        : '';
    const sessionKey = rawSession || String(req.ip || 'anon').slice(0, 48);

    const settings = getRotationSettings();
    const currentCycle = Math.floor(Date.now() / (settings.intervalSeconds * 1000));
    const requestedCycle =
      typeof req.body?.cycleIndex === 'number' && Number.isInteger(req.body.cycleIndex)
        ? req.body.cycleIndex
        : currentCycle;

    // Aceita somente o ciclo atual ou imediatamente anterior para evitar abuso retroativo
    const safeCycle =
      Math.abs(requestedCycle - currentCycle) <= 1 ? requestedCycle : currentCycle;

    const sanitizeIdList = (input: unknown): string[] => {
      if (!Array.isArray(input)) return [];
      const seen = new Set<string>();
      const out: string[] = [];
      for (const item of input) {
        if (typeof item !== 'string') continue;
        const clean = item.trim();
        if (!clean || clean.length > 80 || seen.has(clean)) continue;
        seen.add(clean);
        out.push(clean);
        if (out.length >= 20) break;
      }
      return out;
    };

    const premiumIds = sanitizeIdList(req.body?.premiumStoreIds);
    const freeIds = sanitizeIdList(req.body?.freeStoreIds);

    if (premiumIds.length === 0 && freeIds.length === 0) {
      res.json({ ok: true, recorded: 0, deduplicated: false });
      return;
    }

    const nowMs = Date.now();
    pruneImpressionDedupCache(nowMs);
    const dedupKey = `${sessionKey}:${safeCycle}`;
    const existingExpiry = recentImpressionKeys.get(dedupKey);
    if (existingExpiry && existingExpiry > nowMs) {
      res.json({ ok: true, recorded: 0, deduplicated: true });
      return;
    }

    const ttlMs = Math.max(settings.intervalSeconds * 1000, 5000);
    recentImpressionKeys.set(dedupKey, nowMs + ttlMs);

    const nowIso = new Date(nowMs).toISOString();
    let recordedCount = 0;

    const selectStmt = db.prepare('SELECT * FROM store_rotation_registry WHERE id = ?');
    const incRegularStmt = db.prepare(
      'UPDATE store_rotation_registry SET impressions = impressions + 1, last_shown_at = ?, updated_at = ? WHERE id = ?'
    );
    const incLeadStmt = db.prepare(
      'UPDATE store_rotation_registry SET impressions = impressions + 1, lead_impressions = lead_impressions + 1, last_shown_at = ?, last_lead_at = ?, updated_at = ? WHERE id = ?'
    );

    try {
      db.exec('BEGIN IMMEDIATE');
      const processTier = (ids: string[], expectedCategory: 'premium' | 'free') => {
        let leadRecorded = false;
        for (const storeId of ids) {
          const row = selectStmt.get(storeId) as unknown as RotationStoreRow | undefined;
          if (!row) continue;
          const cls = classifyRotationStore(row);
          if (cls.category !== expectedCategory) continue;

          if (!leadRecorded) {
            incLeadStmt.run(nowIso, nowIso, nowIso, storeId);
            leadRecorded = true;
          } else {
            incRegularStmt.run(nowIso, nowIso, storeId);
          }
          recordedCount += 1;
        }
      };

      processTier(premiumIds, 'premium');
      processTier(freeIds, 'free');
      db.exec('COMMIT');
    } catch (err) {
      try {
        db.exec('ROLLBACK');
      } catch {
        // ignore
      }
      console.error('Erro ao registrar impressões do rodízio:', err);
      res.status(500).json({ error: 'Não foi possível registrar impressões.' });
      return;
    }

    res.json({ ok: true, recorded: recordedCount, deduplicated: false });
  });

  function buildAdminRotationResponse() {
    const snapshot = buildRotationSnapshot();
    const classified = snapshot.allRows.map((row) => ({
      row,
      cls: classifyRotationStore(row),
    }));

    const totalPremiumImpressions = classified
      .filter((x) => x.cls.category === 'premium')
      .reduce((acc, x) => acc + x.row.impressions, 0);

    const totalFreeImpressions = classified
      .filter((x) => x.cls.category === 'free')
      .reduce((acc, x) => acc + x.row.impressions, 0);

    const stores: RotationStoreDTO[] = classified.map(({ row, cls }) => {
      const denom =
        cls.category === 'premium'
          ? totalPremiumImpressions
          : cls.category === 'free'
          ? totalFreeImpressions
          : 0;
      const sharePercent = denom > 0 ? Number(((row.impressions / denom) * 100).toFixed(1)) : 0;

      return {
        id: row.id,
        name: row.name,
        city: row.city,
        neighborhood: row.neighborhood,
        plan: row.plan,
        status: row.status,
        planStatus: row.plan_status,
        rotationSuspended: row.rotation_suspended === 1,
        category: cls.category,
        ineligibleReason: cls.reason,
        impressions: row.impressions,
        leadImpressions: row.lead_impressions,
        sharePercent,
        lastShownAt: row.last_shown_at,
        lastLeadAt: row.last_lead_at,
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

  app.get('/api/admin/rotation', requireMasterAdmin, (_req: Request, res: Response) => {
    res.json(buildAdminRotationResponse());
  });

  app.put('/api/admin/rotation/settings', requireMasterAdmin, (req: Request, res: Response) => {
    const current = getRotationSettings();
    const premiumEnabled = parseBooleanInput(req.body?.premiumEnabled, current.premiumEnabled);
    const freeEnabled = parseBooleanInput(req.body?.freeEnabled, current.freeEnabled);

    const rawInterval = Number(req.body?.intervalSeconds);
    if (!Number.isFinite(rawInterval) || !Number.isInteger(rawInterval) || rawInterval < 5 || rawInterval > 3600) {
      res.status(400).json({
        error: 'O intervalo de alternância deve ser um número inteiro entre 5 e 3600 segundos.',
      });
      return;
    }

    const now = new Date().toISOString();
    db.prepare(`
      UPDATE store_rotation_settings
      SET premium_enabled = ?, free_enabled = ?, interval_seconds = ?, updated_at = ?
      WHERE id = 1
    `).run(premiumEnabled ? 1 : 0, freeEnabled ? 1 : 0, rawInterval, now);

    res.json(buildAdminRotationResponse());
  });

  app.patch('/api/admin/rotation/stores/:storeId', requireMasterAdmin, (req: Request, res: Response) => {
    const storeId = String(req.params.storeId || '').trim();
    const existing = db
      .prepare('SELECT * FROM store_rotation_registry WHERE id = ?')
      .get(storeId) as unknown as RotationStoreRow | undefined;

    if (!existing) {
      res.status(404).json({ error: 'Loja não encontrada no registro de rodízio.' });
      return;
    }

    const nextSuspended =
      req.body?.rotationSuspended !== undefined
        ? parseBooleanInput(req.body.rotationSuspended, existing.rotation_suspended === 1)
          ? 1
          : 0
        : existing.rotation_suspended;

    let nextPlanStatus: StorePlanStatusValue = existing.plan_status;
    if (req.body?.planStatus !== undefined) {
      const candidate = String(req.body.planStatus).trim() as StorePlanStatusValue;
      if (!VALID_PLAN_STATUSES.has(candidate)) {
        res.status(400).json({ error: 'Status do plano inválido. Use ativo, expirado ou suspenso.' });
        return;
      }
      nextPlanStatus = candidate;
    }

    let nextPlan: PlanIdValue = existing.plan;
    if (req.body?.plan !== undefined) {
      const candidate = String(req.body.plan).trim() as PlanIdValue;
      if (!VALID_PLANS.has(candidate)) {
        res.status(400).json({ error: 'Plano comercial inválido.' });
        return;
      }
      nextPlan = candidate;
    }

    let nextStatus: StoreStatusValue = existing.status;
    if (req.body?.status !== undefined) {
      const candidate = String(req.body.status).trim() as StoreStatusValue;
      if (!VALID_STORE_STATUSES.has(candidate)) {
        res.status(400).json({ error: 'Status cadastral inválido.' });
        return;
      }
      nextStatus = candidate;
    }

    const now = new Date().toISOString();
    db.prepare(`
      UPDATE store_rotation_registry
      SET rotation_suspended = ?, plan_status = ?, plan = ?, status = ?, updated_at = ?
      WHERE id = ?
    `).run(nextSuspended, nextPlanStatus, nextPlan, nextStatus, now, storeId);

    res.json(buildAdminRotationResponse());
  });

  app.post('/api/admin/rotation/sync', requireMasterAdmin, (req: Request, res: Response) => {
    const incoming = Array.isArray(req.body?.stores) ? req.body.stores : [];
    if (incoming.length > 200) {
      res.status(400).json({ error: 'Limite máximo de 200 lojas por sincronização.' });
      return;
    }

    const now = new Date().toISOString();
    const upsertStmt = db.prepare(`
      INSERT INTO store_rotation_registry
        (id, name, city, neighborhood, plan, status, plan_status, rotation_suspended, impressions, lead_impressions, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, 'ativo', 0, 0, 0, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        name = excluded.name,
        city = excluded.city,
        neighborhood = excluded.neighborhood,
        plan = excluded.plan,
        status = excluded.status,
        updated_at = excluded.updated_at
    `);

    try {
      db.exec('BEGIN IMMEDIATE');
      for (const raw of incoming) {
        if (!raw || typeof raw !== 'object') continue;
        const id = typeof raw.id === 'string' ? raw.id.trim().slice(0, 80) : '';
        const name = typeof raw.name === 'string' ? raw.name.trim().slice(0, 120) : '';
        const city = typeof raw.city === 'string' ? raw.city.trim().slice(0, 80) : 'Balsas - MA';
        const neighborhood =
          typeof raw.neighborhood === 'string' ? raw.neighborhood.trim().slice(0, 80) : 'Centro';
        const plan = (typeof raw.plan === 'string' ? raw.plan.trim() : 'gratis') as PlanIdValue;
        const status = (typeof raw.status === 'string' ? raw.status.trim() : 'ativa') as StoreStatusValue;
        const createdAt =
          typeof raw.createdAt === 'string' && raw.createdAt.trim() ? raw.createdAt.trim().slice(0, 40) : now;

        if (!id || !name || !VALID_PLANS.has(plan) || !VALID_STORE_STATUSES.has(status)) {
          continue;
        }
        upsertStmt.run(id, name, city, neighborhood, plan, status, createdAt, now);
      }
      db.exec('COMMIT');
    } catch (err) {
      try {
        db.exec('ROLLBACK');
      } catch {
        // ignore
      }
      console.error('Erro ao sincronizar lojas do rodízio:', err);
      res.status(500).json({ error: 'Não foi possível sincronizar o registro de lojas.' });
      return;
    }

    res.json(buildAdminRotationResponse());
  });

  app.post('/api/admin/rotation/reset-impressions', requireMasterAdmin, (_req: Request, res: Response) => {
    const now = new Date().toISOString();
    db.prepare(`
      UPDATE store_rotation_registry
      SET impressions = 0, lead_impressions = 0, last_shown_at = NULL, last_lead_at = NULL, updated_at = ?
    `).run(now);
    recentImpressionKeys.clear();
    res.json(buildAdminRotationResponse());
  });

  // =====================================================================
  // Vite Dev Middleware or Production Static Dist Serving
  // =====================================================================
  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const publicDir = path.resolve(__dirname, 'public');
    const findBuiltDistDir = (): string | null => {
      const candidates = [
        path.resolve(__dirname, 'dist'),
        path.resolve(process.cwd(), 'dist'),
      ];
      for (const dir of candidates) {
        const idx = path.join(dir, 'index.html');
        if (fs.existsSync(idx)) return dir;
      }
      return null;
    };

    let resolvedDistDir = findBuiltDistDir();
    let pendingBuild: Promise<string | null> | null = null;

    const ensureDistBuilt = async (): Promise<string | null> => {
      if (resolvedDistDir && fs.existsSync(path.join(resolvedDistDir, 'index.html'))) {
        return resolvedDistDir;
      }
      resolvedDistDir = findBuiltDistDir();
      if (resolvedDistDir) return resolvedDistDir;

      if (!pendingBuild) {
        pendingBuild = (async () => {
          try {
            const { build } = await import('vite');
            const rootDir = fs.existsSync(path.join(__dirname, 'index.html'))
              ? __dirname
              : process.cwd();
            await build({ root: rootDir });
            resolvedDistDir = findBuiltDistDir() ?? path.resolve(rootDir, 'dist');
          } catch (err) {
            console.error('Falha ao gerar build do frontend em produção:', err);
          } finally {
            pendingBuild = null;
          }
          return resolvedDistDir;
        })();
      }
      return pendingBuild;
    };

    // Pré-verifica ou constrói o bundle em segundo plano sem bloquear o app.listen()
    void ensureDistBuilt();

    app.use(async (req: Request, res: Response, next: NextFunction) => {
      if (req.path.startsWith('/api/') || req.path.startsWith('/uploads/')) return next();
      const distDir = await ensureDistBuilt();
      if (!distDir) return next();
      express.static(distDir, { index: 'index.html' })(req, res, next);
    });

    if (fs.existsSync(publicDir)) {
      app.use(express.static(publicDir));
    }

    app.use(async (req: Request, res: Response, next: NextFunction) => {
      if (req.method !== 'GET' && req.method !== 'HEAD') return next();
      if (req.path.startsWith('/api/') || req.path.startsWith('/uploads/')) return next();
      const distDir = await ensureDistBuilt();
      const indexPath = distDir ? path.join(distDir, 'index.html') : '';
      if (!indexPath || !fs.existsSync(indexPath)) {
        res.status(503).type('text/plain').send('Build do aplicativo indisponível. Execute npm run build.');
        return;
      }
      res.sendFile(indexPath);
    });
  }

  const rawPort = process.env.PORT;
  const listenTarget =
    rawPort && !/^\d+$/.test(String(rawPort).trim())
      ? String(rawPort).trim()
      : PORT;

  if (typeof listenTarget === 'string') {
    app.listen(listenTarget, () => {
      console.log(`ZUNET server rodando em socket ${listenTarget} (${IS_PROD ? 'prod' : 'dev'})`);
    });
  } else {
    app.listen(listenTarget, HOST, () => {
      console.log(`ZUNET server rodando em http://${HOST}:${listenTarget} (${IS_PROD ? 'prod' : 'dev'})`);
    });
  }
}

void createServer();
