import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth, type DecodedIdToken } from 'firebase-admin/auth';
import multer from 'multer';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const IS_PROD = process.env.NODE_ENV === 'production';
const PORT = Number(process.env.PORT) || 3000;
const HOST = '0.0.0.0';

const DATA_DIR = path.resolve(__dirname, 'data');
const BACKUPS_DIR = path.resolve(DATA_DIR, 'backups');
const UPLOADS_DIR = path.resolve(DATA_DIR, 'uploads', 'banners');
const UPLOADS_PRODUCTS_DIR = path.resolve(DATA_DIR, 'uploads', 'products');
const UPLOADS_STORIES_DIR = path.resolve(DATA_DIR, 'uploads', 'stories');
const UPLOADS_LOGOS_DIR = path.resolve(DATA_DIR, 'uploads', 'store-logos');
const DB_PATH = path.resolve(DATA_DIR, 'zunet.db');

fs.mkdirSync(BACKUPS_DIR, { recursive: true });
fs.mkdirSync(UPLOADS_DIR, { recursive: true });
fs.mkdirSync(UPLOADS_PRODUCTS_DIR, { recursive: true });
fs.mkdirSync(UPLOADS_STORIES_DIR, { recursive: true });
fs.mkdirSync(UPLOADS_LOGOS_DIR, { recursive: true });

// =====================================================================
// Firebase Admin SDK (ID Token Verification — Starter-Tier Safe, No IAM)
// =====================================================================
function loadFirebaseProjectId(): string {
  const fromEnv = (process.env.FIREBASE_PROJECT_ID || process.env.GOOGLE_CLOUD_PROJECT || '').trim();
  if (fromEnv) return fromEnv;
  try {
    const configPath = path.resolve(__dirname, 'firebase-applet-config.json');
    if (fs.existsSync(configPath)) {
      const parsed = JSON.parse(fs.readFileSync(configPath, 'utf-8')) as { projectId?: unknown };
      if (typeof parsed.projectId === 'string' && parsed.projectId.trim()) {
        return parsed.projectId.trim();
      }
    }
  } catch (err) {
    console.error('[Firebase Admin] Erro ao ler firebase-applet-config.json:', err);
  }
  return '';
}

const FIREBASE_PROJECT_ID = loadFirebaseProjectId();
const firebaseAdminApp = FIREBASE_PROJECT_ID
  ? getApps().length
    ? getApp()
    : initializeApp({ projectId: FIREBASE_PROJECT_ID })
  : null;

async function verifyFirebaseIdToken(token: string): Promise<DecodedIdToken | null> {
  if (!firebaseAdminApp || !token || token.split('.').length !== 3) return null;
  try {
    // verifyIdToken without checkRevoked works purely via Google public JWKS (no IAM required)
    return await getAuth(firebaseAdminApp).verifyIdToken(token);
  } catch {
    return null;
  }
}

// =====================================================================
// SQLite Database (Persistent Storage)
// =====================================================================
const db = new DatabaseSync(DB_PATH);
db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');
db.exec('PRAGMA busy_timeout = 5000;');
db.exec('PRAGMA synchronous = NORMAL;');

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

  CREATE TABLE IF NOT EXISTS demo_access_credentials (
    id INTEGER PRIMARY KEY CHECK (id = 1),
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

  CREATE TABLE IF NOT EXISTS store_products (
    id TEXT PRIMARY KEY,
    store_id TEXT NOT NULL,
    name TEXT NOT NULL,
    category TEXT NOT NULL DEFAULT 'Acessório',
    specs TEXT NOT NULL DEFAULT '',
    description TEXT NOT NULL DEFAULT '',
    condition TEXT NOT NULL DEFAULT 'Novo' CHECK (condition IN ('Novo', 'Lacrado', 'Seminovo')),
    price REAL NOT NULL CHECK (price > 0),
    warranty_label TEXT NOT NULL DEFAULT '90 dias de garantia',
    short_warranty TEXT NOT NULL DEFAULT '90d garantia',
    battery_health INTEGER,
    image_url TEXT NOT NULL DEFAULT '',
    stock_quantity INTEGER NOT NULL DEFAULT 1 CHECK (stock_quantity >= 0),
    in_stock INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_store_products_store_id ON store_products(store_id);

  CREATE TABLE IF NOT EXISTS store_product_categories (
    id TEXT PRIMARY KEY,
    store_id TEXT NOT NULL,
    name TEXT NOT NULL,
    created_at TEXT NOT NULL,
    UNIQUE(store_id, name)
  );

  CREATE TABLE IF NOT EXISTS store_clients (
    id TEXT PRIMARY KEY,
    store_id TEXT NOT NULL,
    name TEXT NOT NULL,
    whatsapp TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    UNIQUE(store_id, whatsapp)
  );

  CREATE TABLE IF NOT EXISTS order_tracking (
    order_id TEXT PRIMARY KEY,
    order_code TEXT NOT NULL UNIQUE,
    store_id TEXT NOT NULL,
    store_name TEXT NOT NULL,
    store_whatsapp TEXT NOT NULL DEFAULT '',
    client_name TEXT NOT NULL,
    client_phone TEXT NOT NULL DEFAULT '',
    cliente_id TEXT,
    service_name TEXT NOT NULL,
    device_model TEXT NOT NULL,
    delivery_mode TEXT NOT NULL DEFAULT 'retirada',
    estimated_delivery_label TEXT NOT NULL DEFAULT '',
    total REAL NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'recebido',
    status_history_json TEXT NOT NULL DEFAULT '[]',
    pin TEXT UNIQUE,
    pin_expira_em TEXT,
    failed_attempts INTEGER NOT NULL DEFAULT 0,
    last_whatsapp_stage TEXT,
    last_whatsapp_sent_at TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_order_tracking_code ON order_tracking(order_code);

  CREATE TABLE IF NOT EXISTS operational_admins (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    salt TEXT NOT NULL,
    permissions_json TEXT NOT NULL,
    active INTEGER NOT NULL DEFAULT 1,
    created_by TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS managed_stores (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    owner_name TEXT NOT NULL,
    owner_email TEXT NOT NULL,
    owner_password_hash TEXT NOT NULL DEFAULT '',
    owner_salt TEXT NOT NULL DEFAULT '',
    document TEXT NOT NULL DEFAULT '',
    whatsapp TEXT NOT NULL DEFAULT '',
    address TEXT NOT NULL DEFAULT '',
    neighborhood TEXT NOT NULL DEFAULT 'Centro',
    city TEXT NOT NULL DEFAULT 'Balsas - MA',
    category_label TEXT NOT NULL DEFAULT 'Smartphones e Assistência',
    plan TEXT NOT NULL DEFAULT 'gratis' CHECK (plan IN ('gratis', 'destaque', 'profissional', 'business')),
    status TEXT NOT NULL DEFAULT 'em_analise' CHECK (status IN ('ativa', 'em_analise', 'pausada', 'recusada')),
    verified INTEGER NOT NULL DEFAULT 0,
    docs_verified INTEGER NOT NULL DEFAULT 0,
    created_by_role TEXT NOT NULL DEFAULT 'system',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS audit_logs (
    id TEXT PRIMARY KEY,
    actor_role TEXT NOT NULL,
    actor_email TEXT NOT NULL,
    action TEXT NOT NULL,
    target_type TEXT NOT NULL,
    target_id TEXT NOT NULL,
    details TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS reports_complaints (
    id TEXT PRIMARY KEY,
    target_type TEXT NOT NULL CHECK (target_type IN ('store', 'product', 'review')),
    target_id TEXT NOT NULL,
    target_name TEXT NOT NULL,
    reporter_name TEXT NOT NULL,
    reason TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'aberta' CHECK (status IN ('aberta', 'em_analise', 'resolvida', 'arquivada')),
    resolution_note TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS app_orders (
    id TEXT PRIMARY KEY,
    code TEXT NOT NULL,
    client_id TEXT NOT NULL,
    client_name TEXT NOT NULL,
    client_phone TEXT NOT NULL DEFAULT '',
    store_id TEXT NOT NULL,
    store_name TEXT NOT NULL,
    service_id TEXT NOT NULL DEFAULT 'orcamento',
    service_name TEXT NOT NULL,
    device_model TEXT NOT NULL DEFAULT 'Smartphone',
    delivery_mode TEXT NOT NULL DEFAULT 'retirada',
    delivery_address TEXT,
    payment_method TEXT NOT NULL DEFAULT 'A combinar',
    status TEXT NOT NULL DEFAULT 'recebido',
    total REAL NOT NULL DEFAULT 0,
    estimated_time TEXT NOT NULL DEFAULT '30–45 min',
    estimated_delivery_label TEXT NOT NULL DEFAULT 'Aguardando confirmação',
    warranty_days INTEGER NOT NULL DEFAULT 90,
    internal_notes TEXT NOT NULL DEFAULT '',
    quote_note TEXT,
    reviewed INTEGER NOT NULL DEFAULT 0,
    status_history_json TEXT NOT NULL DEFAULT '[]',
    tracking_pin TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_app_orders_store_created
    ON app_orders (store_id, created_at DESC);

  CREATE TABLE IF NOT EXISTS app_support_tickets (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL DEFAULT 'guest',
    user_name TEXT NOT NULL,
    user_role TEXT NOT NULL DEFAULT 'cliente',
    subject TEXT NOT NULL,
    message TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'aberto' CHECK (status IN ('aberto', 'resolvido')),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS client_accounts (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    phone TEXT NOT NULL DEFAULT '',
    neighborhood TEXT NOT NULL DEFAULT '',
    city_id TEXT NOT NULL DEFAULT 'city-balsas-ma',
    password_hash TEXT NOT NULL,
    salt TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS store_stories (
    id TEXT PRIMARY KEY,
    store_id TEXT NOT NULL,
    owner_id TEXT NOT NULL DEFAULT '',
    store_name TEXT NOT NULL,
    media_type TEXT NOT NULL CHECK (media_type IN ('image', 'video')),
    media_url TEXT NOT NULL,
    content_category TEXT NOT NULL DEFAULT 'promocao' CHECK (content_category IN ('celular', 'acessorio', 'promocao', 'servico', 'oferta')),
    title TEXT NOT NULL,
    caption TEXT NOT NULL DEFAULT '',
    price REAL,
    cta_label TEXT NOT NULL DEFAULT 'Ver loja',
    views_count INTEGER NOT NULL DEFAULT 0 CHECK (views_count >= 0),
    active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL,
    expires_at TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_store_stories_store_exp
    ON store_stories (store_id, expires_at DESC);

  CREATE INDEX IF NOT EXISTS idx_store_stories_active_exp
    ON store_stories (active, expires_at DESC);

  CREATE TABLE IF NOT EXISTS story_views (
    story_id TEXT NOT NULL,
    viewer_key TEXT NOT NULL,
    store_id TEXT NOT NULL,
    viewed_at TEXT NOT NULL,
    PRIMARY KEY (story_id, viewer_key)
  );

  CREATE TABLE IF NOT EXISTS highlight_campaigns (
    id TEXT PRIMARY KEY,
    store_id TEXT NOT NULL,
    store_name TEXT NOT NULL,
    position INTEGER NOT NULL DEFAULT 1 CHECK (position >= 1 AND position <= 100),
    priority INTEGER NOT NULL DEFAULT 100 CHECK (priority >= 0 AND priority <= 1000),
    status TEXT NOT NULL DEFAULT 'ativa' CHECK (status IN ('ativa', 'pausada', 'encerrada')),
    starts_at TEXT NOT NULL,
    ends_at TEXT NOT NULL,
    period_days INTEGER NOT NULL DEFAULT 7 CHECK (period_days >= 1 AND period_days <= 365),
    price REAL NOT NULL DEFAULT 0 CHECK (price >= 0),
    payment_status TEXT NOT NULL DEFAULT 'pendente' CHECK (payment_status IN ('pendente', 'pago', 'isento', 'cancelado')),
    payment_amount REAL NOT NULL DEFAULT 0 CHECK (payment_amount >= 0),
    payment_method TEXT NOT NULL DEFAULT '',
    paid_at TEXT,
    notes TEXT NOT NULL DEFAULT '',
    created_by TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_highlight_campaigns_status_pos
    ON highlight_campaigns (status, position ASC, priority DESC);

  CREATE INDEX IF NOT EXISTS idx_highlight_campaigns_store
    ON highlight_campaigns (store_id, status);

  CREATE TABLE IF NOT EXISTS highlight_pricing (
    id TEXT PRIMARY KEY,
    label TEXT NOT NULL,
    position_min INTEGER NOT NULL CHECK (position_min >= 1),
    position_max INTEGER NOT NULL CHECK (position_max >= position_min),
    period_days INTEGER NOT NULL CHECK (period_days >= 1 AND period_days <= 365),
    price REAL NOT NULL CHECK (price >= 0),
    active INTEGER NOT NULL DEFAULT 1,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS store_coupon_wallets (
    store_id TEXT PRIMARY KEY,
    balance INTEGER NOT NULL DEFAULT 0 CHECK (balance >= 0),
    total_purchased INTEGER NOT NULL DEFAULT 0 CHECK (total_purchased >= 0),
    total_spent REAL NOT NULL DEFAULT 0 CHECK (total_spent >= 0),
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS store_coupon_purchases (
    id TEXT PRIMARY KEY,
    store_id TEXT NOT NULL,
    actor_role TEXT NOT NULL,
    actor_email TEXT NOT NULL,
    idempotency_key TEXT NOT NULL UNIQUE,
    qty_1 INTEGER NOT NULL DEFAULT 0 CHECK (qty_1 >= 0 AND qty_1 <= 50),
    qty_2 INTEGER NOT NULL DEFAULT 0 CHECK (qty_2 >= 0 AND qty_2 <= 50),
    qty_3 INTEGER NOT NULL DEFAULT 0 CHECK (qty_3 >= 0 AND qty_3 <= 50),
    total_coupons INTEGER NOT NULL CHECK (total_coupons >= 1),
    total_price REAL NOT NULL CHECK (total_price > 0),
    total_savings REAL NOT NULL DEFAULT 0 CHECK (total_savings >= 0),
    payment_method TEXT NOT NULL DEFAULT 'Pix',
    status TEXT NOT NULL DEFAULT 'confirmado' CHECK (status IN ('confirmado', 'estornado')),
    created_at TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_store_coupon_purchases_store_date
    ON store_coupon_purchases (store_id, created_at DESC);
`);

(function ensureManagedStoreExtraColumns() {
  const cols = db.prepare('PRAGMA table_info(managed_stores)').all() as Array<{ name: string }>;
  const existing = new Set(cols.map((c) => c.name));
  const additions: Array<[string, string]> = [
    ['logo_url', "TEXT NOT NULL DEFAULT ''"],
    ['eta_text', "TEXT NOT NULL DEFAULT '30–45 min'"],
    ['free_delivery', 'INTEGER NOT NULL DEFAULT 0'],
    ['is_open', 'INTEGER NOT NULL DEFAULT 1'],
  ];
  for (const [col, def] of additions) {
    if (!existing.has(col)) {
      db.exec(`ALTER TABLE managed_stores ADD COLUMN ${col} ${def}`);
    }
  }
})();

(function seedDefaultHighlightPricing() {
  const countRow = db.prepare('SELECT COUNT(*) as total FROM highlight_pricing').get() as { total: number };
  if (countRow && countRow.total > 0) return;
  const now = new Date().toISOString();
  const insert = db.prepare(`
    INSERT OR IGNORE INTO highlight_pricing (id, label, position_min, position_max, period_days, price, active, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, 1, ?)
  `);
  const defaults = [
    ['tier-pos1-7d', '1ª Posição • 7 dias', 1, 1, 7, 149.9],
    ['tier-pos1-30d', '1ª Posição • 30 dias', 1, 1, 30, 499.9],
    ['tier-pos2-3-7d', '2ª e 3ª Posições • 7 dias', 2, 3, 7, 99.9],
    ['tier-pos2-3-30d', '2ª e 3ª Posições • 30 dias', 2, 3, 30, 329.9],
    ['tier-pos4plus-7d', 'Demais posições (4ª+) • 7 dias', 4, 20, 7, 69.9],
  ] as const;
  for (const [id, label, pMin, pMax, days, price] of defaults) {
    insert.run(id, label, pMin, pMax, days, price, now);
  }
})();

interface AdminPermissions {
  canManageStores: boolean;
  canVerifyDocs: boolean;
  canApproveStores: boolean;
  canManageProducts: boolean;
  canManageServices: boolean;
  canManageCategories: boolean;
  canManageSupport: boolean;
  canViewReports: boolean;
}

const DEFAULT_ADMIN_PERMISSIONS: AdminPermissions = {
  canManageStores: true,
  canVerifyDocs: true,
  canApproveStores: false,
  canManageProducts: true,
  canManageServices: true,
  canManageCategories: true,
  canManageSupport: true,
  canViewReports: true,
};

function sanitizeAdminPermissions(raw: unknown): AdminPermissions {
  const src = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  return {
    canManageStores: Boolean(src.canManageStores ?? DEFAULT_ADMIN_PERMISSIONS.canManageStores),
    canVerifyDocs: Boolean(src.canVerifyDocs ?? DEFAULT_ADMIN_PERMISSIONS.canVerifyDocs),
    canApproveStores: Boolean(src.canApproveStores ?? DEFAULT_ADMIN_PERMISSIONS.canApproveStores),
    canManageProducts: Boolean(src.canManageProducts ?? DEFAULT_ADMIN_PERMISSIONS.canManageProducts),
    canManageServices: Boolean(src.canManageServices ?? DEFAULT_ADMIN_PERMISSIONS.canManageServices),
    canManageCategories: Boolean(src.canManageCategories ?? DEFAULT_ADMIN_PERMISSIONS.canManageCategories),
    canManageSupport: Boolean(src.canManageSupport ?? DEFAULT_ADMIN_PERMISSIONS.canManageSupport),
    canViewReports: Boolean(src.canViewReports ?? DEFAULT_ADMIN_PERMISSIONS.canViewReports),
  };
}

function parseAdminPermissions(json: string): AdminPermissions {
  try {
    return sanitizeAdminPermissions(JSON.parse(json));
  } catch {
    return { ...DEFAULT_ADMIN_PERMISSIONS };
  }
}

interface OperationalAdminRow {
  id: string;
  name: string;
  email: string;
  password_hash: string;
  salt: string;
  permissions_json: string;
  active: number;
  created_by: string;
  created_at: string;
  updated_at: string;
}

interface ManagedStoreRow {
  id: string;
  name: string;
  owner_name: string;
  owner_email: string;
  owner_password_hash: string;
  owner_salt: string;
  document: string;
  whatsapp: string;
  address: string;
  neighborhood: string;
  city: string;
  category_label: string;
  plan: 'gratis' | 'destaque' | 'profissional' | 'business';
  status: 'ativa' | 'em_analise' | 'pausada' | 'recusada';
  verified: number;
  docs_verified: number;
  logo_url?: string;
  eta_text?: string;
  free_delivery?: number;
  is_open?: number;
  created_by_role: string;
  created_at: string;
  updated_at: string;
}

function recordAuditLog(params: {
  actorRole: 'master_admin' | 'operational_admin' | 'store_owner' | 'client' | 'system';
  actorEmail: string;
  action: string;
  targetType: string;
  targetId: string;
  details?: string;
}) {
  try {
    db.prepare(
      `INSERT INTO audit_logs (id, actor_role, actor_email, action, target_type, target_id, details, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      `log-${crypto.randomUUID()}`,
      params.actorRole,
      params.actorEmail.slice(0, 160),
      params.action.slice(0, 80),
      params.targetType.slice(0, 40),
      params.targetId.slice(0, 128),
      (params.details ?? '').slice(0, 400),
      new Date().toISOString()
    );
  } catch {
    // Non-blocking audit log write
  }
}

function seedManagedDemoStores() {
  const now = new Date().toISOString();
  const seeds = [
    {
      id: 'demo-store-1',
      name: 'iCenter Balsas',
      ownerName: 'Rafael Mendes',
      ownerEmail: 'loja.demo@zunet.com.br',
      document: '38.412.901/0001-44',
      whatsapp: '99984123301',
      address: 'Av. Lourival Lobão, 418 — Centro',
      neighborhood: 'Centro',
      city: 'Balsas - MA',
      categoryLabel: 'iPhone & Assistência Express',
      plan: 'business',
      status: 'ativa',
      verified: 1,
      docsVerified: 1,
    },
    {
      id: 'demo-store-2',
      name: 'TechFix Express',
      ownerName: 'Camila Ferreira',
      ownerEmail: 'techfix.demo@zunet.com.br',
      document: '42.819.305/0001-19',
      whatsapp: '99981204418',
      address: 'Rua Coelho Neto, 210 — Centro',
      neighborhood: 'Centro',
      city: 'Balsas - MA',
      categoryLabel: 'Reparo em 1 hora · Todas as marcas',
      plan: 'profissional',
      status: 'ativa',
      verified: 1,
      docsVerified: 1,
    },
    {
      id: 'demo-store-3',
      name: 'SmartCell Balsas',
      ownerName: 'Lucas Alencar',
      ownerEmail: 'smartcell.demo@zunet.com.br',
      document: '29.504.118/0001-72',
      whatsapp: '99988451902',
      address: 'Av. Contorno, 892 — Fátima',
      neighborhood: 'Fátima',
      city: 'Balsas - MA',
      categoryLabel: 'Samsung, Xiaomi & Acessórios',
      plan: 'destaque',
      status: 'ativa',
      verified: 1,
      docsVerified: 1,
    },
    {
      id: 'demo-store-4',
      name: 'Balsas Cell Lab',
      ownerName: 'Diego Costa',
      ownerEmail: 'celllab.demo@zunet.com.br',
      document: '51.209.614/0001-08',
      whatsapp: '99984907731',
      address: 'Rua das Flores, 54 — Potosi',
      neighborhood: 'Potosi',
      city: 'Balsas - MA',
      categoryLabel: 'Troca de tela e micro-soldagem',
      plan: 'gratis',
      status: 'ativa',
      verified: 0,
      docsVerified: 0,
    },
  ];

  const insertStmt = db.prepare(`
    INSERT OR IGNORE INTO managed_stores (
      id, name, owner_name, owner_email, owner_password_hash, owner_salt,
      document, whatsapp, address, neighborhood, city, category_label,
      plan, status, verified, docs_verified, created_by_role, created_at, updated_at
    ) VALUES (?, ?, ?, ?, '', '', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'system', ?, ?)
  `);
  for (const s of seeds) {
    insertStmt.run(
      s.id,
      s.name,
      s.ownerName,
      s.ownerEmail,
      s.document,
      s.whatsapp,
      s.address,
      s.neighborhood,
      s.city,
      s.categoryLabel,
      s.plan,
      s.status,
      s.verified,
      s.docsVerified,
      now,
      now
    );
  }
}

seedManagedDemoStores();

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

// Seed idempotente único do banner inicial ZUNET quando não houver banners cadastrados.
// Se o MASTER ADMIN editar, desativar ou excluir este banner depois, a decisão é preservada.
const initialBannerSeeded = db
  .prepare('SELECT value FROM app_meta WHERE key = ?')
  .get('zunet_initial_banner_seeded') as { value: string } | undefined;

if (!initialBannerSeeded) {
  const existingBannersCount = (
    db.prepare('SELECT COUNT(*) AS cnt FROM banners').get() as { cnt: number }
  ).cnt;

  if (existingBannersCount === 0) {
    const nowIso = new Date().toISOString();
    db.prepare(`
      INSERT INTO banners (id, title, subtitle, cta_text, link_url, image_url, active, position, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      'banner-zunet-inicial',
      'Tudo para o seu celular perto de você',
      '',
      'ZUNET • ACESSÓRIOS & PEÇAS',
      '#lojas',
      '',
      1,
      1,
      nowIso,
      nowIso
    );
  }

  db.prepare('INSERT OR REPLACE INTO app_meta (key, value) VALUES (?, ?)').run(
    'zunet_initial_banner_seeded',
    '1'
  );
}

db.prepare('INSERT OR REPLACE INTO app_meta (key, value) VALUES (?, ?)').run(
  'banners_seeded',
  '1'
);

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

function initRotationSettingsOnce() {
  const now = new Date().toISOString();
  db.prepare(`
    INSERT OR IGNORE INTO store_rotation_settings (id, premium_enabled, free_enabled, interval_seconds, updated_at)
    VALUES (1, 1, 1, 15, ?)
  `).run(now);
  db.prepare('INSERT OR REPLACE INTO app_meta (key, value) VALUES (?, ?)').run(
    'rotation_stores_seeded',
    '1'
  );
}

initRotationSettingsOnce();

// =====================================================================
// Store Products & Categories (SQLite Persistence)
// =====================================================================
const DEFAULT_PRODUCT_CATEGORIES = ['Celular', 'Fone', 'Carregador', 'Acessório'] as const;
const VALID_PRODUCT_CONDITIONS = new Set<'Novo' | 'Lacrado' | 'Seminovo'>([
  'Novo',
  'Lacrado',
  'Seminovo',
]);

interface StoreProductRow {
  id: string;
  store_id: string;
  name: string;
  category: string;
  specs: string;
  description: string;
  condition: 'Novo' | 'Lacrado' | 'Seminovo';
  price: number;
  warranty_label: string;
  short_warranty: string;
  battery_health: number | null;
  image_url: string;
  stock_quantity: number;
  in_stock: number;
  created_at: string;
  updated_at: string;
}

interface StoreProductDTO {
  id: string;
  storeId: string;
  name: string;
  category: string;
  specs: string;
  description: string;
  condition: 'Novo' | 'Lacrado' | 'Seminovo';
  price: number;
  warrantyLabel: string;
  shortWarranty: string;
  batteryHealth?: number;
  imageUrl?: string;
  stockQuantity: number;
  inStock: boolean;
  createdAt: string;
  updatedAt: string;
}

interface StoreCategoryRow {
  id: string;
  store_id: string;
  name: string;
  created_at: string;
}

interface StoreCategoryDTO {
  id: string;
  storeId: string;
  name: string;
  createdAt: string;
}

function deriveShortWarranty(label: string): string {
  const clean = label.trim();
  const daysMatch = clean.match(/(\d+)\s*dias?/i);
  if (daysMatch) return `${daysMatch[1]}d garantia`;
  const yearMatch = clean.match(/(\d+)\s*anos?/i);
  if (yearMatch) return `${yearMatch[1]} ano${yearMatch[1] === '1' ? '' : 's'} garantia`;
  return clean.slice(0, 24) || '90d garantia';
}

function mapStoreProductRow(row: StoreProductRow): StoreProductDTO {
  const stockQty = Math.max(0, Number(row.stock_quantity) || 0);
  const dto: StoreProductDTO = {
    id: row.id,
    storeId: row.store_id,
    name: row.name,
    category: row.category,
    specs: row.specs || row.description || '',
    description: row.description || row.specs || '',
    condition: VALID_PRODUCT_CONDITIONS.has(row.condition) ? row.condition : 'Novo',
    price: Number(row.price) || 0,
    warrantyLabel: row.warranty_label || '90 dias de garantia',
    shortWarranty: row.short_warranty || deriveShortWarranty(row.warranty_label || '90 dias de garantia'),
    stockQuantity: stockQty,
    inStock: row.in_stock === 1 && stockQty > 0,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
  if (row.battery_health !== null && row.battery_health !== undefined) {
    dto.batteryHealth = Number(row.battery_health);
  }
  if (row.image_url) {
    dto.imageUrl = row.image_url;
  }
  return dto;
}

function mapStoreCategoryRow(row: StoreCategoryRow): StoreCategoryDTO {
  return {
    id: row.id,
    storeId: row.store_id,
    name: row.name,
    createdAt: row.created_at,
  };
}

function listStoreProductsFromDb(storeId?: string, includeOutOfStock = true): StoreProductDTO[] {
  let rows: StoreProductRow[];
  if (storeId) {
    rows = (
      includeOutOfStock
        ? db
            .prepare('SELECT * FROM store_products WHERE store_id = ? ORDER BY created_at DESC, id ASC')
            .all(storeId)
        : db
            .prepare(
              'SELECT * FROM store_products WHERE store_id = ? AND in_stock = 1 AND stock_quantity > 0 ORDER BY created_at DESC, id ASC'
            )
            .all(storeId)
    ) as unknown as StoreProductRow[];
  } else {
    rows = (
      includeOutOfStock
        ? db.prepare('SELECT * FROM store_products ORDER BY created_at DESC, id ASC').all()
        : db
            .prepare(
              'SELECT * FROM store_products WHERE in_stock = 1 AND stock_quantity > 0 ORDER BY created_at DESC, id ASC'
            )
            .all()
    ) as unknown as StoreProductRow[];
  }
  return rows.map(mapStoreProductRow);
}

function listStoreCategoriesFromDb(storeId?: string): StoreCategoryDTO[] {
  const rows = (
    storeId
      ? db
          .prepare('SELECT * FROM store_product_categories WHERE store_id = ? ORDER BY name ASC')
          .all(storeId)
      : db.prepare('SELECT * FROM store_product_categories ORDER BY name ASC').all()
  ) as unknown as StoreCategoryRow[];
  return rows.map(mapStoreCategoryRow);
}

// Produtos iniciam vazios — somente produtos reais cadastrados pelas lojas são armazenados.
db.prepare('INSERT OR REPLACE INTO app_meta (key, value) VALUES (?, ?)').run(
  'store_products_seeded',
  '1'
);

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

function getEnvDemoPassword(): string | null {
  const val = process.env.DEMO_LOGIN_PASSWORD?.trim();
  return val && val.length > 0 ? val : null;
}

function getStoredDemoCredential(): {
  password_hash: string;
  salt: string;
} | null {
  const row = db
    .prepare('SELECT password_hash, salt FROM demo_access_credentials WHERE id = 1')
    .get() as { password_hash: string; salt: string } | undefined;
  return row ?? null;
}

type DemoLoginRole = 'cliente' | 'lojista' | 'admin';
const DEMO_ALLOWED_ROLES = new Set<DemoLoginRole>(['cliente', 'lojista', 'admin']);
const DEMO_MAX_FAILED_ATTEMPTS = 5;
const DEMO_LOCKOUT_MS = 5 * 60 * 1000;
const demoLoginAttempts = new Map<string, { count: number; lockedUntil: number }>();

function getClientAttemptKey(req: Request): string {
  const forwarded = req.headers['x-forwarded-for'];
  const firstIp =
    typeof forwarded === 'string'
      ? forwarded.split(',')[0]?.trim()
      : Array.isArray(forwarded)
      ? forwarded[0]?.trim()
      : '';
  return firstIp || req.ip || 'unknown';
}

function checkDemoRateLimit(req: Request): { blocked: boolean; retryAfterSec: number } {
  const key = getClientAttemptKey(req);
  const entry = demoLoginAttempts.get(key);
  const now = Date.now();
  if (!entry) return { blocked: false, retryAfterSec: 0 };
  if (entry.lockedUntil > now) {
    return {
      blocked: true,
      retryAfterSec: Math.max(1, Math.ceil((entry.lockedUntil - now) / 1000)),
    };
  }
  if (entry.lockedUntil > 0 && entry.lockedUntil <= now) {
    demoLoginAttempts.delete(key);
  }
  return { blocked: false, retryAfterSec: 0 };
}

function recordDemoFailedAttempt(req: Request): number {
  const key = getClientAttemptKey(req);
  const current = demoLoginAttempts.get(key) ?? { count: 0, lockedUntil: 0 };
  const nextCount = current.count + 1;
  const lockedUntil = nextCount >= DEMO_MAX_FAILED_ATTEMPTS ? Date.now() + DEMO_LOCKOUT_MS : 0;
  demoLoginAttempts.set(key, { count: nextCount, lockedUntil });
  return Math.max(0, DEMO_MAX_FAILED_ATTEMPTS - nextCount);
}

function clearDemoFailedAttempts(req: Request): void {
  demoLoginAttempts.delete(getClientAttemptKey(req));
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

interface UnifiedSessionPayload {
  sub: string;
  role: 'master_admin' | 'operational_admin' | 'store_owner';
  adminId?: string;
  storeId?: string;
  exp: number;
}

function signUnifiedToken(payload: Omit<UnifiedSessionPayload, 'exp'>): string {
  const full: UnifiedSessionPayload = {
    ...payload,
    exp: Date.now() + TOKEN_TTL_MS,
  };
  const encodedPayload = Buffer.from(JSON.stringify(full), 'utf8').toString('base64url');
  const signature = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encodedPayload)
    .digest('base64url');
  return `${encodedPayload}.${signature}`;
}

function signClientToken(userId: string, email: string): string {
  const full = {
    sub: email,
    uid: userId,
    role: 'cliente',
    exp: Date.now() + TOKEN_TTL_MS,
  };
  const encodedPayload = Buffer.from(JSON.stringify(full), 'utf8').toString('base64url');
  const signature = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encodedPayload)
    .digest('base64url');
  return `${encodedPayload}.${signature}`;
}

function verifyUnifiedToken(token: string): UnifiedSessionPayload | null {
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
    ) as Partial<UnifiedSessionPayload>;
    if (
      (parsed.role !== 'master_admin' &&
        parsed.role !== 'operational_admin' &&
        parsed.role !== 'store_owner') ||
      typeof parsed.sub !== 'string' ||
      typeof parsed.exp !== 'number' ||
      parsed.exp < Date.now()
    ) {
      return null;
    }
    return {
      sub: parsed.sub,
      role: parsed.role,
      adminId: typeof parsed.adminId === 'string' ? parsed.adminId : undefined,
      storeId: typeof parsed.storeId === 'string' ? parsed.storeId : undefined,
      exp: parsed.exp,
    };
  } catch {
    return null;
  }
}

function verifyMasterToken(token: string): SessionPayload | null {
  const parsed = verifyUnifiedToken(token);
  if (!parsed || parsed.role !== 'master_admin') return null;
  return {
    sub: parsed.sub,
    role: 'master_admin',
    exp: parsed.exp,
  };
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

interface ResolvedActor {
  role: 'master_admin' | 'operational_admin' | 'store_owner' | 'client';
  email: string;
  uid?: string;
  authProvider?: 'hmac' | 'firebase';
  adminId?: string;
  permissions?: AdminPermissions;
  storeId?: string;
}

type AuthenticatedRequest = Request & { authActor?: ResolvedActor };

function extractBearerToken(req: Request): string {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    return authHeader.slice('Bearer '.length).trim();
  }
  return '';
}

function resolveRequestActor(req: Request): ResolvedActor | null {
  const bearerToken = extractBearerToken(req);
  let token = bearerToken;
  let fromCookie = false;

  if (!token) {
    const cookies = parseCookies(req.headers.cookie);
    if (cookies[MASTER_COOKIE_NAME]) {
      token = cookies[MASTER_COOKIE_NAME];
      fromCookie = true;
    }
  }

  if (!token) return null;
  const payload = verifyUnifiedToken(token);
  if (!payload) return null;

  if (fromCookie) {
    const method = req.method.toUpperCase();
    const isMutation =
      method === 'POST' || method === 'PUT' || method === 'PATCH' || method === 'DELETE';
    if (isMutation && !hasValidCsrfProtection(req)) {
      return null;
    }
  }

  if (payload.role === 'master_admin') {
    return { role: 'master_admin', email: payload.sub, authProvider: 'hmac' };
  }

  if (payload.role === 'operational_admin' && payload.adminId) {
    const row = db
      .prepare('SELECT * FROM operational_admins WHERE id = ?')
      .get(payload.adminId) as unknown as OperationalAdminRow | undefined;
    if (!row || row.active !== 1) return null;
    return {
      role: 'operational_admin',
      email: row.email,
      authProvider: 'hmac',
      adminId: row.id,
      permissions: parseAdminPermissions(row.permissions_json),
    };
  }

  if (payload.role === 'store_owner' && payload.storeId) {
    return {
      role: 'store_owner',
      email: payload.sub,
      authProvider: 'hmac',
      storeId: payload.storeId,
    };
  }

  return null;
}

async function resolveRequestActorAsync(req: Request): Promise<ResolvedActor | null> {
  const cached = (req as AuthenticatedRequest).authActor;
  if (cached) return cached;

  const hmacActor = resolveRequestActor(req);
  if (hmacActor) {
    (req as AuthenticatedRequest).authActor = hmacActor;
    return hmacActor;
  }

  const bearerToken = extractBearerToken(req);
  if (!bearerToken) return null;

  const decoded = await verifyFirebaseIdToken(bearerToken);
  if (!decoded || !decoded.uid) return null;

  const email = typeof decoded.email === 'string' ? decoded.email.trim().toLowerCase() : '';
  const emailVerified = decoded.email_verified === true;

  if (email && emailVerified) {
    if (isAuthorizedMasterEmail(email)) {
      const actor: ResolvedActor = {
        role: 'master_admin',
        email,
        uid: decoded.uid,
        authProvider: 'firebase',
      };
      (req as AuthenticatedRequest).authActor = actor;
      return actor;
    }

    const adminRow = db
      .prepare('SELECT * FROM operational_admins WHERE lower(email) = lower(?) AND active = 1')
      .get(email) as unknown as OperationalAdminRow | undefined;
    if (adminRow) {
      const actor: ResolvedActor = {
        role: 'operational_admin',
        email: adminRow.email,
        uid: decoded.uid,
        authProvider: 'firebase',
        adminId: adminRow.id,
        permissions: parseAdminPermissions(adminRow.permissions_json),
      };
      (req as AuthenticatedRequest).authActor = actor;
      return actor;
    }

    const storeRow = db
      .prepare('SELECT id, owner_email FROM managed_stores WHERE lower(owner_email) = lower(?)')
      .get(email) as { id: string; owner_email: string } | undefined;
    if (storeRow) {
      const actor: ResolvedActor = {
        role: 'store_owner',
        email: storeRow.owner_email,
        uid: decoded.uid,
        authProvider: 'firebase',
        storeId: storeRow.id,
      };
      (req as AuthenticatedRequest).authActor = actor;
      return actor;
    }
  }

  const clientActor: ResolvedActor = {
    role: 'client',
    email: email || `${decoded.uid}@firebase.user`,
    uid: decoded.uid,
    authProvider: 'firebase',
  };
  (req as AuthenticatedRequest).authActor = clientActor;
  return clientActor;
}

async function requireMasterAdmin(req: Request, res: Response, next: NextFunction) {
  const bearerToken = extractBearerToken(req);
  if (bearerToken) {
    const payload = verifyMasterToken(bearerToken);
    if (payload && payload.role === 'master_admin') {
      (req as AuthenticatedRequest).authActor = {
        role: 'master_admin',
        email: payload.sub,
        authProvider: 'hmac',
      };
      next();
      return;
    }

    const actor = await resolveRequestActorAsync(req);
    if (actor?.role === 'master_admin') {
      next();
      return;
    }
    if (actor) {
      res.status(403).json({
        error: 'Acesso negado. Permissão exclusiva de MASTER ADMIN.',
      });
      return;
    }
    res.status(401).json({
      error: 'Token de autenticação inválido ou expirado.',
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
      (req as AuthenticatedRequest).authActor = {
        role: 'master_admin',
        email: payload.sub,
        authProvider: 'hmac',
      };
      next();
      return;
    }
  }

  res.status(401).json({
    error: 'Autenticação MASTER ADMIN obrigatória.',
  });
}

async function authorizeAdminOrMasterAsync(
  req: Request,
  res: Response,
  requiredPermission?: keyof AdminPermissions
): Promise<ResolvedActor | null> {
  const actor = await resolveRequestActorAsync(req);
  if (!actor) {
    res.status(401).json({ error: 'Autenticação administrativa obrigatória.' });
    return null;
  }
  if (actor.role === 'master_admin') return actor;
  if (actor.role === 'operational_admin') {
    if (requiredPermission && !actor.permissions?.[requiredPermission]) {
      res.status(403).json({
        error: 'Seu perfil ADMIN não possui permissão concedida pelo MASTER para esta ação.',
      });
      return null;
    }
    return actor;
  }
  res.status(403).json({
    error: 'Acesso negado. Permissão administrativa obrigatória.',
  });
  return null;
}

async function authorizeStoreMutationAsync(
  req: Request,
  res: Response,
  targetStoreId: string
): Promise<ResolvedActor | null> {
  const actor = await resolveRequestActorAsync(req);
  if (!actor) {
    res.status(401).json({ error: 'Autenticação obrigatória para alterar dados da loja.' });
    return null;
  }
  if (actor.role === 'master_admin') return actor;
  if (actor.role === 'operational_admin') {
    if (!actor.permissions?.canManageProducts && !actor.permissions?.canManageStores) {
      res.status(403).json({
        error: 'Permissão insuficiente no painel ADMIN para alterar catálogo de loja.',
      });
      return null;
    }
    return actor;
  }
  if (actor.role === 'store_owner') {
    if (!actor.storeId || actor.storeId !== targetStoreId) {
      res.status(403).json({
        error: 'Acesso negado. Cada loja pode administrar exclusivamente seus próprios dados.',
      });
      return null;
    }
    const managed = db
      .prepare('SELECT status FROM managed_stores WHERE id = ?')
      .get(targetStoreId) as { status?: string } | undefined;
    if (managed && managed.status !== 'ativa') {
      res.status(403).json({
        error:
          managed.status === 'pausada'
            ? 'Loja suspensa pela administração. Operações bloqueadas até reativação.'
            : managed.status === 'recusada'
            ? 'Cadastro da loja recusado. Operações bloqueadas.'
            : 'Loja aguardando aprovação para realizar alterações.',
      });
      return null;
    }
    return actor;
  }
  res.status(403).json({ error: 'Acesso negado. Apenas lojistas autorizados ou administradores podem realizar esta operação.' });
  return null;
}

function getActiveManagedStoreIds(): Set<string> | null {
  const rows = db
    .prepare('SELECT id, status FROM managed_stores')
    .all() as Array<{ id: string; status: string }>;
  if (rows.length === 0) return null;
  const inactive = new Set<string>();
  for (const r of rows) {
    if (r.status !== 'ativa') inactive.add(r.id);
  }
  return inactive;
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

function saveUploadedProductImage(file: Express.Multer.File): string {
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

function deleteLocalProductImage(imageUrl: string) {
  if (!imageUrl || !imageUrl.startsWith('/uploads/products/')) return;
  const filename = imageUrl.slice('/uploads/products/'.length);
  if (!/^[a-zA-Z0-9._-]+$/.test(filename)) return;
  const targetPath = path.resolve(UPLOADS_PRODUCTS_DIR, filename);
  if (!targetPath.startsWith(UPLOADS_PRODUCTS_DIR + path.sep)) return;
  try {
    if (fs.existsSync(targetPath)) {
      fs.unlinkSync(targetPath);
    }
  } catch {
    // Ignore file cleanup errors
  }
}

function saveUploadedStoreLogo(file: Express.Multer.File): string {
  const ext = detectImageExtension(file.buffer, file.mimetype);
  if (!ext) {
    throw new Error('Formato de imagem inválido. Envie apenas PNG, JPG ou WebP.');
  }
  const filename = `logo-${crypto.randomUUID()}.${ext}`;
  const destination = path.resolve(UPLOADS_LOGOS_DIR, filename);
  if (!destination.startsWith(UPLOADS_LOGOS_DIR + path.sep)) {
    throw new Error('Caminho de arquivo inválido.');
  }
  fs.writeFileSync(destination, file.buffer);
  return `/uploads/store-logos/${filename}`;
}

function deleteLocalStoreLogo(logoUrl: string) {
  if (!logoUrl || !logoUrl.startsWith('/uploads/store-logos/')) return;
  const filename = logoUrl.slice('/uploads/store-logos/'.length);
  if (!/^[a-zA-Z0-9._-]+$/.test(filename)) return;
  const targetPath = path.resolve(UPLOADS_LOGOS_DIR, filename);
  if (!targetPath.startsWith(UPLOADS_LOGOS_DIR + path.sep)) return;
  try {
    if (fs.existsSync(targetPath)) {
      fs.unlinkSync(targetPath);
    }
  } catch {
    // Ignore file cleanup errors
  }
}

const MAX_STORY_UPLOAD_BYTES = 20 * 1024 * 1024; // 20 MB (fotos e vídeos curtos)
const storyUpload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_STORY_UPLOAD_BYTES,
    files: 1,
  },
});

function detectStoryMedia(
  buffer: Buffer,
  mimetype: string
): { mediaType: 'image' | 'video'; ext: 'png' | 'jpg' | 'webp' | 'mp4' | 'mov' | 'webm' } | null {
  const imageExt = detectImageExtension(buffer, mimetype);
  if (imageExt) {
    return { mediaType: 'image', ext: imageExt };
  }

  if (buffer.length < 12) return null;

  // MP4 / MOV ISO Base Media File Format: bytes 4..7 == 'ftyp'
  const isIsoBmff = buffer.subarray(4, 8).toString('ascii') === 'ftyp';
  if (
    isIsoBmff &&
    (mimetype === 'video/mp4' ||
      mimetype === 'video/quicktime' ||
      mimetype === 'video/x-m4v' ||
      mimetype === 'application/octet-stream')
  ) {
    const brand = buffer.subarray(8, 12).toString('ascii');
    return { mediaType: 'video', ext: brand === 'qt  ' ? 'mov' : 'mp4' };
  }

  // WebM / EBML magic bytes: 1A 45 DF A3
  const isWebm =
    buffer[0] === 0x1a &&
    buffer[1] === 0x45 &&
    buffer[2] === 0xdf &&
    buffer[3] === 0xa3;
  if (isWebm && (mimetype === 'video/webm' || mimetype === 'application/octet-stream')) {
    return { mediaType: 'video', ext: 'webm' };
  }

  return null;
}

function saveUploadedStoryMedia(file: Express.Multer.File): {
  mediaType: 'image' | 'video';
  mediaUrl: string;
} {
  const detected = detectStoryMedia(file.buffer, file.mimetype);
  if (!detected) {
    throw new Error('Formato de mídia inválido. Envie foto (PNG, JPG, WebP) ou vídeo (MP4, MOV, WebM).');
  }
  const filename = `story-${crypto.randomUUID()}.${detected.ext}`;
  const destination = path.resolve(UPLOADS_STORIES_DIR, filename);
  if (!destination.startsWith(UPLOADS_STORIES_DIR + path.sep)) {
    throw new Error('Caminho de arquivo inválido.');
  }
  fs.writeFileSync(destination, file.buffer);
  return {
    mediaType: detected.mediaType,
    mediaUrl: `/uploads/stories/${filename}`,
  };
}

function deleteLocalStoryMedia(mediaUrl: string) {
  if (!mediaUrl || !mediaUrl.startsWith('/uploads/stories/')) return;
  const filename = mediaUrl.slice('/uploads/stories/'.length);
  if (!/^[a-zA-Z0-9._-]+$/.test(filename)) return;
  const targetPath = path.resolve(UPLOADS_STORIES_DIR, filename);
  if (!targetPath.startsWith(UPLOADS_STORIES_DIR + path.sep)) return;
  try {
    if (fs.existsSync(targetPath)) {
      fs.unlinkSync(targetPath);
    }
  } catch {
    // Ignore file cleanup errors
  }
}

function handleStoryMulterUpload(req: Request, res: Response, next: NextFunction) {
  const ct = String(req.headers['content-type'] || '').toLowerCase();
  if (!ct.includes('multipart/form-data')) {
    next();
    return;
  }
  storyUpload.single('media')(req, res, (err: unknown) => {
    if (!err) {
      next();
      return;
    }
    if (err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE') {
      res.status(400).json({ error: 'O arquivo do Story deve ter no máximo 20 MB.' });
      return;
    }
    res.status(400).json({
      error: err instanceof Error ? err.message : 'Falha ao processar mídia do Story.',
    });
  });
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
// =====================================================================
// Safe Idempotent Migration from Legacy JSON Store (if present)
// 1. Backup  2. Validate  3. Idempotent Transaction  4. Count Check  5. Rollback on error
// Never deletes or overwrites legacy JSON or existing SQLite records.
// =====================================================================
function migrateLegacyJsonStoreIfPresent(): void {
  const candidates = ['kora-store.json', 'zunet-store.json'];
  for (const fileName of candidates) {
    const filePath = path.resolve(DATA_DIR, fileName);
    if (!fs.existsSync(filePath)) continue;

    const metaKey = `legacy_json_migrated:${fileName}`;
    const already = db.prepare('SELECT value FROM app_meta WHERE key = ?').get(metaKey) as
      | { value?: string }
      | undefined;
    if (already?.value) continue;

    try {
      const rawText = fs.readFileSync(filePath, 'utf-8');
      const parsed = JSON.parse(rawText) as Record<string, unknown>;
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        console.error(`[Migration] Arquivo legado ${fileName} com estrutura inválida. Abortando migração.`);
        continue;
      }

      const stamp = new Date().toISOString().replace(/[:.]/g, '-');
      const backupPath = path.resolve(BACKUPS_DIR, `${fileName}.${stamp}.bak.json`);
      fs.copyFileSync(filePath, backupPath);

      const storesArr = Array.isArray(parsed.managed_stores) ? parsed.managed_stores : [];
      const productsArr = Array.isArray(parsed.store_products) ? parsed.store_products : [];
      const categoriesArr = Array.isArray(parsed.store_product_categories)
        ? parsed.store_product_categories
        : [];
      const ordersArr = Array.isArray(parsed.app_orders) ? parsed.app_orders : [];
      const now = new Date().toISOString();

      let migratedStores = 0;
      let migratedProducts = 0;
      let migratedCategories = 0;
      let migratedOrders = 0;

      db.exec('BEGIN IMMEDIATE');
      try {
        const insertStore = db.prepare(`
          INSERT OR IGNORE INTO managed_stores (
            id, name, owner_name, owner_email, owner_password_hash, owner_salt,
            document, whatsapp, address, neighborhood, city, category_label,
            plan, status, verified, docs_verified, created_by_role, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `);
        for (const item of storesArr) {
          const r = item as Record<string, unknown>;
          if (typeof r.id !== 'string' || typeof r.name !== 'string') continue;
          const res = insertStore.run(
            r.id,
            r.name,
            String(r.owner_name ?? 'Responsável'),
            String(r.owner_email ?? ''),
            String(r.owner_password_hash ?? ''),
            String(r.owner_salt ?? ''),
            String(r.document ?? ''),
            String(r.whatsapp ?? ''),
            String(r.address ?? ''),
            String(r.neighborhood ?? 'Centro'),
            String(r.city ?? 'Balsas - MA'),
            String(r.category_label ?? 'Smartphones e Assistência'),
            String(r.plan ?? 'gratis'),
            String(r.status ?? 'ativa'),
            Number(r.verified ?? 0),
            Number(r.docs_verified ?? 0),
            String(r.created_by_role ?? 'legacy_migration'),
            String(r.created_at ?? now),
            String(r.updated_at ?? now)
          );
          if (res.changes > 0) migratedStores += 1;
        }

        const insertCat = db.prepare(`
          INSERT OR IGNORE INTO store_product_categories (id, store_id, name, created_at)
          VALUES (?, ?, ?, ?)
        `);
        for (const item of categoriesArr) {
          const r = item as Record<string, unknown>;
          if (typeof r.id !== 'string' || typeof r.store_id !== 'string' || typeof r.name !== 'string') continue;
          const res = insertCat.run(r.id, r.store_id, r.name, String(r.created_at ?? now));
          if (res.changes > 0) migratedCategories += 1;
        }

        const insertProduct = db.prepare(`
          INSERT OR IGNORE INTO store_products (
            id, store_id, name, category, specs, description, condition, price,
            warranty_label, short_warranty, battery_health, image_url, stock_quantity,
            in_stock, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `);
        for (const item of productsArr) {
          const r = item as Record<string, unknown>;
          const price = Number(r.price);
          if (typeof r.id !== 'string' || typeof r.store_id !== 'string' || typeof r.name !== 'string' || !Number.isFinite(price) || price <= 0) {
            continue;
          }
          const cond = r.condition === 'Lacrado' || r.condition === 'Seminovo' ? r.condition : 'Novo';
          const stockQty = Number.isInteger(Number(r.stock_quantity)) && Number(r.stock_quantity) >= 0 ? Number(r.stock_quantity) : 1;
          const res = insertProduct.run(
            r.id,
            r.store_id,
            r.name,
            String(r.category ?? 'Acessório'),
            String(r.specs ?? ''),
            String(r.description ?? ''),
            cond,
            price,
            String(r.warranty_label ?? '90 dias de garantia'),
            String(r.short_warranty ?? '90d garantia'),
            typeof r.battery_health === 'number' ? r.battery_health : null,
            String(r.image_url ?? ''),
            stockQty,
            Number(r.in_stock ?? (stockQty > 0 ? 1 : 0)),
            String(r.created_at ?? now),
            String(r.updated_at ?? now)
          );
          if (res.changes > 0) migratedProducts += 1;
        }

        const insertOrder = db.prepare(`
          INSERT OR IGNORE INTO app_orders (
            id, code, client_id, client_name, client_phone, store_id, store_name,
            service_id, service_name, device_model, delivery_mode, delivery_address,
            payment_method, status, total, estimated_time, estimated_delivery_label,
            warranty_days, internal_notes, quote_note, reviewed, status_history_json,
            tracking_pin, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `);
        for (const item of ordersArr) {
          const r = item as Record<string, unknown>;
          if (typeof r.id !== 'string' || typeof r.store_id !== 'string') continue;
          const res = insertOrder.run(
            r.id,
            String(r.code ?? '0000'),
            String(r.client_id ?? 'guest'),
            String(r.client_name ?? 'Cliente Kora'),
            String(r.client_phone ?? ''),
            r.store_id,
            String(r.store_name ?? 'Loja Kora'),
            String(r.service_id ?? 'orcamento'),
            String(r.service_name ?? 'Serviço'),
            String(r.device_model ?? 'Smartphone'),
            r.delivery_mode === 'entrega' ? 'entrega' : 'retirada',
            typeof r.delivery_address === 'string' ? r.delivery_address : null,
            String(r.payment_method ?? 'Pix'),
            String(r.status ?? 'recebido'),
            Number.isFinite(Number(r.total)) ? Math.max(0, Number(r.total)) : 0,
            String(r.estimated_time ?? '40 min'),
            String(r.estimated_delivery_label ?? 'Hoje'),
            Number.isFinite(Number(r.warranty_days)) ? Math.max(0, Number(r.warranty_days)) : 90,
            String(r.internal_notes ?? ''),
            typeof r.quote_note === 'string' ? r.quote_note : null,
            Number(r.reviewed ?? 0),
            String(r.status_history_json ?? '[]'),
            typeof r.tracking_pin === 'string' ? r.tracking_pin : null,
            String(r.created_at ?? now),
            String(r.updated_at ?? now)
          );
          if (res.changes > 0) migratedOrders += 1;
        }

        const summary = JSON.stringify({
          migratedAt: now,
          backupPath,
          counts: {
            stores: migratedStores,
            categories: migratedCategories,
            products: migratedProducts,
            orders: migratedOrders,
          },
        });
        db.prepare('INSERT OR REPLACE INTO app_meta (key, value) VALUES (?, ?)').run(metaKey, summary);
        db.exec('COMMIT');
        console.log(`[Migration] Migração idempotente de ${fileName} concluída. Backup preservado em ${backupPath}:`, summary);
      } catch (txErr) {
        try {
          db.exec('ROLLBACK');
        } catch {
          // ignore
        }
        console.error(`[Migration] Falha durante migração de ${fileName}. Rollback executado; backup intacto em ${backupPath}:`, txErr);
      }
    } catch (err) {
      console.error(`[Migration] Erro ao ler/validar ${fileName}. Arquivo preservado sem alterações:`, err);
    }
  }
}

async function createServer() {
  migrateLegacyJsonStoreIfPresent();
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

  // Serve uploaded store product images safely
  app.get('/uploads/products/:filename', (req: Request, res: Response) => {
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

  // Serve uploaded store Story photos and videos safely (with Range support via sendFile)
  app.get('/uploads/stories/:filename', (req: Request, res: Response) => {
    const filename = String(req.params.filename || '');
    if (!/^[a-zA-Z0-9._-]+$/.test(filename)) {
      res.status(400).json({ error: 'Nome de arquivo inválido.' });
      return;
    }
    const targetPath = path.resolve(UPLOADS_STORIES_DIR, filename);
    if (!targetPath.startsWith(UPLOADS_STORIES_DIR + path.sep) || !fs.existsSync(targetPath)) {
      res.status(404).json({ error: 'Mídia do Story não encontrada.' });
      return;
    }
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.sendFile(targetPath);
  });

  // Serve uploaded store logos safely
  app.get('/uploads/store-logos/:filename', (req: Request, res: Response) => {
    const filename = String(req.params.filename || '');
    if (!/^[a-zA-Z0-9._-]+$/.test(filename)) {
      res.status(400).json({ error: 'Nome de arquivo inválido.' });
      return;
    }
    const targetPath = path.resolve(UPLOADS_LOGOS_DIR, filename);
    if (!targetPath.startsWith(UPLOADS_LOGOS_DIR + path.sep) || !fs.existsSync(targetPath)) {
      res.status(404).json({ error: 'Logo da loja não encontrada.' });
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
        res.status(401).json({ error: 'Senha incorreta.' });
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
      res.status(401).json({ error: 'Senha incorreta.' });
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
    const authActor = (req as AuthenticatedRequest).authActor;
    let verifiedEmail =
      authActor?.email && isAuthorizedMasterEmail(authActor.email)
        ? authActor.email
        : PRIMARY_MASTER_ADMIN_EMAIL;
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
  // Auth Routes (Password-Protected Demo Login)
  // =====================================================================
  app.get('/api/auth/demo-status', (_req: Request, res: Response) => {
    const envPass = getEnvDemoPassword();
    if (envPass) {
      res.json({ setupRequired: false, source: 'env' });
      return;
    }
    const stored = getStoredDemoCredential();
    res.json({
      setupRequired: !stored,
      source: stored ? 'db' : 'unconfigured',
    });
  });

  app.post('/api/auth/demo-setup', (req: Request, res: Response) => {
    if (getEnvDemoPassword()) {
      res.status(409).json({
        error: 'A senha do modo Demo já está configurada nas variáveis de ambiente.',
      });
      return;
    }

    const rawRole = typeof req.body?.role === 'string' ? req.body.role.trim().toLowerCase() : 'cliente';
    const role: DemoLoginRole = DEMO_ALLOWED_ROLES.has(rawRole as DemoLoginRole)
      ? (rawRole as DemoLoginRole)
      : 'cliente';

    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    if (password.length < 6 || password.length > 128) {
      res.status(400).json({
        error: 'A senha do modo Demo deve ter entre 6 e 128 caracteres.',
      });
      return;
    }

    const salt = crypto.randomBytes(16).toString('hex');
    const hash = hashPasswordScrypt(password, salt);
    const now = new Date().toISOString();

    try {
      db.prepare(
        'INSERT INTO demo_access_credentials (id, password_hash, salt, created_at) VALUES (1, ?, ?, ?)'
      ).run(hash, salt, now);
    } catch {
      res.status(409).json({
        error: 'A senha do modo Demo já foi definida anteriormente.',
      });
      return;
    }

    clearDemoFailedAttempts(req);

    if (role === 'admin') {
      const masterToken = signMasterToken(PRIMARY_MASTER_ADMIN_EMAIL);
      setMasterSessionCookie(req, res, masterToken);
      res.status(201).json({
        ok: true,
        role,
        masterToken,
        email: PRIMARY_MASTER_ADMIN_EMAIL,
      });
      return;
    }

    if (role === 'lojista') {
      const storeToken = signUnifiedToken({
        sub: 'loja.demo@zunet.com.br',
        role: 'store_owner',
        storeId: 'demo-store-1',
      });
      res.status(201).json({
        ok: true,
        role,
        storeToken,
        storeId: 'demo-store-1',
        email: 'loja.demo@zunet.com.br',
      });
      return;
    }

    res.status(201).json({ ok: true, role });
  });

  app.post('/api/auth/demo-login', (req: Request, res: Response) => {
    const rate = checkDemoRateLimit(req);
    if (rate.blocked) {
      res.status(429).json({
        error: `Muitas tentativas incorretas. Aguarde ${Math.ceil(rate.retryAfterSec / 60)} min para tentar novamente.`,
      });
      return;
    }

    const rawRole = typeof req.body?.role === 'string' ? req.body.role.trim().toLowerCase() : '';
    if (!DEMO_ALLOWED_ROLES.has(rawRole as DemoLoginRole)) {
      res.status(400).json({ error: 'Perfil demo inválido.' });
      return;
    }
    const role = rawRole as DemoLoginRole;
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!password) {
      res.status(400).json({ error: 'Informe a senha do modo Demo.' });
      return;
    }

    const envPass = getEnvDemoPassword();
    if (envPass) {
      if (!safeEqualStrings(password, envPass)) {
        const remaining = recordDemoFailedAttempt(req);
        res.status(401).json({
          error:
            remaining > 0
              ? `Senha demo incorreta. Restam ${remaining} tentativa(s).`
              : 'Muitas tentativas incorretas. Acesso bloqueado temporariamente.',
        });
        return;
      }
    } else {
      const stored = getStoredDemoCredential();
      if (!stored) {
        res.status(412).json({
          error: 'Defina a senha do modo Demo no primeiro acesso.',
          setupRequired: true,
        });
        return;
      }

      const candidateHash = hashPasswordScrypt(password, stored.salt);
      if (!safeEqualStrings(candidateHash, stored.password_hash)) {
        const remaining = recordDemoFailedAttempt(req);
        res.status(401).json({
          error:
            remaining > 0
              ? `Senha demo incorreta. Restam ${remaining} tentativa(s).`
              : 'Muitas tentativas incorretas. Acesso bloqueado temporariamente.',
        });
        return;
      }
    }

    clearDemoFailedAttempts(req);

    if (role === 'admin') {
      const masterToken = signMasterToken(PRIMARY_MASTER_ADMIN_EMAIL);
      setMasterSessionCookie(req, res, masterToken);
      res.json({
        ok: true,
        role,
        masterToken,
        email: PRIMARY_MASTER_ADMIN_EMAIL,
      });
      return;
    }

    if (role === 'lojista') {
      const storeToken = signUnifiedToken({
        sub: 'loja.demo@zunet.com.br',
        role: 'store_owner',
        storeId: 'demo-store-1',
      });
      res.json({
        ok: true,
        role,
        storeToken,
        storeId: 'demo-store-1',
        email: 'loja.demo@zunet.com.br',
      });
      return;
    }

    res.json({ ok: true, role });
  });

  // =====================================================================
  // Auth Routes (Operational ADMIN & Store Owner Server-Side Auth)
  // =====================================================================
  app.post('/api/auth/admin-login', (req: Request, res: Response) => {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    if (!email || !password) {
      res.status(400).json({ error: 'Informe e-mail e senha do administrador.' });
      return;
    }
    const row = db
      .prepare('SELECT * FROM operational_admins WHERE lower(email) = lower(?)')
      .get(email) as unknown as OperationalAdminRow | undefined;
    if (!row) {
      res.status(401).json({ error: 'E-mail ou senha incorretos.' });
      return;
    }
    if (row.active !== 1) {
      res.status(403).json({
        error: 'Conta de administrador suspensa pelo MASTER. Entre em contato com a coordenação.',
      });
      return;
    }
    const candidateHash = hashPasswordScrypt(password, row.salt);
    if (!safeEqualStrings(candidateHash, row.password_hash)) {
      res.status(401).json({ error: 'E-mail ou senha incorretos.' });
      return;
    }
    const permissions = parseAdminPermissions(row.permissions_json);
    const token = signUnifiedToken({
      sub: row.email,
      role: 'operational_admin',
      adminId: row.id,
    });
    recordAuditLog({
      actorRole: 'operational_admin',
      actorEmail: row.email,
      action: 'admin_login',
      targetType: 'admin',
      targetId: row.id,
      details: 'Login no painel operacional ADMIN.',
    });
    res.json({
      ok: true,
      token,
      admin: {
        id: row.id,
        name: row.name,
        email: row.email,
        active: row.active === 1,
        permissions,
      },
    });
  });

  app.get('/api/auth/admin-verify', async (req: Request, res: Response) => {
    const actor = await resolveRequestActorAsync(req);
    if (!actor || actor.role !== 'operational_admin' || !actor.adminId) {
      res.status(401).json({ error: 'Sessão de administrador inválida ou expirada.' });
      return;
    }
    const row = db
      .prepare('SELECT * FROM operational_admins WHERE id = ?')
      .get(actor.adminId) as unknown as OperationalAdminRow | undefined;
    if (!row || row.active !== 1) {
      res.status(403).json({ error: 'Administrador suspenso ou inativo.' });
      return;
    }
    res.json({
      ok: true,
      admin: {
        id: row.id,
        name: row.name,
        email: row.email,
        active: true,
        permissions: parseAdminPermissions(row.permissions_json),
      },
    });
  });

  // =====================================================================
  // Auth Routes (Client Accounts Server-Side Auth with Scrypt Hashing)
  // =====================================================================
  interface ClientAccountRow {
    id: string;
    name: string;
    email: string;
    phone: string;
    neighborhood: string;
    city_id: string;
    password_hash: string;
    salt: string;
    created_at: string;
    updated_at: string;
  }

  app.post('/api/auth/client-register', (req: Request, res: Response) => {
    const name = typeof req.body?.name === 'string' ? req.body.name.trim().slice(0, 120) : '';
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase().slice(0, 160) : '';
    const phone = typeof req.body?.phone === 'string' ? req.body.phone.trim().slice(0, 32) : '';
    const neighborhood = typeof req.body?.neighborhood === 'string' ? req.body.neighborhood.trim().slice(0, 80) : '';
    const cityId =
      typeof req.body?.cityId === 'string' && req.body.cityId.trim()
        ? req.body.cityId.trim().slice(0, 80)
        : 'city-balsas-ma';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (name.length < 2 || !email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      res.status(400).json({ error: 'Informe um nome e e-mail válidos.' });
      return;
    }
    if (password.length < 8 || password.length > 128) {
      res.status(400).json({ error: 'A senha deve ter entre 8 e 128 caracteres.' });
      return;
    }

    const exists = db
      .prepare('SELECT id FROM client_accounts WHERE lower(email) = lower(?)')
      .get(email);
    if (exists) {
      res.status(409).json({ error: 'Já existe uma conta cadastrada com este e-mail.' });
      return;
    }

    const id = `user-${crypto.randomUUID().slice(0, 12)}`;
    const salt = crypto.randomBytes(16).toString('hex');
    const hash = hashPasswordScrypt(password, salt);
    const now = new Date().toISOString();

    db.prepare(`
      INSERT INTO client_accounts (
        id, name, email, phone, neighborhood, city_id, password_hash, salt, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(id, name, email, phone, neighborhood, cityId, hash, salt, now, now);

    const token = signClientToken(id, email);
    res.status(201).json({
      ok: true,
      token,
      user: {
        id,
        name,
        email,
        phone,
        neighborhood,
        cityId,
        createdAt: now,
      },
    });
  });

  app.post('/api/auth/client-login', (req: Request, res: Response) => {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    if (!email || !password) {
      res.status(400).json({ error: 'Informe seu e-mail e senha.' });
      return;
    }

    const row = db
      .prepare('SELECT * FROM client_accounts WHERE lower(email) = lower(?)')
      .get(email) as unknown as ClientAccountRow | undefined;
    if (!row || !row.password_hash || !row.salt) {
      res.status(401).json({ error: 'E-mail ou senha incorretos.' });
      return;
    }

    const candidateHash = hashPasswordScrypt(password, row.salt);
    if (!safeEqualStrings(candidateHash, row.password_hash)) {
      res.status(401).json({ error: 'E-mail ou senha incorretos.' });
      return;
    }

    const token = signClientToken(row.id, row.email);
    res.json({
      ok: true,
      token,
      user: {
        id: row.id,
        name: row.name,
        email: row.email,
        phone: row.phone,
        neighborhood: row.neighborhood,
        cityId: row.city_id,
        createdAt: row.created_at,
      },
    });
  });

  app.post('/api/auth/store-login', (req: Request, res: Response) => {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    if (!email || !password) {
      res.status(400).json({ error: 'Informe e-mail e senha da loja.' });
      return;
    }
    const row = db
      .prepare('SELECT * FROM managed_stores WHERE lower(owner_email) = lower(?)')
      .get(email) as unknown as ManagedStoreRow | undefined;
    if (!row || !row.owner_password_hash || !row.owner_salt) {
      res.status(401).json({ error: 'E-mail ou senha da loja incorretos.' });
      return;
    }
    const candidateHash = hashPasswordScrypt(password, row.owner_salt);
    if (!safeEqualStrings(candidateHash, row.owner_password_hash)) {
      res.status(401).json({ error: 'E-mail ou senha da loja incorretos.' });
      return;
    }
    if (row.status === 'pausada') {
      res.status(403).json({
        error: 'Esta loja está suspensa pelo Admin Mestre. Acesso bloqueado até a reativação.',
        status: row.status,
      });
      return;
    }
    if (row.status === 'recusada') {
      res.status(403).json({
        error: 'O cadastro desta loja foi recusado na moderação.',
        status: row.status,
      });
      return;
    }
    const token = signUnifiedToken({
      sub: row.owner_email,
      role: 'store_owner',
      storeId: row.id,
    });
    res.json({
      ok: true,
      token,
      store: {
        id: row.id,
        name: row.name,
        ownerName: row.owner_name,
        ownerEmail: row.owner_email,
        status: row.status,
        verified: row.verified === 1,
        docsVerified: row.docs_verified === 1,
        plan: row.plan,
        neighborhood: row.neighborhood,
        city: row.city,
        address: row.address,
        whatsapp: row.whatsapp,
        document: row.document,
        categoryLabel: row.category_label,
      },
    });
  });

  app.post('/api/auth/store-register', (req: Request, res: Response) => {
    const storeName = typeof req.body?.storeName === 'string' ? req.body.storeName.trim().slice(0, 100) : '';
    const ownerName = typeof req.body?.ownerName === 'string' ? req.body.ownerName.trim().slice(0, 100) : '';
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase().slice(0, 160) : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const storeId =
      typeof req.body?.storeId === 'string' && /^[a-zA-Z0-9_-]{3,80}$/.test(req.body.storeId.trim())
        ? req.body.storeId.trim()
        : `store-${Date.now()}`;

    if (!storeName || !ownerName || !email || !email.includes('@') || password.length < 8) {
      res.status(400).json({ error: 'Dados inválidos para cadastro da loja.' });
      return;
    }

    const exists = db
      .prepare('SELECT id FROM managed_stores WHERE lower(owner_email) = lower(?) OR id = ?')
      .get(email, storeId);
    if (exists) {
      res.status(409).json({ error: 'Já existe uma loja cadastrada com este e-mail.' });
      return;
    }

    const salt = crypto.randomBytes(16).toString('hex');
    const hash = hashPasswordScrypt(password, salt);
    const now = new Date().toISOString();
    const rawPlan = typeof req.body?.plan === 'string' ? req.body.plan : 'gratis';
    const validPlans = new Set<PlanIdValue>(['gratis', 'destaque', 'profissional', 'business']);
    const plan = validPlans.has(rawPlan as PlanIdValue) ? rawPlan : 'gratis';

    const cleanDoc = typeof req.body?.document === 'string' ? req.body.document.trim().slice(0, 32) : '';
    const cleanWhatsapp = typeof req.body?.whatsapp === 'string' ? req.body.whatsapp.replace(/\D/g, '').slice(0, 20) : '';
    const cleanAddress = typeof req.body?.address === 'string' ? req.body.address.trim().slice(0, 180) : '';
    const cleanNeighborhood =
      typeof req.body?.neighborhood === 'string' && req.body.neighborhood.trim()
        ? req.body.neighborhood.trim().slice(0, 80)
        : 'Centro';
    const cleanCity =
      typeof req.body?.city === 'string' && req.body.city.trim()
        ? req.body.city.trim().slice(0, 80)
        : 'Balsas - MA';
    const cleanCategory =
      typeof req.body?.categoryLabel === 'string' && req.body.categoryLabel.trim()
        ? req.body.categoryLabel.trim().slice(0, 120)
        : 'Smartphones e Assistência';

    db.prepare(`
      INSERT INTO managed_stores (
        id, name, owner_name, owner_email, owner_password_hash, owner_salt,
        document, whatsapp, address, neighborhood, city, category_label,
        plan, status, verified, docs_verified, created_by_role, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'em_analise', 0, 0, 'self', ?, ?)
    `).run(
      storeId,
      storeName,
      ownerName,
      email,
      hash,
      salt,
      cleanDoc,
      cleanWhatsapp,
      cleanAddress,
      cleanNeighborhood,
      cleanCity,
      cleanCategory,
      plan,
      now,
      now
    );

    db.prepare(`
      INSERT INTO store_rotation_registry (
        id, name, city, neighborhood, plan, status, plan_status, rotation_suspended, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, 'em_analise', 'ativo', 0, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        name = excluded.name,
        city = excluded.city,
        neighborhood = excluded.neighborhood,
        plan = excluded.plan,
        status = excluded.status,
        updated_at = excluded.updated_at
    `).run(storeId, storeName, cleanCity, cleanNeighborhood, plan, now, now);

    const token = signUnifiedToken({ sub: email, role: 'store_owner', storeId });
    recordAuditLog({
      actorRole: 'store_owner',
      actorEmail: email,
      action: 'store_registered',
      targetType: 'store',
      targetId: storeId,
      details: `Loja "${storeName}" cadastrada (em análise).`,
    });
    res.status(201).json({
      ok: true,
      token,
      storeId,
      status: 'em_analise',
      store: {
        id: storeId,
        name: storeName,
        ownerName,
        ownerEmail: email,
        document: cleanDoc,
        whatsapp: cleanWhatsapp,
        address: cleanAddress,
        neighborhood: cleanNeighborhood,
        city: cleanCity,
        categoryLabel: cleanCategory,
        plan,
        status: 'em_analise',
        verified: false,
        docsVerified: false,
        createdByRole: 'self',
        createdAt: now,
        updatedAt: now,
      },
    });
  });

  // =====================================================================
  // MASTER-ONLY Management Routes (Administrators, Store Status, Audit Logs)
  // =====================================================================
  app.get('/api/master/admins', requireMasterAdmin, (_req: Request, res: Response) => {
    const rows = db
      .prepare('SELECT * FROM operational_admins ORDER BY created_at DESC')
      .all() as unknown as OperationalAdminRow[];
    res.json({
      admins: rows.map((r) => ({
        id: r.id,
        name: r.name,
        email: r.email,
        active: r.active === 1,
        permissions: parseAdminPermissions(r.permissions_json),
        createdBy: r.created_by,
        createdAt: r.created_at,
        updatedAt: r.updated_at,
      })),
    });
  });

  app.post('/api/master/admins', requireMasterAdmin, (req: Request, res: Response) => {
    const actor = (req as AuthenticatedRequest).authActor ?? resolveRequestActor(req);
    const name = typeof req.body?.name === 'string' ? req.body.name.trim().slice(0, 100) : '';
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase().slice(0, 160) : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const permissions = sanitizeAdminPermissions(req.body?.permissions);

    if (name.length < 2) {
      res.status(400).json({ error: 'Informe o nome completo do administrador.' });
      return;
    }
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      res.status(400).json({ error: 'Informe um e-mail válido.' });
      return;
    }
    if (isAuthorizedMasterEmail(email)) {
      res.status(409).json({ error: 'Este e-mail já pertence a uma conta MASTER.' });
      return;
    }
    if (password.length < 8 || password.length > 128) {
      res.status(400).json({ error: 'A senha do administrador deve ter entre 8 e 128 caracteres.' });
      return;
    }

    const exists = db
      .prepare('SELECT id FROM operational_admins WHERE lower(email) = lower(?)')
      .get(email);
    if (exists) {
      res.status(409).json({ error: 'Já existe um administrador cadastrado com este e-mail.' });
      return;
    }

    const id = `adm-${crypto.randomUUID()}`;
    const salt = crypto.randomBytes(16).toString('hex');
    const hash = hashPasswordScrypt(password, salt);
    const now = new Date().toISOString();

    try {
      db.prepare(`
        INSERT INTO operational_admins (
          id, name, email, password_hash, salt, permissions_json, active, created_by, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?, ?)
      `).run(
        id,
        name,
        email,
        hash,
        salt,
        JSON.stringify(permissions),
        actor?.email ?? PRIMARY_MASTER_ADMIN_EMAIL,
        now,
        now
      );
    } catch (err) {
      console.error('Erro ao criar administrador operacional:', err);
      res.status(500).json({ error: 'Não foi possível salvar o administrador no banco de dados.' });
      return;
    }

    recordAuditLog({
      actorRole: 'master_admin',
      actorEmail: actor?.email ?? PRIMARY_MASTER_ADMIN_EMAIL,
      action: 'admin_created',
      targetType: 'admin',
      targetId: id,
      details: `Administrador "${name}" (${email}) criado.`,
    });

    res.status(201).json({
      ok: true,
      admin: {
        id,
        name,
        email,
        active: true,
        permissions,
        createdBy: actor?.email ?? PRIMARY_MASTER_ADMIN_EMAIL,
        createdAt: now,
        updatedAt: now,
      },
    });
  });

  app.patch('/api/master/admins/:id', requireMasterAdmin, (req: Request, res: Response) => {
    const actor = (req as AuthenticatedRequest).authActor ?? resolveRequestActor(req);
    const id = String(req.params.id || '').trim();
    const existing = db
      .prepare('SELECT * FROM operational_admins WHERE id = ?')
      .get(id) as unknown as OperationalAdminRow | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Administrador não encontrado.' });
      return;
    }
    const nextActive =
      req.body?.active !== undefined ? (req.body.active ? 1 : 0) : existing.active;
    const nextPermissions =
      req.body?.permissions !== undefined
        ? sanitizeAdminPermissions(req.body.permissions)
        : parseAdminPermissions(existing.permissions_json);
    const nextName =
      typeof req.body?.name === 'string' && req.body.name.trim().length >= 2
        ? req.body.name.trim().slice(0, 100)
        : existing.name;
    const now = new Date().toISOString();

    try {
      db.prepare(
        'UPDATE operational_admins SET name = ?, permissions_json = ?, active = ?, updated_at = ? WHERE id = ?'
      ).run(nextName, JSON.stringify(nextPermissions), nextActive, now, id);
    } catch (err) {
      console.error('Erro ao atualizar administrador operacional:', err);
      res.status(500).json({ error: 'Não foi possível atualizar o administrador.' });
      return;
    }

    recordAuditLog({
      actorRole: 'master_admin',
      actorEmail: actor?.email ?? PRIMARY_MASTER_ADMIN_EMAIL,
      action: nextActive !== existing.active ? (nextActive ? 'admin_reactivated' : 'admin_suspended') : 'admin_updated',
      targetType: 'admin',
      targetId: id,
      details: `Administrador "${nextName}" atualizado (ativo=${nextActive === 1}).`,
    });

    res.json({
      ok: true,
      admin: {
        id,
        name: nextName,
        email: existing.email,
        active: nextActive === 1,
        permissions: nextPermissions,
        createdBy: existing.created_by,
        createdAt: existing.created_at,
        updatedAt: now,
      },
    });
  });

  app.delete('/api/master/admins/:id', requireMasterAdmin, (req: Request, res: Response) => {
    const actor = (req as AuthenticatedRequest).authActor ?? resolveRequestActor(req);
    const id = String(req.params.id || '').trim();
    const existing = db
      .prepare('SELECT * FROM operational_admins WHERE id = ?')
      .get(id) as unknown as OperationalAdminRow | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Administrador não encontrado.' });
      return;
    }
    try {
      db.prepare('DELETE FROM operational_admins WHERE id = ?').run(id);
    } catch (err) {
      console.error('Erro ao remover administrador operacional:', err);
      res.status(500).json({ error: 'Não foi possível remover o administrador.' });
      return;
    }
    recordAuditLog({
      actorRole: 'master_admin',
      actorEmail: actor?.email ?? PRIMARY_MASTER_ADMIN_EMAIL,
      action: 'admin_deleted',
      targetType: 'admin',
      targetId: id,
      details: `Administrador "${existing.name}" (${existing.email}) removido.`,
    });
    res.json({ ok: true });
  });

  app.patch('/api/master/stores/:id/status', requireMasterAdmin, (req: Request, res: Response) => {
    const actor = (req as AuthenticatedRequest).authActor ?? resolveRequestActor(req);
    const id = String(req.params.id || '').trim();
    const rawStatus = typeof req.body?.status === 'string' ? req.body.status.trim() : '';
    const validStatuses = new Set<StoreStatusValue>(['ativa', 'em_analise', 'pausada', 'recusada']);
    if (!validStatuses.has(rawStatus as StoreStatusValue)) {
      res.status(400).json({ error: 'Status de loja inválido.' });
      return;
    }
    const nextStatus = rawStatus as StoreStatusValue;
    const now = new Date().toISOString();
    const existing = db
      .prepare('SELECT * FROM managed_stores WHERE id = ?')
      .get(id) as unknown as ManagedStoreRow | undefined;

    try {
      db.exec('BEGIN IMMEDIATE');
      if (!existing) {
        const fallbackName =
          typeof req.body?.name === 'string' && req.body.name.trim()
            ? req.body.name.trim().slice(0, 100)
            : id;
        db.prepare(`
          INSERT INTO managed_stores (
            id, name, owner_name, owner_email, owner_password_hash, owner_salt,
            status, created_by_role, created_at, updated_at
          ) VALUES (?, ?, ?, '', '', '', ?, 'master_admin', ?, ?)
        `).run(id, fallbackName, 'Responsável', nextStatus, now, now);
      } else {
        db.prepare('UPDATE managed_stores SET status = ?, updated_at = ? WHERE id = ?').run(
          nextStatus,
          now,
          id
        );
      }

      db.prepare(
        'UPDATE store_rotation_registry SET status = ?, updated_at = ? WHERE id = ?'
      ).run(nextStatus, now, id);
      db.exec('COMMIT');
    } catch (err) {
      try {
        db.exec('ROLLBACK');
      } catch {
        // ignore
      }
      console.error('Erro ao atualizar status da loja:', err);
      res.status(500).json({ error: 'Não foi possível atualizar o status da loja.' });
      return;
    }

    recordAuditLog({
      actorRole: 'master_admin',
      actorEmail: actor?.email ?? PRIMARY_MASTER_ADMIN_EMAIL,
      action: `store_status_${nextStatus}`,
      targetType: 'store',
      targetId: id,
      details: `Status da loja "${existing?.name ?? id}" alterado para ${nextStatus}.`,
    });

    const updated = db
      .prepare('SELECT * FROM managed_stores WHERE id = ?')
      .get(id) as unknown as ManagedStoreRow;

    res.json({
      ok: true,
      store: {
        id: updated.id,
        name: updated.name,
        ownerName: updated.owner_name,
        ownerEmail: updated.owner_email,
        status: updated.status,
        verified: updated.verified === 1,
        docsVerified: updated.docs_verified === 1,
        plan: updated.plan,
        neighborhood: updated.neighborhood,
        city: updated.city,
      },
    });
  });

  app.patch('/api/master/stores/:id/verify', requireMasterAdmin, (req: Request, res: Response) => {
    const actor = (req as AuthenticatedRequest).authActor ?? resolveRequestActor(req);
    const id = String(req.params.id || '').trim();
    const existing = db
      .prepare('SELECT * FROM managed_stores WHERE id = ?')
      .get(id) as unknown as ManagedStoreRow | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Loja não encontrada.' });
      return;
    }
    const nextVerified = req.body?.verified !== undefined ? (req.body.verified ? 1 : 0) : existing.verified === 1 ? 0 : 1;
    const now = new Date().toISOString();
    try {
      db.prepare('UPDATE managed_stores SET verified = ?, updated_at = ? WHERE id = ?').run(
        nextVerified,
        now,
        id
      );
    } catch (err) {
      console.error('Erro ao atualizar selo verificado da loja:', err);
      res.status(500).json({ error: 'Não foi possível atualizar a verificação da loja.' });
      return;
    }
    recordAuditLog({
      actorRole: 'master_admin',
      actorEmail: actor?.email ?? PRIMARY_MASTER_ADMIN_EMAIL,
      action: nextVerified ? 'store_verified' : 'store_unverified',
      targetType: 'store',
      targetId: id,
      details: `Selo verificado da loja "${existing.name}" definido como ${nextVerified === 1}.`,
    });
    res.json({ ok: true, verified: nextVerified === 1 });
  });

  app.delete('/api/master/stores/:id', requireMasterAdmin, (req: Request, res: Response) => {
    const actor = (req as AuthenticatedRequest).authActor ?? resolveRequestActor(req);
    const id = String(req.params.id || '').trim();
    const existing = db
      .prepare('SELECT * FROM managed_stores WHERE id = ?')
      .get(id) as unknown as ManagedStoreRow | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Loja não encontrada.' });
      return;
    }
    try {
      db.exec('BEGIN IMMEDIATE');
      db.prepare('DELETE FROM store_products WHERE store_id = ?').run(id);
      db.prepare('DELETE FROM store_product_categories WHERE store_id = ?').run(id);
      db.prepare('DELETE FROM store_rotation_registry WHERE id = ?').run(id);
      db.prepare('DELETE FROM managed_stores WHERE id = ?').run(id);
      db.exec('COMMIT');
    } catch (err) {
      try {
        db.exec('ROLLBACK');
      } catch {
        // ignore
      }
      console.error('Erro ao remover loja:', err);
      res.status(500).json({ error: 'Não foi possível remover a loja.' });
      return;
    }
    recordAuditLog({
      actorRole: 'master_admin',
      actorEmail: actor?.email ?? PRIMARY_MASTER_ADMIN_EMAIL,
      action: 'store_deleted',
      targetType: 'store',
      targetId: id,
      details: `Loja "${existing.name}" removida.`,
    });
    res.json({ ok: true });
  });

  app.get('/api/master/audit-logs', requireMasterAdmin, (_req: Request, res: Response) => {
    const rows = db
      .prepare('SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT 100')
      .all();
    res.json({ logs: rows });
  });

  // =====================================================================
  // ADMIN + MASTER Operational Routes (Enforces Delegated Permissions)
  // =====================================================================
  app.get('/api/admin/stores', async (req: Request, res: Response) => {
    const actor = await authorizeAdminOrMasterAsync(req, res);
    if (!actor) return;
    if (
      actor.role === 'operational_admin' &&
      !actor.permissions?.canManageStores &&
      !actor.permissions?.canVerifyDocs &&
      !actor.permissions?.canApproveStores &&
      !actor.permissions?.canViewReports
    ) {
      res.status(403).json({ error: 'Sem permissão para listar lojas.' });
      return;
    }
    const rows = db
      .prepare('SELECT * FROM managed_stores ORDER BY created_at DESC')
      .all() as unknown as ManagedStoreRow[];
    res.json({
      stores: rows.map((r) => ({
        id: r.id,
        name: r.name,
        ownerName: r.owner_name,
        ownerEmail: r.owner_email,
        document: r.document,
        whatsapp: r.whatsapp,
        address: r.address,
        neighborhood: r.neighborhood,
        city: r.city,
        categoryLabel: r.category_label,
        plan: r.plan,
        status: r.status,
        verified: r.verified === 1,
        docsVerified: r.docs_verified === 1,
        createdByRole: r.created_by_role,
        createdAt: r.created_at,
        updatedAt: r.updated_at,
      })),
    });
  });

  app.post('/api/admin/stores', async (req: Request, res: Response) => {
    const actor = await authorizeAdminOrMasterAsync(req, res, 'canManageStores');
    if (!actor) return;

    const storeName = typeof req.body?.storeName === 'string' ? req.body.storeName.trim().slice(0, 100) : '';
    const ownerName = typeof req.body?.ownerName === 'string' ? req.body.ownerName.trim().slice(0, 100) : '';
    const ownerEmail = typeof req.body?.ownerEmail === 'string' ? req.body.ownerEmail.trim().toLowerCase().slice(0, 160) : '';
    const ownerPassword = typeof req.body?.ownerPassword === 'string' ? req.body.ownerPassword : '';
    const document = typeof req.body?.document === 'string' ? req.body.document.trim().slice(0, 32) : '';
    const whatsapp = typeof req.body?.whatsapp === 'string' ? req.body.whatsapp.replace(/\D/g, '').slice(0, 20) : '';
    const address = typeof req.body?.address === 'string' ? req.body.address.trim().slice(0, 180) : '';
    const neighborhood = typeof req.body?.neighborhood === 'string' && req.body.neighborhood.trim() ? req.body.neighborhood.trim().slice(0, 80) : 'Centro';
    const city = typeof req.body?.city === 'string' && req.body.city.trim() ? req.body.city.trim().slice(0, 80) : 'Balsas - MA';
    const categoryLabel = typeof req.body?.categoryLabel === 'string' && req.body.categoryLabel.trim() ? req.body.categoryLabel.trim().slice(0, 120) : 'Smartphones e Assistência';
    const rawPlan = typeof req.body?.plan === 'string' ? req.body.plan : 'gratis';
    const validPlans = new Set<PlanIdValue>(['gratis', 'destaque', 'profissional', 'business']);
    const plan: PlanIdValue = validPlans.has(rawPlan as PlanIdValue) ? (rawPlan as PlanIdValue) : 'gratis';

    if (storeName.length < 2 || ownerName.length < 2 || !ownerEmail || !ownerEmail.includes('@')) {
      res.status(400).json({ error: 'Informe nome da loja, responsável e e-mail válidos.' });
      return;
    }
    if (ownerPassword.length < 8 || ownerPassword.length > 128) {
      res.status(400).json({ error: 'A senha de acesso do lojista deve ter entre 8 e 128 caracteres.' });
      return;
    }

    const exists = db
      .prepare('SELECT id FROM managed_stores WHERE lower(owner_email) = lower(?)')
      .get(ownerEmail);
    if (exists) {
      res.status(409).json({ error: 'Já existe uma loja cadastrada com este e-mail.' });
      return;
    }

    const rawStoreId = typeof req.body?.storeId === 'string' ? req.body.storeId.trim() : '';
    const requestedId =
      rawStoreId && /^[a-zA-Z0-9_-]{3,80}$/.test(rawStoreId) ? rawStoreId : '';
    const idExists = requestedId
      ? db.prepare('SELECT id FROM managed_stores WHERE id = ?').get(requestedId)
      : null;
    const id = requestedId && !idExists ? requestedId : `store-${crypto.randomUUID().slice(0, 12)}`;
    const salt = crypto.randomBytes(16).toString('hex');
    const hash = hashPasswordScrypt(ownerPassword, salt);
    const now = new Date().toISOString();
    const initialStatus: StoreStatusValue =
      actor.role === 'master_admin' && req.body?.status === 'ativa' ? 'ativa' : 'em_analise';

    try {
      db.exec('BEGIN IMMEDIATE');
      db.prepare(`
        INSERT INTO managed_stores (
          id, name, owner_name, owner_email, owner_password_hash, owner_salt,
          document, whatsapp, address, neighborhood, city, category_label,
          plan, status, verified, docs_verified, created_by_role, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, ?, ?, ?)
      `).run(
        id,
        storeName,
        ownerName,
        ownerEmail,
        hash,
        salt,
        document,
        whatsapp,
        address,
        neighborhood,
        city,
        categoryLabel,
        plan,
        initialStatus,
        actor.role,
        now,
        now
      );

      db.prepare(`
        INSERT INTO store_rotation_registry (
          id, name, city, neighborhood, plan, status, plan_status, rotation_suspended, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, 'ativo', 0, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          name = excluded.name,
          city = excluded.city,
          neighborhood = excluded.neighborhood,
          plan = excluded.plan,
          status = excluded.status,
          updated_at = excluded.updated_at
      `).run(id, storeName, city, neighborhood, plan, initialStatus, now, now);
      db.exec('COMMIT');
    } catch (err) {
      try {
        db.exec('ROLLBACK');
      } catch {
        // ignore
      }
      console.error('Erro ao cadastrar loja pelo painel admin:', err);
      res.status(500).json({ error: 'Não foi possível salvar o cadastro da loja.' });
      return;
    }

    recordAuditLog({
      actorRole: actor.role,
      actorEmail: actor.email,
      action: 'store_created',
      targetType: 'store',
      targetId: id,
      details: `Loja "${storeName}" cadastrada com status ${initialStatus}.`,
    });

    res.status(201).json({
      ok: true,
      store: {
        id,
        name: storeName,
        ownerName,
        ownerEmail,
        document,
        whatsapp,
        address,
        neighborhood,
        city,
        categoryLabel,
        plan,
        status: initialStatus,
        verified: false,
        docsVerified: false,
        createdByRole: actor.role,
        createdAt: now,
        updatedAt: now,
      },
    });
  });

  app.patch('/api/admin/stores/:id/verify-docs', async (req: Request, res: Response) => {
    const actor = await authorizeAdminOrMasterAsync(req, res, 'canVerifyDocs');
    if (!actor) return;
    const id = String(req.params.id || '').trim();
    const existing = db
      .prepare('SELECT * FROM managed_stores WHERE id = ?')
      .get(id) as unknown as ManagedStoreRow | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Loja não encontrada.' });
      return;
    }
    const nextDocs = req.body?.docsVerified !== undefined ? (req.body.docsVerified ? 1 : 0) : 1;
    const now = new Date().toISOString();
    try {
      db.prepare('UPDATE managed_stores SET docs_verified = ?, updated_at = ? WHERE id = ?').run(
        nextDocs,
        now,
        id
      );
    } catch (err) {
      console.error('Erro ao verificar documentos da loja:', err);
      res.status(500).json({ error: 'Não foi possível atualizar a verificação de documentos.' });
      return;
    }
    recordAuditLog({
      actorRole: actor.role,
      actorEmail: actor.email,
      action: nextDocs ? 'store_docs_verified' : 'store_docs_unverified',
      targetType: 'store',
      targetId: id,
      details: `Documentos da loja "${existing.name}" marcados como ${nextDocs ? 'verificados' : 'pendentes'}.`,
    });
    res.json({ ok: true, docsVerified: nextDocs === 1 });
  });

  app.patch('/api/admin/stores/:id/approve', async (req: Request, res: Response) => {
    const actor = await authorizeAdminOrMasterAsync(req, res, 'canApproveStores');
    if (!actor) return;
    const id = String(req.params.id || '').trim();
    const existing = db
      .prepare('SELECT * FROM managed_stores WHERE id = ?')
      .get(id) as unknown as ManagedStoreRow | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Loja não encontrada.' });
      return;
    }
    const decision = req.body?.decision === 'recusada' ? 'recusada' : 'ativa';
    const now = new Date().toISOString();
    try {
      db.exec('BEGIN IMMEDIATE');
      db.prepare('UPDATE managed_stores SET status = ?, updated_at = ? WHERE id = ?').run(
        decision,
        now,
        id
      );
      db.prepare(`
        INSERT INTO store_rotation_registry (
          id, name, city, neighborhood, plan, status, plan_status, rotation_suspended, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, 'ativo', 0, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          status = excluded.status,
          updated_at = excluded.updated_at
      `).run(
        id,
        existing.name,
        existing.city || 'Balsas - MA',
        existing.neighborhood || 'Centro',
        existing.plan || 'gratis',
        decision,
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
      console.error('Erro ao aprovar/recusar loja:', err);
      res.status(500).json({ error: 'Não foi possível atualizar a aprovação da loja.' });
      return;
    }
    recordAuditLog({
      actorRole: actor.role,
      actorEmail: actor.email,
      action: decision === 'ativa' ? 'store_approved' : 'store_rejected',
      targetType: 'store',
      targetId: id,
      details: `Loja "${existing.name}" ${decision === 'ativa' ? 'aprovada' : 'recusada'}.`,
    });
    res.json({ ok: true, status: decision });
  });

  app.get('/api/admin/reports', async (req: Request, res: Response) => {
    const actor = await authorizeAdminOrMasterAsync(req, res, 'canManageSupport');
    if (!actor) return;
    const rows = db
      .prepare('SELECT * FROM reports_complaints ORDER BY created_at DESC LIMIT 100')
      .all();
    res.json({ reports: rows });
  });

  app.post('/api/admin/reports', (req: Request, res: Response) => {
    const targetType =
      req.body?.targetType === 'product' || req.body?.targetType === 'review'
        ? req.body.targetType
        : 'store';
    const targetId = typeof req.body?.targetId === 'string' ? req.body.targetId.trim().slice(0, 128) : '';
    const targetName = typeof req.body?.targetName === 'string' ? req.body.targetName.trim().slice(0, 120) : '';
    const reporterName = typeof req.body?.reporterName === 'string' ? req.body.reporterName.trim().slice(0, 100) : 'Usuário Kora';
    const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim().slice(0, 500) : '';
    if (!targetId || !targetName || reason.length < 5) {
      res.status(400).json({ error: 'Informe o alvo e o motivo da denúncia (mín. 5 caracteres).' });
      return;
    }
    const id = `rep-${crypto.randomUUID().slice(0, 10)}`;
    const now = new Date().toISOString();
    try {
      db.prepare(`
        INSERT INTO reports_complaints (
          id, target_type, target_id, target_name, reporter_name, reason, status, resolution_note, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, 'aberta', '', ?, ?)
      `).run(id, targetType, targetId, targetName, reporterName, reason, now, now);
    } catch (err) {
      console.error('Erro ao registrar denúncia:', err);
      res.status(500).json({ error: 'Não foi possível registrar a denúncia.' });
      return;
    }
    res.status(201).json({ ok: true, id });
  });

  app.patch('/api/admin/reports/:id', async (req: Request, res: Response) => {
    const actor = await authorizeAdminOrMasterAsync(req, res, 'canManageSupport');
    if (!actor) return;
    const id = String(req.params.id || '').trim();
    const rawStatus = typeof req.body?.status === 'string' ? req.body.status.trim() : 'resolvida';
    const status =
      rawStatus === 'aberta' || rawStatus === 'em_analise' || rawStatus === 'resolvida' || rawStatus === 'arquivada'
        ? rawStatus
        : 'resolvida';
    const resolutionNote =
      typeof req.body?.resolutionNote === 'string' ? req.body.resolutionNote.trim().slice(0, 400) : '';
    const now = new Date().toISOString();
    let result: { changes: number | bigint };
    try {
      result = db
        .prepare('UPDATE reports_complaints SET status = ?, resolution_note = ?, updated_at = ? WHERE id = ?')
        .run(status, resolutionNote, now, id);
    } catch (err) {
      console.error('Erro ao atualizar denúncia:', err);
      res.status(500).json({ error: 'Não foi possível atualizar a denúncia.' });
      return;
    }
    if (!result.changes) {
      res.status(404).json({ error: 'Denúncia não encontrada.' });
      return;
    }
    recordAuditLog({
      actorRole: actor.role,
      actorEmail: actor.email,
      action: `report_${status}`,
      targetType: 'report',
      targetId: id,
      details: resolutionNote || `Denúncia atualizada para ${status}.`,
    });
    res.json({ ok: true, status });
  });

  app.get('/api/admin/audit-logs', async (req: Request, res: Response) => {
    const actor = await authorizeAdminOrMasterAsync(req, res);
    if (!actor) return;
    const rows =
      actor.role === 'master_admin'
        ? db.prepare('SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT 100').all()
        : db
            .prepare('SELECT * FROM audit_logs WHERE actor_email = ? ORDER BY created_at DESC LIMIT 100')
            .all(actor.email);
    res.json({ logs: rows });
  });

  // =====================================================================
  // Public Active Stores + Cross-Panel Orders & Support Tickets Sync
  // =====================================================================
  app.get('/api/public/stores', (_req: Request, res: Response) => {
    const rows = db
      .prepare("SELECT * FROM managed_stores WHERE status = 'ativa' ORDER BY created_at DESC")
      .all() as unknown as ManagedStoreRow[];
    res.json({
      stores: rows.map((r) => ({
        id: r.id,
        name: r.name,
        ownerName: r.owner_name,
        ownerEmail: '',
        document: '',
        whatsapp: r.whatsapp,
        address: r.address,
        neighborhood: r.neighborhood,
        city: r.city,
        categoryLabel: r.category_label,
        plan: r.plan,
        status: r.status,
        verified: r.verified === 1,
        docsVerified: r.docs_verified === 1,
        logoUrl: r.logo_url || undefined,
        etaText: r.eta_text || undefined,
        freeDelivery: typeof r.free_delivery === 'number' ? r.free_delivery === 1 : undefined,
        isOpen: typeof r.is_open === 'number' ? r.is_open === 1 : undefined,
        createdAt: r.created_at,
        updatedAt: r.updated_at,
      })),
    });
  });

  interface AppOrderRow {
    id: string;
    code: string;
    client_id: string;
    client_name: string;
    client_phone: string;
    store_id: string;
    store_name: string;
    service_id: string;
    service_name: string;
    device_model: string;
    delivery_mode: string;
    delivery_address: string | null;
    payment_method: string;
    status: string;
    total: number;
    estimated_time: string;
    estimated_delivery_label: string;
    warranty_days: number;
    internal_notes: string;
    quote_note: string | null;
    reviewed: number;
    status_history_json: string;
    tracking_pin: string | null;
    created_at: string;
    updated_at: string;
  }

  function serializeAppOrder(row: AppOrderRow) {
    let statusHistory: { status: string; timestamp: string }[] = [];
    try {
      const parsed = JSON.parse(row.status_history_json);
      if (Array.isArray(parsed)) statusHistory = parsed;
    } catch {
      statusHistory = [];
    }
    return {
      id: row.id,
      code: row.code,
      clientId: row.client_id,
      clientName: row.client_name,
      clientPhone: row.client_phone,
      storeId: row.store_id,
      storeName: row.store_name,
      serviceId: row.service_id,
      serviceName: row.service_name,
      deviceModel: row.device_model,
      deliveryMode: row.delivery_mode === 'entrega' ? 'entrega' : 'retirada',
      deliveryAddress: row.delivery_address || undefined,
      paymentMethod: row.payment_method,
      status: row.status,
      total: Number(row.total) || 0,
      estimatedTime: row.estimated_time,
      estimatedDeliveryLabel: row.estimated_delivery_label,
      warrantyDays: Number(row.warranty_days) || 90,
      internalNotes: row.internal_notes || '',
      quoteNote: row.quote_note || undefined,
      reviewed: row.reviewed === 1,
      statusHistory,
      trackingPin: row.tracking_pin || undefined,
      createdAt: row.created_at,
    };
  }

  app.post('/api/orders', async (req: Request, res: Response) => {
    const actor = await resolveRequestActorAsync(req);
    const raw = req.body ?? {};
    const storeId = typeof raw.storeId === 'string' ? raw.storeId.trim().slice(0, 80) : '';
    const storeName = typeof raw.storeName === 'string' ? raw.storeName.trim().slice(0, 120) : 'Loja Kora';
    const serviceName = typeof raw.serviceName === 'string' ? raw.serviceName.trim().slice(0, 180) : '';
    if (!storeId || !serviceName) {
      res.status(400).json({ error: 'Informe a loja e o serviço/produto do pedido.' });
      return;
    }

    const now = new Date().toISOString();
    const id =
      typeof raw.id === 'string' && /^[a-zA-Z0-9_-]{3,80}$/.test(raw.id.trim())
        ? raw.id.trim()
        : `ord-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`;
    const code =
      typeof raw.code === 'string' && raw.code.trim()
        ? raw.code.trim().slice(0, 20)
        : String(4041 + Math.floor(Math.random() * 5000));
    const clientId = actor?.uid
      ? actor.uid.slice(0, 80)
      : actor?.email
      ? actor.email.slice(0, 80)
      : typeof raw.clientId === 'string' && raw.clientId.trim()
      ? raw.clientId.trim().slice(0, 80)
      : 'guest';
    const clientName = typeof raw.clientName === 'string' && raw.clientName.trim() ? raw.clientName.trim().slice(0, 120) : 'Cliente Kora';
    const clientPhone = typeof raw.clientPhone === 'string' ? raw.clientPhone.trim().slice(0, 32) : '';
    const serviceId = typeof raw.serviceId === 'string' && raw.serviceId.trim() ? raw.serviceId.trim().slice(0, 80) : 'orcamento';
    const deviceModel = typeof raw.deviceModel === 'string' && raw.deviceModel.trim() ? raw.deviceModel.trim().slice(0, 120) : 'Smartphone';
    const deliveryMode = raw.deliveryMode === 'entrega' ? 'entrega' : 'retirada';
    const deliveryAddress =
      typeof raw.deliveryAddress === 'string' && raw.deliveryAddress.trim()
        ? raw.deliveryAddress.trim().slice(0, 240)
        : null;
    const paymentMethod =
      typeof raw.paymentMethod === 'string' && raw.paymentMethod.trim()
        ? raw.paymentMethod.trim().slice(0, 120)
        : 'A combinar';
    const validStatuses = new Set(['recebido', 'diagnostico', 'em_reparo', 'pronto', 'entregue', 'cancelado']);
    const status = typeof raw.status === 'string' && validStatuses.has(raw.status) ? raw.status : 'recebido';
    const total = Number.isFinite(Number(raw.total)) && Number(raw.total) >= 0 ? Number(raw.total) : 0;
    const estimatedTime =
      typeof raw.estimatedTime === 'string' && raw.estimatedTime.trim()
        ? raw.estimatedTime.trim().slice(0, 60)
        : '30–45 min';
    const estimatedDeliveryLabel =
      typeof raw.estimatedDeliveryLabel === 'string' && raw.estimatedDeliveryLabel.trim()
        ? raw.estimatedDeliveryLabel.trim().slice(0, 120)
        : `Previsão: ${estimatedTime}`;
    const warrantyDays = Number.isFinite(Number(raw.warrantyDays)) ? Math.max(0, Math.round(Number(raw.warrantyDays))) : 90;
    const quoteNote = typeof raw.quoteNote === 'string' && raw.quoteNote.trim() ? raw.quoteNote.trim().slice(0, 500) : null;
    const statusHistory = Array.isArray(raw.statusHistory) && raw.statusHistory.length > 0
      ? raw.statusHistory
      : [{ status, timestamp: new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) }];

    try {
      db.prepare(`
        INSERT INTO app_orders (
          id, code, client_id, client_name, client_phone, store_id, store_name,
          service_id, service_name, device_model, delivery_mode, delivery_address,
          payment_method, status, total, estimated_time, estimated_delivery_label,
          warranty_days, internal_notes, quote_note, reviewed, status_history_json,
          tracking_pin, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '', ?, 0, ?, NULL, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          status = excluded.status,
          total = excluded.total,
          estimated_time = excluded.estimated_time,
          estimated_delivery_label = excluded.estimated_delivery_label,
          quote_note = excluded.quote_note,
          status_history_json = excluded.status_history_json,
          updated_at = excluded.updated_at
      `).run(
        id,
        code,
        clientId,
        clientName,
        clientPhone,
        storeId,
        storeName,
        serviceId,
        serviceName,
        deviceModel,
        deliveryMode,
        deliveryAddress,
        paymentMethod,
        status,
        total,
        estimatedTime,
        estimatedDeliveryLabel,
        warrantyDays,
        quoteNote,
        JSON.stringify(statusHistory),
        now,
        now
      );
    } catch (err) {
      console.error('Erro ao persistir pedido no banco de dados:', err);
      res.status(500).json({ error: 'Não foi possível salvar o pedido no banco de dados.' });
      return;
    }

    recordAuditLog({
      actorRole: actor?.role ?? 'system',
      actorEmail: actor?.email ?? clientName,
      action: serviceId === 'orcamento' ? 'quote_requested' : 'order_created',
      targetType: 'order',
      targetId: id,
      details: `Pedido #${code} (${serviceName}) enviado para ${storeName}.`,
    });

    const saved = db.prepare('SELECT * FROM app_orders WHERE id = ?').get(id) as unknown as AppOrderRow;
    res.status(201).json({ ok: true, order: serializeAppOrder(saved) });
  });

  app.get('/api/store/:storeId/orders', async (req: Request, res: Response) => {
    const actor = await resolveRequestActorAsync(req);
    const storeId = String(req.params.storeId || '').trim();
    if (!actor) {
      res.status(401).json({ error: 'Autenticação da loja obrigatória.' });
      return;
    }
    const allowed =
      actor.role === 'master_admin' ||
      actor.role === 'operational_admin' ||
      (actor.role === 'store_owner' && actor.storeId === storeId);
    if (!allowed) {
      res.status(403).json({ error: 'Acesso negado aos pedidos desta loja.' });
      return;
    }
    const rows = db
      .prepare('SELECT * FROM app_orders WHERE store_id = ? ORDER BY created_at DESC LIMIT 200')
      .all(storeId) as unknown as AppOrderRow[];
    res.json({ orders: rows.map(serializeAppOrder) });
  });

  app.patch('/api/store/:storeId/orders/:orderId', async (req: Request, res: Response) => {
    const actor = await resolveRequestActorAsync(req);
    const storeId = String(req.params.storeId || '').trim();
    const orderId = String(req.params.orderId || '').trim();
    if (!actor) {
      res.status(401).json({ error: 'Autenticação obrigatória.' });
      return;
    }
    const allowed =
      actor.role === 'master_admin' ||
      (actor.role === 'store_owner' && actor.storeId === storeId);
    if (!allowed) {
      res.status(403).json({ error: 'Sem permissão para atualizar pedidos desta loja.' });
      return;
    }
    const existing = db
      .prepare('SELECT * FROM app_orders WHERE id = ? AND store_id = ?')
      .get(orderId, storeId) as unknown as AppOrderRow | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Pedido não encontrado nesta loja.' });
      return;
    }

    const validStatuses = new Set(['recebido', 'diagnostico', 'em_reparo', 'pronto', 'entregue', 'cancelado']);
    const nextStatus =
      typeof req.body?.status === 'string' && validStatuses.has(req.body.status)
        ? req.body.status
        : existing.status;
    const nextTotal =
      req.body?.total !== undefined && Number.isFinite(Number(req.body.total)) && Number(req.body.total) >= 0
        ? Number(req.body.total)
        : existing.total;
    const nextEstTime =
      typeof req.body?.estimatedTime === 'string' && req.body.estimatedTime.trim()
        ? req.body.estimatedTime.trim().slice(0, 60)
        : existing.estimated_time;
    const nextEstLabel =
      typeof req.body?.estimatedDeliveryLabel === 'string' && req.body.estimatedDeliveryLabel.trim()
        ? req.body.estimatedDeliveryLabel.trim().slice(0, 120)
        : existing.estimated_delivery_label;
    const nextNotes =
      typeof req.body?.internalNotes === 'string'
        ? req.body.internalNotes.slice(0, 1000)
        : existing.internal_notes;
    const nextQuoteNote =
      typeof req.body?.quoteNote === 'string'
        ? req.body.quoteNote.slice(0, 500)
        : existing.quote_note;
    const nextHistory = Array.isArray(req.body?.statusHistory)
      ? JSON.stringify(req.body.statusHistory)
      : existing.status_history_json;
    const now = new Date().toISOString();

    try {
      db.prepare(`
        UPDATE app_orders
        SET status = ?, total = ?, estimated_time = ?, estimated_delivery_label = ?,
            internal_notes = ?, quote_note = ?, status_history_json = ?, updated_at = ?
        WHERE id = ? AND store_id = ?
      `).run(
        nextStatus,
        nextTotal,
        nextEstTime,
        nextEstLabel,
        nextNotes,
        nextQuoteNote,
        nextHistory,
        now,
        orderId,
        storeId
      );
    } catch (err) {
      console.error('Erro ao atualizar pedido da loja:', err);
      res.status(500).json({ error: 'Não foi possível atualizar o pedido no banco de dados.' });
      return;
    }

    const updated = db
      .prepare('SELECT * FROM app_orders WHERE id = ?')
      .get(orderId) as unknown as AppOrderRow;
    res.json({ ok: true, order: serializeAppOrder(updated) });
  });

  app.get('/api/admin/orders', async (req: Request, res: Response) => {
    const actor = await authorizeAdminOrMasterAsync(req, res);
    if (!actor) return;
    const rows = db
      .prepare('SELECT * FROM app_orders ORDER BY created_at DESC LIMIT 200')
      .all() as unknown as AppOrderRow[];
    res.json({ orders: rows.map(serializeAppOrder) });
  });

  app.post('/api/support-tickets', async (req: Request, res: Response) => {
    const actor = await resolveRequestActorAsync(req);
    const subject = typeof req.body?.subject === 'string' ? req.body.subject.trim().slice(0, 140) : '';
    const message = typeof req.body?.message === 'string' ? req.body.message.trim().slice(0, 1000) : '';
    if (!subject || !message) {
      res.status(400).json({ error: 'Informe assunto e mensagem.' });
      return;
    }
    const id =
      typeof req.body?.id === 'string' && /^[a-zA-Z0-9_-]{3,80}$/.test(req.body.id.trim())
        ? req.body.id.trim()
        : `tkt-${Date.now()}`;
    const userId = actor?.uid
      ? actor.uid.slice(0, 80)
      : actor?.email
      ? actor.email.slice(0, 80)
      : typeof req.body?.userId === 'string'
      ? req.body.userId.trim().slice(0, 80)
      : 'guest';
    const userName = typeof req.body?.userName === 'string' && req.body.userName.trim() ? req.body.userName.trim().slice(0, 120) : 'Visitante Kora';
    const userRole = actor ? actor.role : typeof req.body?.userRole === 'string' ? req.body.userRole.trim().slice(0, 30) : 'cliente';
    const now = new Date().toISOString();

    try {
      db.prepare(`
        INSERT INTO app_support_tickets (id, user_id, user_name, user_role, subject, message, status, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, 'aberto', ?, ?)
        ON CONFLICT(id) DO NOTHING
      `).run(id, userId, userName, userRole, subject, message, now, now);
    } catch (err) {
      console.error('Erro ao salvar ticket de suporte:', err);
      res.status(500).json({ error: 'Não foi possível registrar o ticket de suporte.' });
      return;
    }

    res.status(201).json({
      ok: true,
      ticket: { id, userId, userName, userRole, subject, message, status: 'aberto', createdAt: now },
    });
  });

  app.get('/api/admin/support-tickets', async (req: Request, res: Response) => {
    const actor = await authorizeAdminOrMasterAsync(req, res, 'canManageSupport');
    if (!actor) return;
    const rows = db
      .prepare('SELECT * FROM app_support_tickets ORDER BY created_at DESC LIMIT 150')
      .all() as unknown as Array<{
      id: string;
      user_id: string;
      user_name: string;
      user_role: string;
      subject: string;
      message: string;
      status: 'aberto' | 'resolvido';
      created_at: string;
    }>;
    res.json({
      tickets: rows.map((r) => ({
        id: r.id,
        userId: r.user_id,
        userName: r.user_name,
        userRole: r.user_role,
        subject: r.subject,
        message: r.message,
        status: r.status,
        createdAt: r.created_at,
      })),
    });
  });

  app.patch('/api/admin/support-tickets/:id/resolve', async (req: Request, res: Response) => {
    const actor = await authorizeAdminOrMasterAsync(req, res, 'canManageSupport');
    if (!actor) return;
    const id = String(req.params.id || '').trim();
    const now = new Date().toISOString();
    try {
      db.prepare("UPDATE app_support_tickets SET status = 'resolvido', updated_at = ? WHERE id = ?").run(now, id);
    } catch (err) {
      console.error('Erro ao resolver ticket de suporte:', err);
      res.status(500).json({ error: 'Não foi possível atualizar o ticket de suporte.' });
      return;
    }
    res.json({ ok: true });
  });

  // =====================================================================
  // Public Banner Endpoint + Real-Time SSE Stream (Home Screen)
  // =====================================================================
  const bannerSseClients = new Set<Response>();
  const bannerSseCleanups = new Map<Response, () => void>();
  const configuredSseLimit = Number.parseInt(process.env.MAX_SSE_CLIENTS || '40', 10);
  const MAX_SSE_CLIENTS = Number.isFinite(configuredSseLimit) ? Math.max(5, Math.min(100, configuredSseLimit)) : 40;

  function broadcastActiveBanners() {
    if (bannerSseClients.size === 0) return;
    const payload = JSON.stringify({
      banners: listActiveBanners(),
      version: Date.now(),
    });
    const frame = `event: banners:updated\ndata: ${payload}\n\n`;
    for (const client of bannerSseClients) {
      if (client.destroyed || client.writableEnded) {
        bannerSseCleanups.get(client)?.();
        continue;
      }
      try {
        client.write(frame);
      } catch {
        bannerSseCleanups.get(client)?.();
        if (!client.writableEnded) client.destroy();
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
    req.setTimeout(0);
    res.setTimeout(0);
    res.flushHeaders?.();

    const initPayload = JSON.stringify({
      banners: listActiveBanners(),
      version: Date.now(),
    });
    res.write(`event: banners:init\ndata: ${initPayload}\n\n`);

    bannerSseClients.add(res);

    // A conexão SSE pertence à resposta, não ao ciclo de leitura do request.
    // IncomingMessage 'close' pode disparar assim que o GET termina de ser lido,
    // mesmo que a resposta continue aberta. Use ServerResponse 'close' para
    // liberar o heartbeat e o slot somente quando o cliente desconectar.
    let cleanedUp = false;
    let heartbeat: ReturnType<typeof setInterval> | undefined;
    let maxLifetime: ReturnType<typeof setTimeout> | undefined;
    const cleanup = () => {
      if (cleanedUp) return;
      cleanedUp = true;
      if (heartbeat) clearInterval(heartbeat);
      if (maxLifetime) clearTimeout(maxLifetime);
      bannerSseClients.delete(res);
      bannerSseCleanups.delete(res);
    };
    bannerSseCleanups.set(res, cleanup);
    heartbeat = setInterval(() => {
      if (res.destroyed || res.writableEnded) { cleanup(); return; }
      try { res.write(': keep-alive\\n\\n'); }
      catch { cleanup(); if (!res.writableEnded) res.destroy(); }
    }, 25000);
    maxLifetime = setTimeout(() => {
      if (!res.writableEnded && !res.destroyed) res.end();
      cleanup();
    }, 30 * 60 * 1000);
    res.on('close', cleanup);
    res.on('error', cleanup);
    req.on('aborted', cleanup);
  });

  app.get('/health', (_req: Request, res: Response) => {
    let sqlite = 'ok';
    try { db.prepare('SELECT 1 AS ok').get(); }
    catch (err) { sqlite = 'error'; console.error('[health] SQLite indisponível:', err); }
    const healthy = sqlite === 'ok';
    res.status(healthy ? 200 : 503).json({
      status: healthy ? 'ok' : 'degraded',
      uptimeSeconds: Math.floor(process.uptime()),
      memory: process.memoryUsage(),
      sqlite,
      firebaseAdminConfigured: Boolean(firebaseAdminApp),
      activeSseConnections: bannerSseClients.size,
      timestamp: new Date().toISOString(),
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
      if (ctaText.length > 60) {
        res.status(400).json({ error: 'A tag superior / CTA deve ter no máximo 60 caracteres.' });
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
      if (ctaText.length > 60) {
        res.status(400).json({ error: 'A tag superior / CTA deve ter no máximo 60 caracteres.' });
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
  // Store Products & Categories CRUD Endpoints (Aba Loja + Vitrine Sync)
  // =====================================================================
  function ensureCustomCategoryInDb(storeId: string, categoryName: string) {
    const normalized = categoryName.trim();
    if (!normalized) return;
    const isDefault = DEFAULT_PRODUCT_CATEGORIES.some(
      (c) => c.toLowerCase() === normalized.toLowerCase()
    );
    if (isDefault) return;
    const existing = db
      .prepare('SELECT id FROM store_product_categories WHERE store_id = ? AND lower(name) = lower(?)')
      .get(storeId, normalized) as { id: string } | undefined;
    if (!existing) {
      db.prepare(
        'INSERT INTO store_product_categories (id, store_id, name, created_at) VALUES (?, ?, ?, ?)'
      ).run(`cat-${crypto.randomUUID()}`, storeId, normalized, new Date().toISOString());
    }
  }

  app.get('/api/store-products', async (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    const storeId =
      typeof req.query.storeId === 'string' && req.query.storeId.trim()
        ? req.query.storeId.trim().slice(0, 80)
        : undefined;
    const includeOutOfStock = req.query.includeOutOfStock !== '0';
    const actor = await resolveRequestActorAsync(req);
    const inactiveStoreIds = getActiveManagedStoreIds();
    let products = listStoreProductsFromDb(storeId, includeOutOfStock);
    // Oculta produtos de lojas suspensas/pendentes/recusadas no marketplace público
    if (inactiveStoreIds && inactiveStoreIds.size > 0) {
      const canSeeAll = actor?.role === 'master_admin' || actor?.role === 'operational_admin';
      if (!canSeeAll) {
        products = products.filter(
          (p) => !inactiveStoreIds.has(p.storeId) || (actor?.role === 'store_owner' && actor.storeId === p.storeId)
        );
      }
    }
    res.json({
      products,
      categories: listStoreCategoriesFromDb(storeId),
    });
  });

  app.post('/api/store-products', handleMulterUpload, async (req: Request, res: Response) => {
    // 1. Autenticação obrigatória ANTES de confiar em qualquer dado do corpo
    const preActor = await resolveRequestActorAsync(req);
    if (!preActor) {
      res.status(401).json({ error: 'Autenticação obrigatória para cadastrar produtos.' });
      return;
    }

    const bodyStoreId = typeof req.body?.storeId === 'string' ? req.body.storeId.trim() : '';
    let effectiveStoreId = bodyStoreId;
    if (preActor.role === 'store_owner') {
      if (!preActor.storeId) {
        res.status(403).json({ error: 'Conta sem loja vinculada.' });
        return;
      }
      if (bodyStoreId && bodyStoreId !== preActor.storeId) {
        res.status(403).json({
          error: 'Acesso negado. Cada loja pode cadastrar produtos exclusivamente em seu próprio catálogo.',
        });
        return;
      }
      effectiveStoreId = preActor.storeId;
    }

    if (!effectiveStoreId || effectiveStoreId.length > 80 || !/^[a-zA-Z0-9_-]+$/.test(effectiveStoreId)) {
      res.status(400).json({ error: 'Identificador da loja inválido.' });
      return;
    }
    const actor = await authorizeStoreMutationAsync(req, res, effectiveStoreId);
    if (!actor) return;

    const storeId = effectiveStoreId;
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
    const condition = VALID_PRODUCT_CONDITIONS.has(rawCondition as 'Novo' | 'Lacrado' | 'Seminovo')
      ? (rawCondition as 'Novo' | 'Lacrado' | 'Seminovo')
      : 'Novo';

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

    let batteryHealth: number | null = null;
    if (
      condition === 'Seminovo' &&
      req.body?.batteryHealth !== undefined &&
      req.body?.batteryHealth !== ''
    ) {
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
        res.status(400).json({
          error: err instanceof Error ? err.message : 'Imagem do produto inválida.',
        });
        return;
      }
    }

    const id = `prod-${crypto.randomUUID()}`;
    const now = new Date().toISOString();

    try {
      db.exec('BEGIN IMMEDIATE');
      ensureCustomCategoryInDb(storeId, category);
      db.prepare(`
        INSERT INTO store_products (
          id, store_id, name, category, specs, description, condition, price,
          warranty_label, short_warranty, battery_health, image_url, stock_quantity,
          in_stock, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        id,
        storeId,
        name,
        category,
        specs,
        description || specs,
        condition,
        Number(price.toFixed(2)),
        warrantyLabel,
        shortWarranty,
        batteryHealth,
        imageUrl,
        rawStock,
        inStock ? 1 : 0,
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
      if (imageUrl) deleteLocalProductImage(imageUrl);
      console.error('Erro ao cadastrar produto:', err);
      res.status(500).json({ error: 'Não foi possível salvar o produto no banco de dados.' });
      return;
    }

    const created = db
      .prepare('SELECT * FROM store_products WHERE id = ?')
      .get(id) as unknown as StoreProductRow;
    res.status(201).json({
      product: mapStoreProductRow(created),
      products: listStoreProductsFromDb(),
      categories: listStoreCategoriesFromDb(),
    });
  });

  app.put('/api/store-products/:id', handleMulterUpload, async (req: Request, res: Response) => {
    // 1. Autenticação obrigatória antes de consultar ou revelar existência de registro
    const preActor = await resolveRequestActorAsync(req);
    if (!preActor) {
      res.status(401).json({ error: 'Autenticação obrigatória para editar produtos.' });
      return;
    }

    const id = String(req.params.id || '').trim();
    const existing = db
      .prepare('SELECT * FROM store_products WHERE id = ?')
      .get(id) as unknown as StoreProductRow | undefined;

    if (!existing) {
      res.status(404).json({ error: 'Produto não encontrado.' });
      return;
    }

    const actor = await authorizeStoreMutationAsync(req, res, existing.store_id);
    if (!actor) return;

    const reqStoreId = typeof req.body?.storeId === 'string' ? req.body.storeId.trim() : '';
    if (reqStoreId && reqStoreId !== existing.store_id) {
      res.status(403).json({ error: 'Este produto pertence a outra loja.' });
      return;
    }

    const name =
      typeof req.body?.name === 'string' ? req.body.name.trim() : existing.name;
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
        : existing.description;
    const specs =
      typeof req.body?.specs === 'string'
        ? req.body.specs.trim().slice(0, 200) || description.slice(0, 120)
        : description.slice(0, 120) || existing.specs;

    const rawCondition =
      typeof req.body?.condition === 'string' ? req.body.condition.trim() : existing.condition;
    const condition = VALID_PRODUCT_CONDITIONS.has(rawCondition as 'Novo' | 'Lacrado' | 'Seminovo')
      ? (rawCondition as 'Novo' | 'Lacrado' | 'Seminovo')
      : existing.condition;

    const price =
      req.body?.price !== undefined && req.body?.price !== ''
        ? Number(String(req.body.price).replace(',', '.'))
        : existing.price;
    if (!Number.isFinite(price) || price <= 0 || price > 1000000) {
      res.status(400).json({ error: 'Informe um preço válido maior que zero.' });
      return;
    }

    const stockQuantity =
      req.body?.stockQuantity !== undefined && req.body?.stockQuantity !== ''
        ? Number(req.body.stockQuantity)
        : existing.stock_quantity;
    if (
      !Number.isFinite(stockQuantity) ||
      !Number.isInteger(stockQuantity) ||
      stockQuantity < 0 ||
      stockQuantity > 99999
    ) {
      res.status(400).json({ error: 'Informe uma quantidade de estoque inteira entre 0 e 99.999.' });
      return;
    }

    const requestedInStock =
      req.body?.inStock !== undefined
        ? parseBooleanInput(req.body.inStock, existing.in_stock === 1)
        : existing.in_stock === 1;
    const inStock = stockQuantity > 0 ? requestedInStock : false;

    const warrantyLabel =
      typeof req.body?.warrantyLabel === 'string' && req.body.warrantyLabel.trim()
        ? req.body.warrantyLabel.trim().slice(0, 80)
        : existing.warranty_label;
    const shortWarranty = deriveShortWarranty(warrantyLabel);

    let batteryHealth: number | null = existing.battery_health;
    if (condition !== 'Seminovo') {
      batteryHealth = null;
    } else if (req.body?.batteryHealth !== undefined) {
      if (req.body.batteryHealth === '' || req.body.batteryHealth === null) {
        batteryHealth = null;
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
    let nextImageUrl = removeImage ? '' : existing.image_url;
    if (req.file) {
      try {
        nextImageUrl = saveUploadedProductImage(req.file);
      } catch (err) {
        res.status(400).json({
          error: err instanceof Error ? err.message : 'Imagem do produto inválida.',
        });
        return;
      }
    }

    const now = new Date().toISOString();
    try {
      db.exec('BEGIN IMMEDIATE');
      ensureCustomCategoryInDb(existing.store_id, category);
      db.prepare(`
        UPDATE store_products
        SET name = ?, category = ?, specs = ?, description = ?, condition = ?, price = ?,
            warranty_label = ?, short_warranty = ?, battery_health = ?, image_url = ?,
            stock_quantity = ?, in_stock = ?, updated_at = ?
        WHERE id = ? AND store_id = ?
      `).run(
        name,
        category,
        specs,
        description || specs,
        condition,
        Number(price.toFixed(2)),
        warrantyLabel,
        shortWarranty,
        batteryHealth,
        nextImageUrl,
        stockQuantity,
        inStock ? 1 : 0,
        now,
        id,
        existing.store_id
      );
      db.exec('COMMIT');
    } catch (err) {
      try {
        db.exec('ROLLBACK');
      } catch {
        // ignore
      }
      if (req.file && nextImageUrl && nextImageUrl !== existing.image_url) {
        deleteLocalProductImage(nextImageUrl);
      }
      console.error('Erro ao atualizar produto:', err);
      res.status(500).json({ error: 'Não foi possível atualizar o produto.' });
      return;
    }

    if (existing.image_url && existing.image_url !== nextImageUrl) {
      deleteLocalProductImage(existing.image_url);
    }

    const updated = db
      .prepare('SELECT * FROM store_products WHERE id = ?')
      .get(id) as unknown as StoreProductRow;
    res.json({
      product: mapStoreProductRow(updated),
      products: listStoreProductsFromDb(),
      categories: listStoreCategoriesFromDb(),
    });
  });

  app.patch('/api/store-products/:id', async (req: Request, res: Response) => {
    const preActor = await resolveRequestActorAsync(req);
    if (!preActor) {
      res.status(401).json({ error: 'Autenticação obrigatória para atualizar produtos.' });
      return;
    }

    const id = String(req.params.id || '').trim();
    const existing = db
      .prepare('SELECT * FROM store_products WHERE id = ?')
      .get(id) as unknown as StoreProductRow | undefined;

    if (!existing) {
      res.status(404).json({ error: 'Produto não encontrado.' });
      return;
    }

    const actor = await authorizeStoreMutationAsync(req, res, existing.store_id);
    if (!actor) return;

    const reqStoreId = typeof req.body?.storeId === 'string' ? req.body.storeId.trim() : '';
    if (reqStoreId && reqStoreId !== existing.store_id) {
      res.status(403).json({ error: 'Este produto pertence a outra loja.' });
      return;
    }

    let nextPrice = existing.price;
    if (req.body?.price !== undefined) {
      const candidate = Number(String(req.body.price).replace(',', '.'));
      if (!Number.isFinite(candidate) || candidate <= 0 || candidate > 1000000) {
        res.status(400).json({ error: 'Informe um preço válido maior que zero.' });
        return;
      }
      nextPrice = Number(candidate.toFixed(2));
    }

    let nextStock = existing.stock_quantity;
    if (req.body?.stockQuantity !== undefined) {
      const candidate = Number(req.body.stockQuantity);
      if (!Number.isFinite(candidate) || !Number.isInteger(candidate) || candidate < 0 || candidate > 99999) {
        res.status(400).json({ error: 'Quantidade de estoque inválida.' });
        return;
      }
      nextStock = candidate;
    }

    let nextInStock = existing.in_stock === 1;
    if (req.body?.inStock !== undefined) {
      nextInStock = parseBooleanInput(req.body.inStock, nextInStock);
      if (nextInStock && nextStock === 0 && req.body?.stockQuantity === undefined) {
        nextStock = 1;
      }
    } else if (req.body?.stockQuantity !== undefined) {
      nextInStock = nextStock > 0;
    }
    if (nextStock === 0) {
      nextInStock = false;
    }

    let nextCategory = existing.category;
    const categoryChanged =
      typeof req.body?.category === 'string' && req.body.category.trim().length >= 2;
    if (categoryChanged) {
      nextCategory = req.body.category.trim().slice(0, 40);
    }

    const now = new Date().toISOString();
    try {
      db.exec('BEGIN IMMEDIATE');
      if (categoryChanged) {
        ensureCustomCategoryInDb(existing.store_id, nextCategory);
      }
      db.prepare(`
        UPDATE store_products
        SET price = ?, stock_quantity = ?, in_stock = ?, category = ?, updated_at = ?
        WHERE id = ? AND store_id = ?
      `).run(nextPrice, nextStock, nextInStock ? 1 : 0, nextCategory, now, id, existing.store_id);
      db.exec('COMMIT');
    } catch (err) {
      try {
        db.exec('ROLLBACK');
      } catch {
        // ignore
      }
      console.error('Erro ao aplicar atualização parcial do produto:', err);
      res.status(500).json({ error: 'Não foi possível atualizar o produto no banco de dados.' });
      return;
    }

    const updated = db
      .prepare('SELECT * FROM store_products WHERE id = ?')
      .get(id) as unknown as StoreProductRow;
    res.json({
      product: mapStoreProductRow(updated),
      products: listStoreProductsFromDb(),
      categories: listStoreCategoriesFromDb(),
    });
  });

  app.delete('/api/store-products/:id', async (req: Request, res: Response) => {
    const preActor = await resolveRequestActorAsync(req);
    if (!preActor) {
      res.status(401).json({ error: 'Autenticação obrigatória para excluir produtos.' });
      return;
    }

    const id = String(req.params.id || '').trim();
    const existing = db
      .prepare('SELECT * FROM store_products WHERE id = ?')
      .get(id) as unknown as StoreProductRow | undefined;

    if (!existing) {
      res.status(404).json({ error: 'Produto não encontrado.' });
      return;
    }

    const actor = await authorizeStoreMutationAsync(req, res, existing.store_id);
    if (!actor) return;

    const reqStoreId =
      typeof req.query.storeId === 'string'
        ? req.query.storeId.trim()
        : typeof req.body?.storeId === 'string'
        ? req.body.storeId.trim()
        : '';
    if (reqStoreId && reqStoreId !== existing.store_id) {
      res.status(403).json({ error: 'Este produto pertence a outra loja.' });
      return;
    }

    try {
      db.prepare('DELETE FROM store_products WHERE id = ? AND store_id = ?').run(id, existing.store_id);
    } catch (err) {
      console.error('Erro ao excluir produto:', err);
      res.status(500).json({ error: 'Não foi possível excluir o produto no banco de dados.' });
      return;
    }

    if (existing.image_url) {
      deleteLocalProductImage(existing.image_url);
    }

    res.json({
      ok: true,
      products: listStoreProductsFromDb(),
      categories: listStoreCategoriesFromDb(),
    });
  });

  app.post('/api/store-products/categories', async (req: Request, res: Response) => {
    const preActor = await resolveRequestActorAsync(req);
    if (!preActor) {
      res.status(401).json({ error: 'Autenticação obrigatória para criar categorias.' });
      return;
    }

    const bodyStoreId = typeof req.body?.storeId === 'string' ? req.body.storeId.trim() : '';
    let storeId = bodyStoreId;
    if (preActor.role === 'store_owner') {
      if (!preActor.storeId) {
        res.status(403).json({ error: 'Conta sem loja vinculada.' });
        return;
      }
      if (bodyStoreId && bodyStoreId !== preActor.storeId) {
        res.status(403).json({
          error: 'Acesso negado. Cada loja pode criar categorias exclusivamente em seu próprio catálogo.',
        });
        return;
      }
      storeId = preActor.storeId;
    }

    if (!storeId || storeId.length > 80 || !/^[a-zA-Z0-9_-]+$/.test(storeId)) {
      res.status(400).json({ error: 'Identificador da loja inválido.' });
      return;
    }
    const actor = await authorizeStoreMutationAsync(req, res, storeId);
    if (!actor) return;

    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    if (name.length < 2 || name.length > 40) {
      res.status(400).json({ error: 'O nome da categoria deve ter entre 2 e 40 caracteres.' });
      return;
    }

    if (DEFAULT_PRODUCT_CATEGORIES.some((c) => c.toLowerCase() === name.toLowerCase())) {
      res.status(409).json({ error: 'Esta categoria padrão já existe na loja.' });
      return;
    }

    const duplicate = db
      .prepare('SELECT id FROM store_product_categories WHERE store_id = ? AND lower(name) = lower(?)')
      .get(storeId, name) as { id: string } | undefined;
    if (duplicate) {
      res.status(409).json({ error: 'Já existe uma categoria com este nome.' });
      return;
    }

    const id = `cat-${crypto.randomUUID()}`;
    const now = new Date().toISOString();
    try {
      db.prepare(
        'INSERT INTO store_product_categories (id, store_id, name, created_at) VALUES (?, ?, ?, ?)'
      ).run(id, storeId, name, now);
    } catch (err) {
      console.error('Erro ao criar categoria:', err);
      res.status(500).json({ error: 'Não foi possível salvar a categoria no banco de dados.' });
      return;
    }

    res.status(201).json({
      category: { id, storeId, name, createdAt: now },
      categories: listStoreCategoriesFromDb(),
    });
  });

  const handleUpdateStoreCategory = async (req: Request, res: Response) => {
    const preActor = await resolveRequestActorAsync(req);
    if (!preActor) {
      res.status(401).json({ error: 'Autenticação obrigatória para editar categorias.' });
      return;
    }

    const id = String(req.params.id || '').trim();
    const existing = db
      .prepare('SELECT * FROM store_product_categories WHERE id = ?')
      .get(id) as unknown as StoreCategoryRow | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Categoria não encontrada.' });
      return;
    }

    const actor = await authorizeStoreMutationAsync(req, res, existing.store_id);
    if (!actor) return;

    const reqStoreId = typeof req.body?.storeId === 'string' ? req.body.storeId.trim() : '';
    if (reqStoreId && reqStoreId !== existing.store_id) {
      res.status(403).json({ error: 'Esta categoria pertence a outra loja.' });
      return;
    }

    const nextName = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    if (nextName.length < 2 || nextName.length > 40) {
      res.status(400).json({ error: 'O nome da categoria deve ter entre 2 e 40 caracteres.' });
      return;
    }
    if (DEFAULT_PRODUCT_CATEGORIES.some((c) => c.toLowerCase() === nextName.toLowerCase())) {
      res.status(409).json({ error: 'Esta categoria padrão já existe na loja.' });
      return;
    }

    const duplicate = db
      .prepare(
        'SELECT id FROM store_product_categories WHERE store_id = ? AND lower(name) = lower(?) AND id != ?'
      )
      .get(existing.store_id, nextName, id) as { id: string } | undefined;
    if (duplicate) {
      res.status(409).json({ error: 'Já existe uma categoria com este nome.' });
      return;
    }

    const now = new Date().toISOString();
    try {
      db.exec('BEGIN IMMEDIATE');
      db.prepare('UPDATE store_product_categories SET name = ? WHERE id = ? AND store_id = ?').run(
        nextName,
        id,
        existing.store_id
      );
      db.prepare(
        'UPDATE store_products SET category = ?, updated_at = ? WHERE store_id = ? AND lower(category) = lower(?)'
      ).run(nextName, now, existing.store_id, existing.name);
      db.exec('COMMIT');
    } catch (err) {
      try {
        db.exec('ROLLBACK');
      } catch {
        // ignore
      }
      console.error('Erro ao atualizar categoria:', err);
      res.status(500).json({ error: 'Não foi possível atualizar a categoria no banco de dados.' });
      return;
    }

    res.json({
      ok: true,
      category: {
        id: existing.id,
        storeId: existing.store_id,
        name: nextName,
        createdAt: existing.created_at,
      },
      products: listStoreProductsFromDb(),
      categories: listStoreCategoriesFromDb(),
    });
  };

  app.put('/api/store-products/categories/:id', handleUpdateStoreCategory);
  app.patch('/api/store-products/categories/:id', handleUpdateStoreCategory);

  app.delete('/api/store-products/categories/:id', async (req: Request, res: Response) => {
    const preActor = await resolveRequestActorAsync(req);
    if (!preActor) {
      res.status(401).json({ error: 'Autenticação obrigatória para excluir categorias.' });
      return;
    }

    const id = String(req.params.id || '').trim();
    const existing = db
      .prepare('SELECT * FROM store_product_categories WHERE id = ?')
      .get(id) as unknown as StoreCategoryRow | undefined;

    if (!existing) {
      res.status(404).json({ error: 'Categoria não encontrada.' });
      return;
    }

    const actor = await authorizeStoreMutationAsync(req, res, existing.store_id);
    if (!actor) return;

    const reqStoreId =
      typeof req.query.storeId === 'string'
        ? req.query.storeId.trim()
        : typeof req.body?.storeId === 'string'
        ? req.body.storeId.trim()
        : '';
    if (reqStoreId && reqStoreId !== existing.store_id) {
      res.status(403).json({ error: 'Esta categoria pertence a outra loja.' });
      return;
    }

    const now = new Date().toISOString();
    try {
      db.exec('BEGIN IMMEDIATE');
      db.prepare(
        'UPDATE store_products SET category = ?, updated_at = ? WHERE store_id = ? AND lower(category) = lower(?)'
      ).run('Acessório', now, existing.store_id, existing.name);
      db.prepare('DELETE FROM store_product_categories WHERE id = ? AND store_id = ?').run(
        id,
        existing.store_id
      );
      db.exec('COMMIT');
    } catch (err) {
      try {
        db.exec('ROLLBACK');
      } catch {
        // ignore
      }
      console.error('Erro ao excluir categoria:', err);
      res.status(500).json({ error: 'Não foi possível excluir a categoria.' });
      return;
    }

    res.json({
      ok: true,
      products: listStoreProductsFromDb(),
      categories: listStoreCategoriesFromDb(),
    });
  });

  // =====================================================================
  // Public Order Tracking (PIN 4 digits, 5-attempt lockout, delivery expiry, client linking)
  // =====================================================================
  interface OrderTrackingRow {
    order_id: string;
    order_code: string;
    store_id: string;
    store_name: string;
    store_whatsapp: string;
    client_name: string;
    client_phone: string;
    cliente_id: string | null;
    service_name: string;
    device_model: string;
    delivery_mode: string;
    estimated_delivery_label: string;
    total: number;
    status: string;
    status_history_json: string;
    pin: string | null;
    pin_expira_em: string | null;
    failed_attempts: number;
    last_whatsapp_stage: string | null;
    last_whatsapp_sent_at: string | null;
    created_at: string;
    updated_at: string;
  }

  interface StoreClientRow {
    id: string;
    store_id: string;
    name: string;
    whatsapp: string;
    created_at: string;
    updated_at: string;
  }

  const MAX_PIN_ATTEMPTS = 5;
  const VALID_TRACKING_STATUSES = new Set([
    'recebido',
    'diagnostico',
    'em_reparo',
    'pronto',
    'entregue',
    'cancelado',
  ]);

  function normalizePhoneDigits(raw: unknown): string {
    return typeof raw === 'string' ? raw.replace(/\D/g, '').slice(0, 15) : '';
  }

  function generateUniqueServerPin(excludeOrderId?: string): string {
    for (let i = 0; i < 60; i++) {
      const candidate = String(crypto.randomInt(0, 10000)).padStart(4, '0');
      const conflict = excludeOrderId
        ? db
            .prepare('SELECT order_id FROM order_tracking WHERE pin = ? AND order_id != ?')
            .get(candidate, excludeOrderId)
        : db.prepare('SELECT order_id FROM order_tracking WHERE pin = ?').get(candidate);
      if (!conflict) return candidate;
    }
    return String(crypto.randomInt(1000, 10000));
  }

  function isPinExpired(row: OrderTrackingRow): boolean {
    if (row.status === 'entregue' || row.status === 'cancelado') return true;
    if (row.pin_expira_em) {
      const expMs = Date.parse(row.pin_expira_em);
      if (!Number.isNaN(expMs) && expMs <= Date.now()) return true;
    }
    return false;
  }

  function parseHistoryJson(raw: string): Array<{ status: string; timestamp: string; note?: string }> {
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  app.post('/api/order-tracking/sync', async (req: Request, res: Response) => {
    const orderId = typeof req.body?.orderId === 'string' ? req.body.orderId.trim().slice(0, 128) : '';
    const orderCode =
      typeof req.body?.orderCode === 'string'
        ? req.body.orderCode.replace(/^#/, '').trim().slice(0, 24)
        : '';
    const storeId = typeof req.body?.storeId === 'string' ? req.body.storeId.trim().slice(0, 128) : '';
    const storeName =
      typeof req.body?.storeName === 'string' ? req.body.storeName.trim().slice(0, 100) : '';
    const storeWhatsapp = normalizePhoneDigits(req.body?.storeWhatsapp);
    const clientName =
      typeof req.body?.clientName === 'string' ? req.body.clientName.trim().slice(0, 100) : 'Cliente';
    const incomingPhone = normalizePhoneDigits(req.body?.clientPhone);
    const serviceName =
      typeof req.body?.serviceName === 'string' ? req.body.serviceName.trim().slice(0, 140) : 'Serviço';
    const deviceModel =
      typeof req.body?.deviceModel === 'string' ? req.body.deviceModel.trim().slice(0, 100) : 'Aparelho';
    const deliveryMode = req.body?.deliveryMode === 'entrega' ? 'entrega' : 'retirada';
    const estimatedDeliveryLabel =
      typeof req.body?.estimatedDeliveryLabel === 'string'
        ? req.body.estimatedDeliveryLabel.trim().slice(0, 100)
        : '';
    const total = Number.isFinite(Number(req.body?.total)) ? Math.max(0, Number(req.body.total)) : 0;
    const rawStatus = typeof req.body?.status === 'string' ? req.body.status.trim() : 'recebido';
    const status = VALID_TRACKING_STATUSES.has(rawStatus) ? rawStatus : 'recebido';
    const statusHistoryJson = JSON.stringify(
      Array.isArray(req.body?.statusHistory) ? req.body.statusHistory.slice(0, 20) : []
    );

    if (!orderId || !orderCode || !storeId || !storeName) {
      res.status(400).json({ error: 'Dados obrigatórios do pedido ausentes para sincronização.' });
      return;
    }

    const actor = await authorizeStoreMutationAsync(req, res, storeId);
    if (!actor) return;

    const existing = db
      .prepare('SELECT * FROM order_tracking WHERE order_id = ? OR order_code = ?')
      .get(orderId, orderCode) as unknown as OrderTrackingRow | undefined;

    const now = new Date().toISOString();

    let resolvedPin: string | null = existing?.pin ?? null;
    const requestedPin =
      typeof req.body?.pin === 'string' && /^\d{4}$/.test(req.body.pin.trim())
        ? req.body.pin.trim()
        : null;

    if (!resolvedPin && requestedPin) {
      const pinTaken = db
        .prepare('SELECT order_id FROM order_tracking WHERE pin = ? AND order_id != ?')
        .get(requestedPin, orderId);
      resolvedPin = pinTaken ? generateUniqueServerPin(orderId) : requestedPin;
    } else if (!resolvedPin && req.body?.generatePin === true) {
      resolvedPin = generateUniqueServerPin(orderId);
    }

    let resolvedExpiry: string | null = existing?.pin_expira_em ?? null;
    if (status === 'entregue' || status === 'cancelado') {
      resolvedExpiry = resolvedExpiry ?? now;
    } else if (typeof req.body?.pin_expira_em === 'string' && req.body.pin_expira_em.trim()) {
      resolvedExpiry = req.body.pin_expira_em.trim().slice(0, 64);
    }

    const incomingClienteId =
      typeof req.body?.cliente_id === 'string' && req.body.cliente_id.trim()
        ? req.body.cliente_id.trim().slice(0, 128)
        : null;
    const resolvedClienteId = existing?.cliente_id ?? incomingClienteId;
    const resolvedPhone = existing?.client_phone || incomingPhone;

    try {
      if (existing) {
        db.prepare(
          `UPDATE order_tracking
           SET order_code = ?, store_id = ?, store_name = ?, store_whatsapp = ?,
               client_name = ?, client_phone = ?, cliente_id = ?, service_name = ?,
               device_model = ?, delivery_mode = ?, estimated_delivery_label = ?,
               total = ?, status = ?, status_history_json = ?, pin = ?,
               pin_expira_em = ?, updated_at = ?
           WHERE order_id = ?`
        ).run(
          orderCode,
          storeId,
          storeName,
          storeWhatsapp || existing.store_whatsapp,
          clientName,
          resolvedPhone,
          resolvedClienteId,
          serviceName,
          deviceModel,
          deliveryMode,
          estimatedDeliveryLabel,
          total,
          status,
          statusHistoryJson,
          resolvedPin,
          resolvedExpiry,
          now,
          existing.order_id
        );
      } else {
        db.prepare(
          `INSERT INTO order_tracking (
            order_id, order_code, store_id, store_name, store_whatsapp,
            client_name, client_phone, cliente_id, service_name, device_model,
            delivery_mode, estimated_delivery_label, total, status,
            status_history_json, pin, pin_expira_em, failed_attempts,
            created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)`
        ).run(
          orderId,
          orderCode,
          storeId,
          storeName,
          storeWhatsapp,
          clientName,
          resolvedPhone,
          resolvedClienteId,
          serviceName,
          deviceModel,
          deliveryMode,
          estimatedDeliveryLabel,
          total,
          status,
          statusHistoryJson,
          resolvedPin,
          resolvedExpiry,
          now,
          now
        );
      }
    } catch (err) {
      console.error('Erro ao sincronizar acompanhamento do pedido:', err);
      res.status(500).json({ error: 'Falha ao sincronizar acompanhamento do pedido.' });
      return;
    }

    res.json({
      ok: true,
      pin: resolvedPin ?? undefined,
      pin_expira_em: resolvedExpiry,
      cliente_id: resolvedClienteId,
    });
  });

  app.get('/api/order-tracking/:code', (req: Request, res: Response) => {
    const code = String(req.params.code || '').replace(/^#/, '').trim();
    if (!code || code.length > 24) {
      res.status(400).json({ error: 'Código do pedido inválido.' });
      return;
    }
    const row = db
      .prepare('SELECT * FROM order_tracking WHERE lower(order_code) = lower(?)')
      .get(code) as unknown as OrderTrackingRow | undefined;
    if (!row) {
      res.status(404).json({ error: 'Pedido não encontrado. Verifique o link enviado pela loja.' });
      return;
    }

    const expired = isPinExpired(row);
    const locked = row.failed_attempts >= MAX_PIN_ATTEMPTS;

    res.setHeader('Cache-Control', 'no-store');
    res.json({
      ok: true,
      meta: {
        orderId: row.order_id,
        orderCode: row.order_code,
        storeId: row.store_id,
        storeName: row.store_name,
        storeWhatsapp: row.store_whatsapp,
        expired,
        locked,
        remainingAttempts: Math.max(0, MAX_PIN_ATTEMPTS - row.failed_attempts),
        hasPin: Boolean(row.pin),
      },
    });
  });

  app.post('/api/order-tracking/:code/verify', (req: Request, res: Response) => {
    const code = String(req.params.code || '').replace(/^#/, '').trim();
    const submittedPin = typeof req.body?.pin === 'string' ? req.body.pin.replace(/\D/g, '') : '';
    const submittedWhatsapp = normalizePhoneDigits(req.body?.whatsapp);

    if (!code || code.length > 24) {
      res.status(400).json({ ok: false, error: 'Código do pedido inválido.' });
      return;
    }
    if (!/^\d{4}$/.test(submittedPin)) {
      res.status(400).json({ ok: false, error: 'Informe os 4 dígitos do PIN enviado pela loja.' });
      return;
    }
    if (submittedWhatsapp.length < 10 || submittedWhatsapp.length > 13) {
      res.status(400).json({
        ok: false,
        error: 'Informe um número de WhatsApp válido com DDD para receber avisos.',
      });
      return;
    }

    const row = db
      .prepare('SELECT * FROM order_tracking WHERE lower(order_code) = lower(?)')
      .get(code) as unknown as OrderTrackingRow | undefined;

    if (!row) {
      res.status(404).json({ ok: false, error: 'Pedido não encontrado.' });
      return;
    }

    if (isPinExpired(row)) {
      res.status(410).json({
        ok: false,
        expired: true,
        error: 'Este PIN expirou porque o pedido já foi entregue.',
      });
      return;
    }

    if (row.failed_attempts >= MAX_PIN_ATTEMPTS) {
      res.status(423).json({
        ok: false,
        locked: true,
        remainingAttempts: 0,
        error: 'PIN bloqueado após 5 tentativas incorretas. Fale com a loja para continuar.',
      });
      return;
    }

    if (!row.pin || !safeEqualStrings(submittedPin, row.pin)) {
      const nextAttempts = row.failed_attempts + 1;
      const now = new Date().toISOString();
      db.prepare('UPDATE order_tracking SET failed_attempts = ?, updated_at = ? WHERE order_id = ?').run(
        nextAttempts,
        now,
        row.order_id
      );
      const remaining = Math.max(0, MAX_PIN_ATTEMPTS - nextAttempts);
      if (nextAttempts >= MAX_PIN_ATTEMPTS) {
        res.status(423).json({
          ok: false,
          locked: true,
          remainingAttempts: 0,
          error: 'PIN bloqueado após 5 tentativas incorretas. Fale com a loja para obter ajuda.',
        });
        return;
      }
      res.status(401).json({
        ok: false,
        locked: false,
        remainingAttempts: remaining,
        error: `PIN incorreto. Você ainda tem ${remaining} ${remaining === 1 ? 'tentativa' : 'tentativas'}.`,
      });
      return;
    }

    // PIN validado: cria ou vincula o cliente à loja e atualiza cliente_id no pedido
    const now = new Date().toISOString();
    let existingClient = db
      .prepare('SELECT * FROM store_clients WHERE store_id = ? AND whatsapp = ?')
      .get(row.store_id, submittedWhatsapp) as unknown as StoreClientRow | undefined;

    let createdClient = false;
    let clienteId = existingClient?.id ?? '';

    if (!existingClient) {
      clienteId = `cli-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
      db.prepare(
        `INSERT INTO store_clients (id, store_id, name, whatsapp, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?)`
      ).run(clienteId, row.store_id, row.client_name, submittedWhatsapp, now, now);
      createdClient = true;
    } else {
      db.prepare('UPDATE store_clients SET updated_at = ? WHERE id = ?').run(now, existingClient.id);
    }

    db.prepare(
      `UPDATE order_tracking
       SET failed_attempts = 0, cliente_id = ?, client_phone = ?, updated_at = ?
       WHERE order_id = ?`
    ).run(clienteId, submittedWhatsapp, now, row.order_id);

    res.json({
      ok: true,
      cliente_id: clienteId,
      createdClient,
      order: {
        orderId: row.order_id,
        orderCode: row.order_code,
        storeId: row.store_id,
        storeName: row.store_name,
        storeWhatsapp: row.store_whatsapp,
        clientName: row.client_name,
        clientPhone: submittedWhatsapp,
        cliente_id: clienteId,
        serviceName: row.service_name,
        deviceModel: row.device_model,
        deliveryMode: row.delivery_mode === 'entrega' ? 'entrega' : 'retirada',
        estimatedDeliveryLabel: row.estimated_delivery_label,
        total: row.total,
        status: row.status,
        pin_expira_em: row.pin_expira_em,
        statusHistory: parseHistoryJson(row.status_history_json),
        updatedAt: now,
      },
    });
  });

  app.post('/api/order-tracking/:code/notify', async (req: Request, res: Response) => {
    const code = String(req.params.code || '').replace(/^#/, '').trim();
    const stage = typeof req.body?.stage === 'string' ? req.body.stage.trim() : '';
    if (!code || !VALID_TRACKING_STATUSES.has(stage)) {
      res.status(400).json({ ok: false, error: 'Parâmetros inválidos para registro de envio.' });
      return;
    }
    const existing = db
      .prepare('SELECT store_id FROM order_tracking WHERE lower(order_code) = lower(?)')
      .get(code) as { store_id?: string } | undefined;
    if (!existing?.store_id) {
      res.status(404).json({ ok: false, error: 'Pedido não encontrado.' });
      return;
    }
    const actor = await authorizeStoreMutationAsync(req, res, existing.store_id);
    if (!actor) return;
    const now = new Date().toISOString();
    try {
      db.prepare(
        `UPDATE order_tracking
         SET last_whatsapp_stage = ?, last_whatsapp_sent_at = ?, updated_at = ?
         WHERE lower(order_code) = lower(?)`
      ).run(stage, now, now, code);
    } catch (err) {
      console.error('Erro ao registrar notificação de acompanhamento:', err);
      res.status(500).json({ ok: false, error: 'Falha ao registrar envio da notificação.' });
      return;
    }
    res.json({ ok: true, sentAt: now });
  });

  // =====================================================================
  // DESTAQUES — STORIES DE LOJAS E CAMPANHAS PATROCINADAS
  // =====================================================================
  interface StoreStoryRow {
    id: string;
    store_id: string;
    owner_id: string;
    store_name: string;
    media_type: 'image' | 'video';
    media_url: string;
    content_category: 'celular' | 'acessorio' | 'promocao' | 'servico' | 'oferta';
    title: string;
    caption: string;
    price: number | null;
    cta_label: string;
    views_count: number;
    active: number;
    created_at: string;
    expires_at: string;
  }

  interface HighlightCampaignRow {
    id: string;
    store_id: string;
    store_name: string;
    position: number;
    priority: number;
    status: 'ativa' | 'pausada' | 'encerrada';
    starts_at: string;
    ends_at: string;
    period_days: number;
    price: number;
    payment_status: 'pendente' | 'pago' | 'isento' | 'cancelado';
    payment_amount: number;
    payment_method: string;
    paid_at: string | null;
    notes: string;
    created_by: string;
    created_at: string;
    updated_at: string;
  }

  interface HighlightPricingRow {
    id: string;
    label: string;
    position_min: number;
    position_max: number;
    period_days: number;
    price: number;
    active: number;
    updated_at: string;
  }

  const VALID_STORY_CATEGORIES = new Set(['celular', 'acessorio', 'promocao', 'servico', 'oferta']);
  const VALID_CAMPAIGN_STATUSES = new Set(['ativa', 'pausada', 'encerrada']);
  const VALID_PAYMENT_STATUSES = new Set(['pendente', 'pago', 'isento', 'cancelado']);

  function mapStoryRow(row: StoreStoryRow) {
    return {
      id: row.id,
      storeId: row.store_id,
      ownerId: row.owner_id,
      storeName: row.store_name,
      mediaType: row.media_type === 'video' ? 'video' : 'image',
      mediaUrl: row.media_url,
      contentCategory: VALID_STORY_CATEGORIES.has(row.content_category)
        ? row.content_category
        : 'promocao',
      title: row.title,
      caption: row.caption,
      price: typeof row.price === 'number' && Number.isFinite(row.price) ? row.price : null,
      ctaLabel: row.cta_label || 'Ver loja',
      viewsCount: Math.max(0, Number(row.views_count || 0)),
      active: row.active === 1,
      createdAt: row.created_at,
      expiresAt: row.expires_at,
    };
  }

  function mapCampaignRow(row: HighlightCampaignRow) {
    return {
      id: row.id,
      storeId: row.store_id,
      storeName: row.store_name,
      position: row.position,
      priority: row.priority,
      status: row.status,
      startsAt: row.starts_at,
      endsAt: row.ends_at,
      periodDays: row.period_days,
      price: Number(row.price || 0),
      paymentStatus: row.payment_status,
      paymentAmount: Number(row.payment_amount || 0),
      paymentMethod: row.payment_method || '',
      paidAt: row.paid_at,
      notes: row.notes || '',
      createdBy: row.created_by || '',
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  }

  function mapPricingRow(row: HighlightPricingRow) {
    return {
      id: row.id,
      label: row.label,
      positionMin: row.position_min,
      positionMax: row.position_max,
      periodDays: row.period_days,
      price: Number(row.price || 0),
      active: row.active === 1,
      updatedAt: row.updated_at,
    };
  }

  function sanitizeStoryMediaUrl(raw: unknown): string | null {
    if (typeof raw !== 'string') return null;
    const trimmed = raw.trim();
    if (!trimmed || trimmed.length > 600) return null;
    if (trimmed.startsWith('/uploads/stories/') && /^\/uploads\/stories\/[a-zA-Z0-9._-]+$/.test(trimmed)) {
      return trimmed;
    }
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol === 'https:') {
        return parsed.toString();
      }
    } catch {
      return null;
    }
    return null;
  }

  function sweepExpiredHighlights() {
    const nowIso = new Date().toISOString();
    try {
      db.prepare('UPDATE store_stories SET active = 0 WHERE active = 1 AND expires_at <= ?').run(nowIso);
      db.prepare(
        "UPDATE highlight_campaigns SET status = 'encerrada', updated_at = ? WHERE status = 'ativa' AND ends_at <= ?"
      ).run(nowIso, nowIso);
    } catch {
      // Non-blocking expiry sweep
    }
  }

  // Public feed for Client Home Carousel "Destaques"
  app.get('/api/highlights', (req: Request, res: Response) => {
    sweepExpiredHighlights();
    const nowIso = new Date().toISOString();
    const inactiveStores = getActiveManagedStoreIds();
    const rawViewerKey = typeof req.query.viewerKey === 'string' ? req.query.viewerKey.trim().slice(0, 128) : '';

    const storyRows = db
      .prepare(
        `SELECT * FROM store_stories
         WHERE active = 1 AND expires_at > ?
         ORDER BY created_at DESC`
      )
      .all(nowIso) as unknown as StoreStoryRow[];

    const campaignRows = db
      .prepare(
        `SELECT * FROM highlight_campaigns
         WHERE status = 'ativa' AND starts_at <= ? AND ends_at > ?
         ORDER BY position ASC, priority DESC, created_at ASC`
      )
      .all(nowIso, nowIso) as unknown as HighlightCampaignRow[];

    const pricingRows = db
      .prepare(
        `SELECT * FROM highlight_pricing
         WHERE active = 1
         ORDER BY position_min ASC, period_days ASC`
      )
      .all() as unknown as HighlightPricingRow[];

    const stories = storyRows
      .filter((r) => !inactiveStores || !inactiveStores.has(r.store_id))
      .map(mapStoryRow);

    const campaigns = campaignRows
      .filter((c) => !inactiveStores || !inactiveStores.has(c.store_id))
      .map(mapCampaignRow);

    let viewedStoryIds: string[] = [];
    if (rawViewerKey) {
      const viewedRows = db
        .prepare('SELECT story_id FROM story_views WHERE viewer_key = ?')
        .all(rawViewerKey) as Array<{ story_id: string }>;
      viewedStoryIds = viewedRows.map((v) => v.story_id);
    }

    res.json({
      stories,
      campaigns,
      pricing: pricingRows.map(mapPricingRow),
      viewedStoryIds,
      serverTime: nowIso,
    });
  });

  // Record unique Story view (deduplicated per viewerKey)
  app.post('/api/stories/:id/view', async (req: Request, res: Response) => {
    const storyId = String(req.params.id || '').trim();
    if (!storyId || storyId.length > 128) {
      res.status(400).json({ error: 'ID do Story inválido.' });
      return;
    }

    const existing = db
      .prepare('SELECT * FROM store_stories WHERE id = ?')
      .get(storyId) as unknown as StoreStoryRow | undefined;

    if (!existing) {
      res.status(404).json({ error: 'Story não encontrado.' });
      return;
    }

    const actor = await resolveRequestActorAsync(req).catch(() => null);
    const bodyKey = typeof req.body?.viewerKey === 'string' ? req.body.viewerKey.trim().slice(0, 128) : '';
    const fallbackHash = crypto
      .createHash('sha256')
      .update(`${req.ip || 'anon'}|${String(req.headers['user-agent'] || '').slice(0, 120)}`)
      .digest('hex')
      .slice(0, 32);
    const viewerKey = actor?.email ? `usr:${actor.email}` : bodyKey || `anon:${fallbackHash}`;
    const nowIso = new Date().toISOString();

    let alreadyViewed = false;
    let viewsCount = existing.views_count;

    try {
      db.exec('BEGIN IMMEDIATE');
      const insertRes = db
        .prepare(
          `INSERT OR IGNORE INTO story_views (story_id, viewer_key, store_id, viewed_at)
           VALUES (?, ?, ?, ?)`
        )
        .run(storyId, viewerKey, existing.store_id, nowIso);

      if (insertRes.changes > 0) {
        db.prepare('UPDATE store_stories SET views_count = views_count + 1 WHERE id = ?').run(storyId);
        viewsCount = existing.views_count + 1;
      } else {
        alreadyViewed = true;
      }
      db.exec('COMMIT');
    } catch (err) {
      try {
        db.exec('ROLLBACK');
      } catch {
        // ignore
      }
      console.error('Erro ao registrar visualização do Story:', err);
      res.status(500).json({ error: 'Não foi possível registrar a visualização.' });
      return;
    }

    res.json({
      ok: true,
      storyId,
      viewsCount,
      alreadyViewed,
    });
  });

  // Store Admin: list own store Stories, views and read-only sponsorship status
  app.get('/api/store/:storeId/highlights', async (req: Request, res: Response) => {
    sweepExpiredHighlights();
    const storeId = String(req.params.storeId || '').trim();
    if (!storeId) {
      res.status(400).json({ error: 'Loja não informada.' });
      return;
    }
    const actor = await authorizeStoreMutationAsync(req, res, storeId);
    if (!actor) return;

    const nowIso = new Date().toISOString();
    const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();

    const storyRows = db
      .prepare(
        `SELECT * FROM store_stories
         WHERE store_id = ? AND created_at >= ?
         ORDER BY created_at DESC`
      )
      .all(storeId, thirtyDaysAgo) as unknown as StoreStoryRow[];

    const campaignRows = db
      .prepare(
        `SELECT * FROM highlight_campaigns
         WHERE store_id = ?
         ORDER BY created_at DESC`
      )
      .all(storeId) as unknown as HighlightCampaignRow[];

    const stories = storyRows.map(mapStoryRow);
    const activeStories = stories.filter((s) => s.active && s.expiresAt > nowIso);
    const totalViews = stories.reduce((acc, s) => acc + s.viewsCount, 0);

    res.json({
      storeId,
      stories,
      activeCount: activeStories.length,
      totalViews,
      campaigns: campaignRows.map(mapCampaignRow),
      serverTime: nowIso,
    });
  });

  // Store Admin (or Master): publish new Story (24h lifetime)
  app.post('/api/stories', handleStoryMulterUpload, async (req: Request, res: Response) => {
    const preActor = await resolveRequestActorAsync(req);
    if (!preActor) {
      res.status(401).json({ error: 'Autenticação obrigatória para publicar Stories.' });
      return;
    }

    const requestedStoreId = typeof req.body?.storeId === 'string' ? req.body.storeId.trim() : '';
    const targetStoreId =
      preActor.role === 'store_owner' && preActor.storeId
        ? requestedStoreId && requestedStoreId !== preActor.storeId
          ? requestedStoreId // let authorizeStoreMutationAsync reject with 403
          : preActor.storeId
        : requestedStoreId;

    if (!targetStoreId) {
      res.status(400).json({ error: 'Identificador da loja é obrigatório.' });
      return;
    }

    const actor = await authorizeStoreMutationAsync(req, res, targetStoreId);
    if (!actor) return;

    const title = typeof req.body?.title === 'string' ? req.body.title.trim().slice(0, 90) : '';
    const caption = typeof req.body?.caption === 'string' ? req.body.caption.trim().slice(0, 280) : '';
    const rawCat = typeof req.body?.contentCategory === 'string' ? req.body.contentCategory.trim() : 'promocao';
    const contentCategory = VALID_STORY_CATEGORIES.has(rawCat)
      ? (rawCat as StoreStoryRow['content_category'])
      : 'promocao';
    const ctaLabel =
      typeof req.body?.ctaLabel === 'string' && req.body.ctaLabel.trim()
        ? req.body.ctaLabel.trim().slice(0, 40)
        : 'Ver loja';

    let parsedPrice: number | null = null;
    if (req.body?.price !== undefined && req.body?.price !== null && String(req.body.price).trim() !== '') {
      const n = Number(String(req.body.price).replace(',', '.'));
      if (!Number.isFinite(n) || n < 0 || n > 999999) {
        res.status(400).json({ error: 'Informe um preço válido para o Story.' });
        return;
      }
      parsedPrice = n;
    }

    if (!title || title.length < 2) {
      res.status(400).json({ error: 'Informe um título para o Story (mínimo 2 caracteres).' });
      return;
    }

    let mediaType: 'image' | 'video' = 'image';
    let mediaUrl = '';

    if (req.file) {
      try {
        const saved = saveUploadedStoryMedia(req.file);
        mediaType = saved.mediaType;
        mediaUrl = saved.mediaUrl;
      } catch (err) {
        res.status(400).json({
          error: err instanceof Error ? err.message : 'Arquivo de mídia inválido.',
        });
        return;
      }
    } else {
      const safeUrl = sanitizeStoryMediaUrl(req.body?.mediaUrl);
      if (!safeUrl) {
        res.status(400).json({
          error: 'Envie uma foto/vídeo ou informe uma URL HTTPS válida para o Story.',
        });
        return;
      }
      mediaUrl = safeUrl;
      mediaType = req.body?.mediaType === 'video' ? 'video' : 'image';
    }

    const managedStore = db
      .prepare('SELECT name FROM managed_stores WHERE id = ?')
      .get(targetStoreId) as { name?: string } | undefined;
    const storeName =
      managedStore?.name ||
      (typeof req.body?.storeName === 'string' && req.body.storeName.trim()
        ? req.body.storeName.trim().slice(0, 100)
        : 'Loja Kora');

    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const expiresIso = new Date(nowMs + 24 * 60 * 60 * 1000).toISOString();
    const storyId = `story-${crypto.randomUUID()}`;
    const ownerId = actor.email || targetStoreId;

    try {
      db.prepare(
        `INSERT INTO store_stories (
          id, store_id, owner_id, store_name, media_type, media_url,
          content_category, title, caption, price, cta_label,
          views_count, active, created_at, expires_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 1, ?, ?)`
      ).run(
        storyId,
        targetStoreId,
        ownerId,
        storeName,
        mediaType,
        mediaUrl,
        contentCategory,
        title,
        caption,
        parsedPrice,
        ctaLabel,
        nowIso,
        expiresIso
      );
    } catch (err) {
      if (req.file) deleteLocalStoryMedia(mediaUrl);
      console.error('Erro ao publicar Story:', err);
      res.status(500).json({ error: 'Não foi possível publicar o Story.' });
      return;
    }

    recordAuditLog({
      actorRole: actor.role,
      actorEmail: actor.email,
      action: 'story_published',
      targetType: 'store_story',
      targetId: storyId,
      details: `Story publicado para ${storeName} (${contentCategory}): "${title}"`,
    });

    const created = db
      .prepare('SELECT * FROM store_stories WHERE id = ?')
      .get(storyId) as unknown as StoreStoryRow;

    res.status(201).json({ story: mapStoryRow(created) });
  });

  // Store Admin (own store only) or Master: delete Story
  app.delete('/api/stories/:id', async (req: Request, res: Response) => {
    const preActor = await resolveRequestActorAsync(req);
    if (!preActor) {
      res.status(401).json({ error: 'Autenticação obrigatória para excluir Stories.' });
      return;
    }

    const storyId = String(req.params.id || '').trim();
    const existing = db
      .prepare('SELECT * FROM store_stories WHERE id = ?')
      .get(storyId) as unknown as StoreStoryRow | undefined;

    if (!existing) {
      res.status(404).json({ error: 'Story não encontrado.' });
      return;
    }

    const actor = await authorizeStoreMutationAsync(req, res, existing.store_id);
    if (!actor) return;

    try {
      db.exec('BEGIN IMMEDIATE');
      db.prepare('DELETE FROM story_views WHERE story_id = ?').run(storyId);
      db.prepare('DELETE FROM store_stories WHERE id = ?').run(storyId);
      db.exec('COMMIT');
    } catch (err) {
      try {
        db.exec('ROLLBACK');
      } catch {
        // ignore
      }
      console.error('Erro ao excluir Story:', err);
      res.status(500).json({ error: 'Não foi possível excluir o Story.' });
      return;
    }

    deleteLocalStoryMedia(existing.media_url);

    recordAuditLog({
      actorRole: actor.role,
      actorEmail: actor.email,
      action: 'story_deleted',
      targetType: 'store_story',
      targetId: storyId,
      details: `Story removido de ${existing.store_name}: "${existing.title}"`,
    });

    res.json({ ok: true, deletedId: storyId });
  });

  // MASTER ADMIN: complete overview of Highlights, Campaigns, Pricing, Stories stats & Audit History
  app.get('/api/master/highlights', requireMasterAdmin, (_req: Request, res: Response) => {
    sweepExpiredHighlights();
    const nowIso = new Date().toISOString();

    const campaignRows = db
      .prepare(
        `SELECT * FROM highlight_campaigns
         ORDER BY
           CASE status WHEN 'ativa' THEN 1 WHEN 'pausada' THEN 2 ELSE 3 END ASC,
           position ASC,
           priority DESC,
           updated_at DESC`
      )
      .all() as unknown as HighlightCampaignRow[];

    const pricingRows = db
      .prepare(
        `SELECT * FROM highlight_pricing
         ORDER BY position_min ASC, period_days ASC`
      )
      .all() as unknown as HighlightPricingRow[];

    const storyRows = db
      .prepare(
        `SELECT * FROM store_stories
         WHERE active = 1 AND expires_at > ?
         ORDER BY created_at DESC`
      )
      .all(nowIso) as unknown as StoreStoryRow[];

    const storeStatsRows = db
      .prepare(
        `SELECT store_id,
                COUNT(*) as total_stories,
                SUM(CASE WHEN active = 1 AND expires_at > ? THEN 1 ELSE 0 END) as active_stories,
                COALESCE(SUM(views_count), 0) as total_views
         FROM store_stories
         GROUP BY store_id`
      )
      .all(nowIso) as Array<{
      store_id: string;
      total_stories: number;
      active_stories: number;
      total_views: number;
    }>;

    const auditRows = db
      .prepare(
        `SELECT * FROM audit_logs
         WHERE target_type IN ('highlight_campaign', 'highlight_pricing', 'store_story')
         ORDER BY created_at DESC
         LIMIT 120`
      )
      .all() as Array<{
      id: string;
      actor_role: string;
      actor_email: string;
      action: string;
      target_type: string;
      target_id: string;
      details: string;
      created_at: string;
    }>;

    res.json({
      campaigns: campaignRows.map(mapCampaignRow),
      pricing: pricingRows.map(mapPricingRow),
      stories: storyRows.map(mapStoryRow),
      storeStats: storeStatsRows.map((s) => ({
        storeId: s.store_id,
        totalStories: Number(s.total_stories || 0),
        activeStories: Number(s.active_stories || 0),
        totalViews: Number(s.total_views || 0),
      })),
      auditLogs: auditRows.map((a) => ({
        id: a.id,
        actorRole: a.actor_role,
        actorEmail: a.actor_email,
        action: a.action,
        targetType: a.target_type,
        targetId: a.target_id,
        details: a.details,
        createdAt: a.created_at,
      })),
      serverTime: nowIso,
    });
  });

  // MASTER ADMIN: create 1 or multiple simultaneous Sponsored Highlight campaigns
  app.post('/api/master/highlights/campaigns', requireMasterAdmin, (req: Request, res: Response) => {
    const actor = (req as AuthenticatedRequest).authActor;
    const rawStoreIds: string[] = Array.isArray(req.body?.storeIds)
      ? req.body.storeIds
          .filter((v: unknown): v is string => typeof v === 'string' && v.trim().length > 0)
          .map((v: string) => v.trim())
      : typeof req.body?.storeId === 'string' && req.body.storeId.trim()
      ? [req.body.storeId.trim()]
      : [];

    const uniqueStoreIds = Array.from(new Set(rawStoreIds));
    if (uniqueStoreIds.length === 0) {
      res.status(400).json({ error: 'Selecione ao menos uma loja para patrocinar.' });
      return;
    }
    if (uniqueStoreIds.length > 50) {
      res.status(400).json({ error: 'Selecione no máximo 50 lojas por operação.' });
      return;
    }

    const startPosition = Math.min(100, Math.max(1, Math.round(Number(req.body?.position ?? req.body?.startPosition ?? 1)) || 1));
    const priority = Math.min(1000, Math.max(0, Math.round(Number(req.body?.priority ?? 100)) || 100));
    const statusRaw = typeof req.body?.status === 'string' ? req.body.status.trim() : 'ativa';
    const status = VALID_CAMPAIGN_STATUSES.has(statusRaw)
      ? (statusRaw as HighlightCampaignRow['status'])
      : 'ativa';

    const startsAtMs = Date.parse(String(req.body?.startsAt || ''));
    const endsAtMs = Date.parse(String(req.body?.endsAt || ''));
    const nowMs = Date.now();
    const startsIso = Number.isFinite(startsAtMs) ? new Date(startsAtMs).toISOString() : new Date(nowMs).toISOString();
    const fallbackPeriodDays = Math.min(365, Math.max(1, Math.round(Number(req.body?.periodDays ?? 7)) || 7));
    const endsIso = Number.isFinite(endsAtMs)
      ? new Date(endsAtMs).toISOString()
      : new Date(Date.parse(startsIso) + fallbackPeriodDays * 24 * 60 * 60 * 1000).toISOString();

    if (Date.parse(endsIso) <= Date.parse(startsIso)) {
      res.status(400).json({ error: 'A data de término deve ser posterior à data de início.' });
      return;
    }

    const computedPeriodDays = Math.min(
      365,
      Math.max(1, Math.round((Date.parse(endsIso) - Date.parse(startsIso)) / (24 * 60 * 60 * 1000)) || fallbackPeriodDays)
    );
    const price = Math.max(0, Number(req.body?.price ?? 0) || 0);
    const paymentStatusRaw = typeof req.body?.paymentStatus === 'string' ? req.body.paymentStatus.trim() : 'pendente';
    const paymentStatus = VALID_PAYMENT_STATUSES.has(paymentStatusRaw)
      ? (paymentStatusRaw as HighlightCampaignRow['payment_status'])
      : 'pendente';
    const paymentAmount = Math.max(0, Number(req.body?.paymentAmount ?? (paymentStatus === 'pago' ? price : 0)) || 0);
    const paymentMethod =
      typeof req.body?.paymentMethod === 'string' ? req.body.paymentMethod.trim().slice(0, 60) : '';
    const paidAt =
      paymentStatus === 'pago'
        ? typeof req.body?.paidAt === 'string' && Number.isFinite(Date.parse(req.body.paidAt))
          ? new Date(req.body.paidAt).toISOString()
          : new Date().toISOString()
        : null;
    const notes = typeof req.body?.notes === 'string' ? req.body.notes.trim().slice(0, 400) : '';
    const storeNamesMap =
      req.body?.storeNames && typeof req.body.storeNames === 'object'
        ? (req.body.storeNames as Record<string, unknown>)
        : {};

    const nowIso = new Date().toISOString();
    const createdIds: string[] = [];

    try {
      db.exec('BEGIN IMMEDIATE');
      const insertStmt = db.prepare(`
        INSERT INTO highlight_campaigns (
          id, store_id, store_name, position, priority, status,
          starts_at, ends_at, period_days, price,
          payment_status, payment_amount, payment_method, paid_at,
          notes, created_by, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);

      uniqueStoreIds.forEach((storeId, idx) => {
        const managed = db
          .prepare('SELECT name FROM managed_stores WHERE id = ?')
          .get(storeId) as { name?: string } | undefined;
        const suppliedName =
          typeof storeNamesMap[storeId] === 'string' ? String(storeNamesMap[storeId]).trim().slice(0, 100) : '';
        const storeName = managed?.name || suppliedName || storeId;
        const pos = Math.min(100, startPosition + idx);
        const campaignId = `hlc-${crypto.randomUUID()}`;

        insertStmt.run(
          campaignId,
          storeId,
          storeName,
          pos,
          priority,
          status,
          startsIso,
          endsIso,
          computedPeriodDays,
          price,
          paymentStatus,
          paymentAmount,
          paymentMethod,
          paidAt,
          notes,
          actor?.email || 'master',
          nowIso,
          nowIso
        );
        createdIds.push(campaignId);
      });
      db.exec('COMMIT');
    } catch (err) {
      try {
        db.exec('ROLLBACK');
      } catch {
        // ignore
      }
      console.error('Erro ao criar campanhas patrocinadas:', err);
      res.status(500).json({ error: 'Não foi possível salvar a campanha patrocinada.' });
      return;
    }

    const createdCampaigns: ReturnType<typeof mapCampaignRow>[] = [];
    for (const cid of createdIds) {
      const row = db
        .prepare('SELECT * FROM highlight_campaigns WHERE id = ?')
        .get(cid) as unknown as HighlightCampaignRow | undefined;
      if (row) {
        createdCampaigns.push(mapCampaignRow(row));
        recordAuditLog({
          actorRole: 'master_admin',
          actorEmail: actor?.email || 'master',
          action: 'highlight_campaign_created',
          targetType: 'highlight_campaign',
          targetId: cid,
          details: `Patrocínio criado para ${row.store_name} (pos. #${row.position}, prioridade ${row.priority}, R$ ${row.price.toFixed(2)}, pagamento: ${row.payment_status})`,
        });
      }
    }

    res.status(201).json({ campaigns: createdCampaigns });
  });

  // MASTER ADMIN: update campaign (status, order, priority, dates, price, payment, notes)
  app.patch('/api/master/highlights/campaigns/:id', requireMasterAdmin, (req: Request, res: Response) => {
    const actor = (req as AuthenticatedRequest).authActor;
    const id = String(req.params.id || '').trim();
    const existing = db
      .prepare('SELECT * FROM highlight_campaigns WHERE id = ?')
      .get(id) as unknown as HighlightCampaignRow | undefined;

    if (!existing) {
      res.status(404).json({ error: 'Campanha patrocinada não encontrada.' });
      return;
    }

    const nextPosition =
      req.body?.position !== undefined
        ? Math.min(100, Math.max(1, Math.round(Number(req.body.position)) || existing.position))
        : existing.position;
    const nextPriority =
      req.body?.priority !== undefined
        ? Math.min(1000, Math.max(0, Math.round(Number(req.body.priority))))
        : existing.priority;
    const nextStatus =
      typeof req.body?.status === 'string' && VALID_CAMPAIGN_STATUSES.has(req.body.status.trim())
        ? (req.body.status.trim() as HighlightCampaignRow['status'])
        : existing.status;

    const nextStartsAt =
      typeof req.body?.startsAt === 'string' && Number.isFinite(Date.parse(req.body.startsAt))
        ? new Date(req.body.startsAt).toISOString()
        : existing.starts_at;
    const nextEndsAt =
      typeof req.body?.endsAt === 'string' && Number.isFinite(Date.parse(req.body.endsAt))
        ? new Date(req.body.endsAt).toISOString()
        : existing.ends_at;

    if (Date.parse(nextEndsAt) <= Date.parse(nextStartsAt)) {
      res.status(400).json({ error: 'A data de término deve ser posterior à data de início.' });
      return;
    }

    const nextPeriodDays = Math.min(
      365,
      Math.max(1, Math.round((Date.parse(nextEndsAt) - Date.parse(nextStartsAt)) / (24 * 60 * 60 * 1000)) || existing.period_days)
    );
    const nextPrice =
      req.body?.price !== undefined ? Math.max(0, Number(req.body.price) || 0) : existing.price;
    const nextPaymentStatus =
      typeof req.body?.paymentStatus === 'string' && VALID_PAYMENT_STATUSES.has(req.body.paymentStatus.trim())
        ? (req.body.paymentStatus.trim() as HighlightCampaignRow['payment_status'])
        : existing.payment_status;
    const nextPaymentAmount =
      req.body?.paymentAmount !== undefined
        ? Math.max(0, Number(req.body.paymentAmount) || 0)
        : nextPaymentStatus === 'pago' && existing.payment_amount === 0
        ? nextPrice
        : existing.payment_amount;
    const nextPaymentMethod =
      typeof req.body?.paymentMethod === 'string'
        ? req.body.paymentMethod.trim().slice(0, 60)
        : existing.payment_method;
    const nextPaidAt =
      nextPaymentStatus === 'pago'
        ? typeof req.body?.paidAt === 'string' && Number.isFinite(Date.parse(req.body.paidAt))
          ? new Date(req.body.paidAt).toISOString()
          : existing.paid_at || new Date().toISOString()
        : req.body?.paidAt === null || nextPaymentStatus === 'pendente' || nextPaymentStatus === 'cancelado'
        ? null
        : existing.paid_at;
    const nextNotes =
      typeof req.body?.notes === 'string' ? req.body.notes.trim().slice(0, 400) : existing.notes;
    const nowIso = new Date().toISOString();

    try {
      db.prepare(
        `UPDATE highlight_campaigns
         SET position = ?, priority = ?, status = ?, starts_at = ?, ends_at = ?,
             period_days = ?, price = ?, payment_status = ?, payment_amount = ?,
             payment_method = ?, paid_at = ?, notes = ?, updated_at = ?
         WHERE id = ?`
      ).run(
        nextPosition,
        nextPriority,
        nextStatus,
        nextStartsAt,
        nextEndsAt,
        nextPeriodDays,
        nextPrice,
        nextPaymentStatus,
        nextPaymentAmount,
        nextPaymentMethod,
        nextPaidAt,
        nextNotes,
        nowIso,
        id
      );
    } catch (err) {
      console.error('Erro ao atualizar campanha patrocinada:', err);
      res.status(500).json({ error: 'Não foi possível atualizar a campanha.' });
      return;
    }

    const updated = db
      .prepare('SELECT * FROM highlight_campaigns WHERE id = ?')
      .get(id) as unknown as HighlightCampaignRow;

    const changes: string[] = [];
    if (existing.status !== nextStatus) changes.push(`status: ${existing.status} → ${nextStatus}`);
    if (existing.position !== nextPosition) changes.push(`posição: #${existing.position} → #${nextPosition}`);
    if (existing.priority !== nextPriority) changes.push(`prioridade: ${existing.priority} → ${nextPriority}`);
    if (existing.payment_status !== nextPaymentStatus || existing.payment_amount !== nextPaymentAmount) {
      changes.push(`pagamento: ${nextPaymentStatus} (R$ ${nextPaymentAmount.toFixed(2)})`);
    }
    if (existing.price !== nextPrice) changes.push(`valor: R$ ${nextPrice.toFixed(2)}`);

    recordAuditLog({
      actorRole: 'master_admin',
      actorEmail: actor?.email || 'master',
      action: 'highlight_campaign_updated',
      targetType: 'highlight_campaign',
      targetId: id,
      details: `${existing.store_name}: ${changes.length > 0 ? changes.join(' | ') : 'dados da campanha atualizados'}`,
    });

    res.json({ campaign: mapCampaignRow(updated) });
  });

  // MASTER ADMIN: delete campaign
  app.delete('/api/master/highlights/campaigns/:id', requireMasterAdmin, (req: Request, res: Response) => {
    const actor = (req as AuthenticatedRequest).authActor;
    const id = String(req.params.id || '').trim();
    const existing = db
      .prepare('SELECT * FROM highlight_campaigns WHERE id = ?')
      .get(id) as unknown as HighlightCampaignRow | undefined;

    if (!existing) {
      res.status(404).json({ error: 'Campanha não encontrada.' });
      return;
    }

    db.prepare('DELETE FROM highlight_campaigns WHERE id = ?').run(id);

    recordAuditLog({
      actorRole: 'master_admin',
      actorEmail: actor?.email || 'master',
      action: 'highlight_campaign_deleted',
      targetType: 'highlight_campaign',
      targetId: id,
      details: `Campanha patrocinada removida: ${existing.store_name} (pos. #${existing.position})`,
    });

    res.json({ ok: true, deletedId: id });
  });

  // MASTER ADMIN: upsert pricing tier by position & period
  app.put('/api/master/highlights/pricing', requireMasterAdmin, (req: Request, res: Response) => {
    const actor = (req as AuthenticatedRequest).authActor;
    const id =
      typeof req.body?.id === 'string' && req.body.id.trim()
        ? req.body.id.trim().replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 64)
        : `tier-${crypto.randomUUID().slice(0, 12)}`;
    const label = typeof req.body?.label === 'string' ? req.body.label.trim().slice(0, 80) : '';
    const positionMin = Math.min(100, Math.max(1, Math.round(Number(req.body?.positionMin ?? 1)) || 1));
    const positionMax = Math.min(100, Math.max(positionMin, Math.round(Number(req.body?.positionMax ?? positionMin)) || positionMin));
    const periodDays = Math.min(365, Math.max(1, Math.round(Number(req.body?.periodDays ?? 7)) || 7));
    const price = Math.max(0, Number(req.body?.price ?? 0));
    const active = req.body?.active === false ? 0 : 1;

    if (!label || !Number.isFinite(price)) {
      res.status(400).json({ error: 'Informe nome e valor válidos para a faixa de preço.' });
      return;
    }

    const nowIso = new Date().toISOString();
    try {
      db.prepare(
        `INSERT INTO highlight_pricing (id, label, position_min, position_max, period_days, price, active, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           label = excluded.label,
           position_min = excluded.position_min,
           position_max = excluded.position_max,
           period_days = excluded.period_days,
           price = excluded.price,
           active = excluded.active,
           updated_at = excluded.updated_at`
      ).run(id, label, positionMin, positionMax, periodDays, price, active, nowIso);
    } catch (err) {
      console.error('Erro ao salvar tabela de preço de Destaques:', err);
      res.status(500).json({ error: 'Não foi possível salvar o preço configurado.' });
      return;
    }

    recordAuditLog({
      actorRole: 'master_admin',
      actorEmail: actor?.email || 'master',
      action: 'highlight_pricing_saved',
      targetType: 'highlight_pricing',
      targetId: id,
      details: `Preço configurado: ${label} (posições ${positionMin}–${positionMax}, ${periodDays} dias, R$ ${price.toFixed(2)})`,
    });

    const rows = db
      .prepare('SELECT * FROM highlight_pricing ORDER BY position_min ASC, period_days ASC')
      .all() as unknown as HighlightPricingRow[];
    res.json({ pricing: rows.map(mapPricingRow) });
  });

  // MASTER ADMIN: delete pricing tier
  app.delete('/api/master/highlights/pricing/:id', requireMasterAdmin, (req: Request, res: Response) => {
    const actor = (req as AuthenticatedRequest).authActor;
    const id = String(req.params.id || '').trim();
    const existing = db
      .prepare('SELECT * FROM highlight_pricing WHERE id = ?')
      .get(id) as unknown as HighlightPricingRow | undefined;

    if (!existing) {
      res.status(404).json({ error: 'Faixa de preço não encontrada.' });
      return;
    }

    db.prepare('DELETE FROM highlight_pricing WHERE id = ?').run(id);

    recordAuditLog({
      actorRole: 'master_admin',
      actorEmail: actor?.email || 'master',
      action: 'highlight_pricing_deleted',
      targetType: 'highlight_pricing',
      targetId: id,
      details: `Faixa de preço removida: ${existing.label} (R$ ${existing.price.toFixed(2)})`,
    });

    const rows = db
      .prepare('SELECT * FROM highlight_pricing ORDER BY position_min ASC, period_days ASC')
      .all() as unknown as HighlightPricingRow[];
    res.json({ ok: true, pricing: rows.map(mapPricingRow) });
  });

  // =====================================================================
  // Store Admin: Atualização da Loja, Pacotes de Cupons e Selos Automáticos
  // =====================================================================
  const OFFICIAL_COUPON_PACKAGES = [
    {
      id: 'pack_1' as const,
      coupons: 1,
      label: '1 cupom',
      price: 30,
      unitPrice: 30,
      savings: 0,
    },
    {
      id: 'pack_2' as const,
      coupons: 2,
      label: '2 cupons',
      price: 52,
      unitPrice: 26,
      savings: 8,
    },
    {
      id: 'pack_3' as const,
      coupons: 3,
      label: '3 cupons',
      price: 72,
      unitPrice: 24,
      savings: 18,
    },
  ];

  interface StoreCouponWalletRow {
    store_id: string;
    balance: number;
    total_purchased: number;
    total_spent: number;
    updated_at: string;
  }

  interface StoreCouponPurchaseRow {
    id: string;
    store_id: string;
    actor_role: string;
    actor_email: string;
    idempotency_key: string;
    qty_1: number;
    qty_2: number;
    qty_3: number;
    total_coupons: number;
    total_price: number;
    total_savings: number;
    payment_method: string;
    status: 'confirmado' | 'estornado';
    created_at: string;
  }

  function mapCouponWalletRow(storeId: string, row?: StoreCouponWalletRow) {
    return {
      storeId,
      balance: row ? Number(row.balance) : 0,
      totalPurchased: row ? Number(row.total_purchased) : 0,
      totalSpent: row ? Number(row.total_spent) : 0,
      updatedAt: row?.updated_at || new Date().toISOString(),
    };
  }

  function mapCouponPurchaseRow(row: StoreCouponPurchaseRow) {
    return {
      id: row.id,
      storeId: row.store_id,
      idempotencyKey: row.idempotency_key,
      qty1: Number(row.qty_1),
      qty2: Number(row.qty_2),
      qty3: Number(row.qty_3),
      totalCoupons: Number(row.total_coupons),
      totalPrice: Number(row.total_price),
      totalSavings: Number(row.total_savings),
      paymentMethod: row.payment_method,
      status: row.status,
      createdAt: row.created_at,
    };
  }

  function computeStoreBadgesServer(
    storeId: string,
    createdAtIso: string,
    fallbackRating: number | null
  ) {
    sweepExpiredHighlights();
    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const createdMs = new Date(createdAtIso).getTime();
    const daysSinceCreated = Number.isFinite(createdMs)
      ? Math.max(0, Math.floor((nowMs - createdMs) / (24 * 60 * 60 * 1000)))
      : 999;
    const isNew = Number.isFinite(createdMs) && nowMs - createdMs >= 0 && nowMs - createdMs < 30 * 24 * 60 * 60 * 1000;

    const activeCampaignRow = db
      .prepare(
        `SELECT * FROM highlight_campaigns
         WHERE store_id = ? AND status = 'ativa' AND starts_at <= ? AND ends_at > ?
         ORDER BY position ASC, priority DESC
         LIMIT 1`
      )
      .get(storeId, nowIso, nowIso) as unknown as HighlightCampaignRow | undefined;

    const activeCampaign = activeCampaignRow ? mapCampaignRow(activeCampaignRow) : null;
    const topRated = typeof fallbackRating === 'number' && Number.isFinite(fallbackRating) && fallbackRating >= 4.8;

    return {
      topRated,
      topRatedRating: typeof fallbackRating === 'number' && Number.isFinite(fallbackRating) ? fallbackRating : null,
      isNew,
      daysSinceCreated,
      sponsored: Boolean(activeCampaign),
      activeCampaign,
    };
  }

  function getStoreWalletAndHistory(storeId: string) {
    const walletRow = db
      .prepare('SELECT * FROM store_coupon_wallets WHERE store_id = ?')
      .get(storeId) as unknown as StoreCouponWalletRow | undefined;
    const purchaseRows = db
      .prepare(
        `SELECT * FROM store_coupon_purchases
         WHERE store_id = ?
         ORDER BY created_at DESC
         LIMIT 100`
      )
      .all(storeId) as unknown as StoreCouponPurchaseRow[];
    return {
      wallet: mapCouponWalletRow(storeId, walletRow),
      purchases: purchaseRows.map(mapCouponPurchaseRow),
    };
  }

  // Store Admin (own store) or Master Admin: fetch authoritative store management snapshot
  app.get('/api/store/:storeId/management', async (req: Request, res: Response) => {
    const storeId = String(req.params.storeId || '').trim();
    if (!storeId || !/^[a-zA-Z0-9_-]{2,80}$/.test(storeId)) {
      res.status(400).json({ error: 'Identificador de loja inválido.' });
      return;
    }

    const actor = await authorizeStoreMutationAsync(req, res, storeId);
    if (!actor) return;

    const storeRow = db
      .prepare('SELECT * FROM managed_stores WHERE id = ?')
      .get(storeId) as unknown as ManagedStoreRow | undefined;

    const nowIso = new Date().toISOString();
    const storeInfo = storeRow
      ? {
          id: storeRow.id,
          name: storeRow.name,
          ownerName: storeRow.owner_name,
          whatsapp: storeRow.whatsapp,
          address: storeRow.address,
          neighborhood: storeRow.neighborhood,
          city: storeRow.city,
          categoryLabel: storeRow.category_label,
          etaText: storeRow.eta_text || '30–45 min',
          freeDelivery: storeRow.free_delivery === 1,
          isOpen: storeRow.is_open !== 0,
          logoUrl: storeRow.logo_url || undefined,
          status: storeRow.status,
          plan: storeRow.plan,
          verified: storeRow.verified === 1,
          createdAt: storeRow.created_at,
          updatedAt: storeRow.updated_at,
        }
      : {
          id: storeId,
          name: '',
          ownerName: '',
          whatsapp: '',
          address: '',
          neighborhood: '',
          city: 'Balsas - MA',
          categoryLabel: 'Smartphones e Assistência',
          etaText: '30–45 min',
          freeDelivery: false,
          isOpen: true,
          logoUrl: undefined,
          status: 'ativa' as const,
          plan: 'gratis' as const,
          verified: false,
          createdAt: nowIso,
          updatedAt: nowIso,
        };

    const queryRatingRaw = typeof req.query.rating === 'string' ? Number(req.query.rating) : NaN;
    const safeRating =
      Number.isFinite(queryRatingRaw) && queryRatingRaw >= 0 && queryRatingRaw <= 5
        ? queryRatingRaw
        : null;
    const queryCreatedAt =
      typeof req.query.createdAt === 'string' && !Number.isNaN(Date.parse(req.query.createdAt))
        ? req.query.createdAt
        : storeInfo.createdAt;

    const badges = computeStoreBadgesServer(
      storeId,
      storeRow ? storeRow.created_at : queryCreatedAt,
      safeRating
    );
    const { wallet, purchases } = getStoreWalletAndHistory(storeId);

    res.json({
      store: storeInfo,
      badges,
      wallet,
      packages: OFFICIAL_COUPON_PACKAGES,
      purchases,
      serverTime: nowIso,
    });
  });

  // Store Admin (own store) or Master Admin: update permitted store profile fields + logo upload
  app.patch(
    '/api/store/:storeId/profile',
    handleMulterUpload,
    async (req: Request, res: Response) => {
      const storeId = String(req.params.storeId || '').trim();
      if (!storeId || !/^[a-zA-Z0-9_-]{2,80}$/.test(storeId)) {
        res.status(400).json({ error: 'Identificador de loja inválido.' });
        return;
      }

      const actor = await authorizeStoreMutationAsync(req, res, storeId);
      if (!actor) return;

      // Reject explicit attempts by non-master roles to alter privileged store fields or badges
      const forbiddenKeys = ['badges', 'sponsored', 'topRated', 'isNew', 'verified', 'plan', 'status', 'rating', 'couponsBalance', 'balance'];
      if (actor.role !== 'master_admin' && req.body && typeof req.body === 'object') {
        for (const key of forbiddenKeys) {
          if (Object.prototype.hasOwnProperty.call(req.body, key)) {
            res.status(403).json({
              error: 'A loja não tem permissão para alterar selos, plano, status ou saldo de cupons manualmente.',
            });
            return;
          }
        }
      }

      const existing = db
        .prepare('SELECT * FROM managed_stores WHERE id = ?')
        .get(storeId) as unknown as ManagedStoreRow | undefined;

      const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
      const strField = (key: string, maxLen: number, fallback: string): string => {
        if (typeof body[key] !== 'string') return fallback;
        return body[key].trim().slice(0, maxLen);
      };
      const boolField = (key: string, fallback: boolean): boolean => {
        const v = body[key];
        if (typeof v === 'boolean') return v;
        if (typeof v === 'string') {
          if (v === 'true' || v === '1') return true;
          if (v === 'false' || v === '0') return false;
        }
        return fallback;
      };

      const nextName = strField('name', 120, existing?.name || '');
      if (nextName.length < 2) {
        res.status(400).json({ error: 'Informe um nome válido para a loja (mínimo 2 caracteres).' });
        return;
      }

      const nextWhatsapp = strField('whatsapp', 32, existing?.whatsapp || '');
      const nextAddress = strField('address', 180, existing?.address || '');
      const nextNeighborhood = strField('neighborhood', 80, existing?.neighborhood || 'Centro');
      const nextCategoryLabel = strField(
        'categoryLabel',
        80,
        existing?.category_label || 'Smartphones e Assistência'
      );
      const nextEtaText = strField('etaText', 40, existing?.eta_text || '30–45 min');
      const nextFreeDelivery = boolField('freeDelivery', existing ? existing.free_delivery === 1 : false);
      const nextIsOpen = boolField('isOpen', existing ? existing.is_open !== 0 : true);
      const removeLogo = boolField('removeLogo', false);

      let nextLogoUrl = existing?.logo_url || '';
      if (req.file) {
        try {
          const uploadedUrl = saveUploadedStoreLogo(req.file);
          if (existing?.logo_url) {
            deleteLocalStoreLogo(existing.logo_url);
          }
          nextLogoUrl = uploadedUrl;
        } catch (err) {
          res.status(400).json({
            error: err instanceof Error ? err.message : 'Falha ao validar imagem da logo.',
          });
          return;
        }
      } else if (removeLogo) {
        if (existing?.logo_url) {
          deleteLocalStoreLogo(existing.logo_url);
        }
        nextLogoUrl = '';
      }

      const nowIso = new Date().toISOString();

      try {
        if (existing) {
          db.prepare(
            `UPDATE managed_stores
             SET name = ?, whatsapp = ?, address = ?, neighborhood = ?,
                 category_label = ?, eta_text = ?, free_delivery = ?, is_open = ?,
                 logo_url = ?, updated_at = ?
             WHERE id = ?`
          ).run(
            nextName,
            nextWhatsapp,
            nextAddress,
            nextNeighborhood,
            nextCategoryLabel,
            nextEtaText,
            nextFreeDelivery ? 1 : 0,
            nextIsOpen ? 1 : 0,
            nextLogoUrl,
            nowIso,
            storeId
          );
        } else {
          const ownerName = strField('ownerName', 100, actor.email || 'Responsável');
          const city = strField('city', 80, 'Balsas - MA');
          db.prepare(
            `INSERT INTO managed_stores (
              id, name, owner_name, owner_email, owner_password_hash, owner_salt,
              document, whatsapp, address, neighborhood, city, category_label,
              plan, status, verified, docs_verified, logo_url, eta_text, free_delivery, is_open,
              created_by_role, created_at, updated_at
            ) VALUES (?, ?, ?, ?, '', '', '', ?, ?, ?, ?, ?, 'gratis', 'ativa', 0, 0, ?, ?, ?, ?, ?, ?, ?)`
          ).run(
            storeId,
            nextName,
            ownerName,
            actor.email || `${storeId}@zunet.local`,
            nextWhatsapp,
            nextAddress,
            nextNeighborhood,
            city,
            nextCategoryLabel,
            nextLogoUrl,
            nextEtaText,
            nextFreeDelivery ? 1 : 0,
            nextIsOpen ? 1 : 0,
            actor.role,
            nowIso,
            nowIso
          );
        }
      } catch (err) {
        console.error('Erro ao atualizar dados comerciais da loja:', err);
        res.status(500).json({ error: 'Não foi possível salvar as alterações da loja.' });
        return;
      }

      recordAuditLog({
        actorRole: actor.role,
        actorEmail: actor.email || 'store_owner',
        action: 'store_profile_updated',
        targetType: 'store',
        targetId: storeId,
        details: `Dados da loja atualizados: ${nextName} (${nextNeighborhood})${req.file ? ' [nova logo]' : removeLogo ? ' [logo removida]' : ''}`,
      });

      const updated = db
        .prepare('SELECT * FROM managed_stores WHERE id = ?')
        .get(storeId) as unknown as ManagedStoreRow;

      res.json({
        ok: true,
        store: {
          id: updated.id,
          name: updated.name,
          ownerName: updated.owner_name,
          whatsapp: updated.whatsapp,
          address: updated.address,
          neighborhood: updated.neighborhood,
          city: updated.city,
          categoryLabel: updated.category_label,
          etaText: updated.eta_text || '30–45 min',
          freeDelivery: updated.free_delivery === 1,
          isOpen: updated.is_open !== 0,
          logoUrl: updated.logo_url || undefined,
          status: updated.status,
          plan: updated.plan,
          verified: updated.verified === 1,
          createdAt: updated.created_at,
          updatedAt: updated.updated_at,
        },
      });
    }
  );

  // Store Admin (own store) or Master Admin: purchase coupon packages (server-authoritative pricing + idempotency)
  app.post('/api/store/:storeId/coupons/purchase', async (req: Request, res: Response) => {
    const storeId = String(req.params.storeId || '').trim();
    if (!storeId || !/^[a-zA-Z0-9_-]{2,80}$/.test(storeId)) {
      res.status(400).json({ error: 'Identificador de loja inválido.' });
      return;
    }

    const actor = await authorizeStoreMutationAsync(req, res, storeId);
    if (!actor) return;

    const rawIdempotencyKey =
      typeof req.body?.idempotencyKey === 'string' ? req.body.idempotencyKey.trim() : '';
    if (!/^[a-zA-Z0-9_-]{12,100}$/.test(rawIdempotencyKey)) {
      res.status(400).json({
        error: 'Chave de confirmação da compra ausente ou inválida.',
      });
      return;
    }

    const rawItems =
      req.body?.items && typeof req.body.items === 'object'
        ? (req.body.items as Record<string, unknown>)
        : {};

    const parsePackQty = (value: unknown): number | null => {
      if (value === undefined || value === null || value === '') return 0;
      const n = Number(value);
      if (!Number.isInteger(n) || n < 0 || n > 50) return null;
      return n;
    };

    const qty1 = parsePackQty(rawItems.pack_1);
    const qty2 = parsePackQty(rawItems.pack_2);
    const qty3 = parsePackQty(rawItems.pack_3);

    if (qty1 === null || qty2 === null || qty3 === null) {
      res.status(400).json({
        error: 'Quantidade de pacotes inválida. Informe números inteiros entre 0 e 50.',
      });
      return;
    }

    const totalPackagesCount = qty1 + qty2 + qty3;
    if (totalPackagesCount < 1 || totalPackagesCount > 50) {
      res.status(400).json({
        error: 'Selecione ao menos 1 pacote de cupons (máximo 50 pacotes por compra).',
      });
      return;
    }

    const rawPaymentMethod =
      typeof req.body?.paymentMethod === 'string' ? req.body.paymentMethod.trim() : 'Pix';
    const ALLOWED_PAYMENT_METHODS = new Set(['Pix', 'Cartão de Crédito', 'Saldo ZUNET']);
    const paymentMethod = ALLOWED_PAYMENT_METHODS.has(rawPaymentMethod)
      ? rawPaymentMethod
      : 'Pix';

    // SERVER-AUTHORITATIVE PRICING — NEVER trust browser-submitted price, unitPrice, total, or savings
    const totalCoupons = qty1 * 1 + qty2 * 2 + qty3 * 3;
    const totalPrice = qty1 * 30 + qty2 * 52 + qty3 * 72;
    const totalSavings = qty1 * 0 + qty2 * 8 + qty3 * 18;
    const nowIso = new Date().toISOString();
    const purchaseId = `cup-${crypto.randomUUID().slice(0, 14)}`;

    try {
      db.exec('BEGIN IMMEDIATE');
      const existingPurchase = db
        .prepare('SELECT * FROM store_coupon_purchases WHERE idempotency_key = ?')
        .get(rawIdempotencyKey) as unknown as StoreCouponPurchaseRow | undefined;

      if (existingPurchase) {
        db.exec('COMMIT');
        if (existingPurchase.store_id !== storeId) {
          res.status(409).json({
            error: 'Esta solicitação de compra já foi utilizada por outra loja.',
          });
          return;
        }
        const { wallet, purchases } = getStoreWalletAndHistory(storeId);
        res.status(200).json({
          ok: true,
          duplicate: true,
          purchase: mapCouponPurchaseRow(existingPurchase),
          wallet,
          purchases,
        });
        return;
      }

      db.prepare(
        `INSERT INTO store_coupon_purchases (
          id, store_id, actor_role, actor_email, idempotency_key,
          qty_1, qty_2, qty_3, total_coupons, total_price, total_savings,
          payment_method, status, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'confirmado', ?)`
      ).run(
        purchaseId,
        storeId,
        actor.role,
        actor.email || 'store_owner',
        rawIdempotencyKey,
        qty1,
        qty2,
        qty3,
        totalCoupons,
        totalPrice,
        totalSavings,
        paymentMethod,
        nowIso
      );

      db.prepare(
        `INSERT INTO store_coupon_wallets (store_id, balance, total_purchased, total_spent, updated_at)
         VALUES (?, ?, ?, ?, ?)
         ON CONFLICT(store_id) DO UPDATE SET
           balance = balance + excluded.balance,
           total_purchased = total_purchased + excluded.total_purchased,
           total_spent = total_spent + excluded.total_spent,
           updated_at = excluded.updated_at`
      ).run(storeId, totalCoupons, totalCoupons, totalPrice, nowIso);

      db.exec('COMMIT');
    } catch (err) {
      try {
        db.exec('ROLLBACK');
      } catch {
        // Ignore rollback error if transaction already ended
      }
      console.error('Erro ao registrar compra de pacotes de cupons:', err);
      res.status(500).json({ error: 'Não foi possível concluir a compra dos pacotes de cupons.' });
      return;
    }

    recordAuditLog({
      actorRole: actor.role,
      actorEmail: actor.email || 'store_owner',
      action: 'coupon_package_purchased',
      targetType: 'store_coupon_purchase',
      targetId: purchaseId,
      details: `Loja ${storeId}: +${totalCoupons} cupom(ns) (1x:${qty1}, 2x:${qty2}, 3x:${qty3}) · Total R$ ${totalPrice.toFixed(2)} · Economia R$ ${totalSavings.toFixed(2)} · ${paymentMethod}`,
    });

    const createdRow = db
      .prepare('SELECT * FROM store_coupon_purchases WHERE id = ?')
      .get(purchaseId) as unknown as StoreCouponPurchaseRow;
    const { wallet, purchases } = getStoreWalletAndHistory(storeId);

    res.status(201).json({
      ok: true,
      duplicate: false,
      purchase: mapCouponPurchaseRow(createdRow),
      wallet,
      purchases,
    });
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
    const candidates = [path.resolve(__dirname, 'dist'), path.resolve(process.cwd(), 'dist')];
    const distDir = candidates.find((dir) => fs.existsSync(path.join(dir, 'index.html'))) ?? null;
    if (!distDir) console.error('[startup] dist/index.html não encontrado. Execute npm run build antes de iniciar em produção.');

    app.get('/favicon.ico', (_req: Request, res: Response) => res.redirect(302, '/favicon.svg'));
    if (fs.existsSync(publicDir)) app.use(express.static(publicDir, { index: false, fallthrough: true }));
    if (distDir) app.use(express.static(distDir, { index: false, fallthrough: true }));

    app.use((req: Request, res: Response, next: NextFunction) => {
      if (req.method !== 'GET' && req.method !== 'HEAD') return next();
      if (req.path.startsWith('/api/') || req.path.startsWith('/uploads/')) return next();
      if (!distDir) {
        res.status(503).type('text/plain').send('Frontend não compilado. Execute npm run build durante a publicação.');
        return;
      }
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.use((err: unknown, req: Request, res: Response, next: NextFunction) => {
    if (res.headersSent) return next(err);
    console.error('[express] Erro não tratado:', { method: req.method, path: req.path, error: err instanceof Error ? err.message : String(err) });
    res.status(500).json({ error: 'Erro interno do servidor.' });
  });

  const rawPort = process.env.PORT;
  const listenTarget = rawPort && !/^\\d+$/.test(String(rawPort).trim()) ? String(rawPort).trim() : PORT;
  const httpServer = typeof listenTarget === 'string'
    ? app.listen(listenTarget, () => console.log(`Kora server rodando em socket ${listenTarget} (${IS_PROD ? 'prod' : 'dev'})`))
    : app.listen(listenTarget, HOST, () => console.log(`Kora server rodando em http://${HOST}:${listenTarget} (${IS_PROD ? 'prod' : 'dev'})`));

  httpServer.keepAliveTimeout = 65_000;
  httpServer.headersTimeout = 66_000;
  httpServer.requestTimeout = 120_000;

  let shuttingDown = false;
  const shutdown = (reason: string, exitCode = 0) => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`[shutdown] Encerrando servidor: ${reason}`);
    for (const [client, cleanup] of bannerSseCleanups.entries()) {
      try { if (!client.writableEnded && !client.destroyed) client.end(); }
      catch (err) { console.error('[shutdown] Falha ao encerrar SSE:', err); }
      finally { cleanup(); }
    }
    const forceTimer = setTimeout(() => {
      console.error('[shutdown] Prazo excedido; fechando conexões restantes.');
      httpServer.closeAllConnections();
      try { db.close(); } catch (err) { console.error('[shutdown] Erro ao fechar SQLite:', err); }
      process.exit(exitCode);
    }, 8000);
    forceTimer.unref();
    httpServer.close((err) => {
      clearTimeout(forceTimer);
      if (err) console.error('[shutdown] Erro ao fechar HTTP:', err);
      try { db.close(); } catch (dbErr) { console.error('[shutdown] Erro ao fechar SQLite:', dbErr); }
      process.exit(exitCode);
    });
    httpServer.closeIdleConnections();
  };

  process.once('SIGTERM', () => shutdown('SIGTERM'));
  process.once('SIGINT', () => shutdown('SIGINT'));
  process.on('unhandledRejection', (reason) => {
    console.error('[process] unhandledRejection:', reason);
    shutdown('unhandledRejection', 1);
  });
  process.once('uncaughtException', (error) => {
    console.error('[process] uncaughtException:', error);
    shutdown('uncaughtException', 1);
  });
}

void createServer().catch((error) => {
  console.error('[startup] Falha ao iniciar o servidor:', error);
  try { db.close(); } catch (closeError) { console.error('[startup] Falha ao fechar SQLite:', closeError); }
  process.exitCode = 1;
});
