export type DemoRole = 'cliente' | 'lojista' | 'admin';

export interface DemoAuthStatus {
  setupRequired: boolean;
  source: 'env' | 'db' | 'unconfigured';
}

export interface DemoLoginResponse {
  ok: true;
  role: DemoRole;
  masterToken?: string;
  storeToken?: string;
  storeId?: string;
  email?: string;
}

export class DemoAuthApiError extends Error {
  status: number;
  setupRequired?: boolean;

  constructor(message: string, status: number, setupRequired?: boolean) {
    super(message);
    this.name = 'DemoAuthApiError';
    this.status = status;
    this.setupRequired = setupRequired;
  }
}

async function parseJson<T>(res: Response): Promise<T> {
  const data = (await res.json().catch(() => ({}))) as T & {
    error?: string;
    setupRequired?: boolean;
  };
  if (!res.ok) {
    throw new DemoAuthApiError(
      data.error || `Erro na requisição (${res.status}).`,
      res.status,
      data.setupRequired
    );
  }
  return data;
}

export async function fetchDemoAuthStatus(): Promise<DemoAuthStatus> {
  const res = await fetch('/api/auth/demo-status', {
    method: 'GET',
    credentials: 'same-origin',
    cache: 'no-store',
  });
  return parseJson<DemoAuthStatus>(res);
}

export async function setupDemoAuthPassword(
  password: string,
  role: DemoRole
): Promise<DemoLoginResponse> {
  const res = await fetch('/api/auth/demo-setup', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ password, role }),
  });
  return parseJson<DemoLoginResponse>(res);
}

export async function loginDemoAuth(
  password: string,
  role: DemoRole
): Promise<DemoLoginResponse> {
  const res = await fetch('/api/auth/demo-login', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ password, role }),
  });
  return parseJson<DemoLoginResponse>(res);
}
