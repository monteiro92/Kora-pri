import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  History,
  Plus,
  RefreshCw,
  Shield,
  ShieldAlert,
  Trash2,
  UserCheck,
  UserX,
  Users,
  X,
} from 'lucide-react';
import {
  AdminPermissions,
  AuditLogRecord,
  ComplaintReportRecord,
  createOperationalAdminApi,
  DEFAULT_ADMIN_PERMISSIONS,
  deleteOperationalAdminApi,
  fetchAdminReportsApi,
  fetchMasterAdmins,
  fetchMasterAuditLogs,
  OperationalAdminRecord,
  updateAdminReportApi,
  updateOperationalAdminApi,
} from '../../services/rbacApi';
import { UserAccount } from '../../types';

const PERM_OPTIONS: { key: keyof AdminPermissions; label: string }[] = [
  { key: 'canManageStores', label: 'Cadastrar e gerenciar lojas' },
  { key: 'canVerifyDocs', label: 'Verificar documentos' },
  { key: 'canApproveStores', label: 'Aprovar/Recusar lojas' },
  { key: 'canManageProducts', label: 'Gerenciar produtos' },
  { key: 'canManageServices', label: 'Gerenciar serviços' },
  { key: 'canManageCategories', label: 'Gerenciar categorias' },
  { key: 'canManageSupport', label: 'Suporte e denúncias' },
  { key: 'canViewReports', label: 'Relatórios e histórico' },
];

export function MasterAdminsSection({ token }: { token: string | null }) {
  const [admins, setAdmins] = useState<OperationalAdminRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [createOpen, setCreateOpen] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [permissions, setPermissions] = useState<AdminPermissions>({
    ...DEFAULT_ADMIN_PERMISSIONS,
  });
  const [submitting, setSubmitting] = useState(false);

  const loadAdmins = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetchMasterAdmins(token);
      setAdmins(res.admins);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Erro ao carregar administradores.'
      );
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    void loadAdmins();
  }, [loadAdmins]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    if (!name.trim() || !email.trim() || password.length < 8) {
      setErrorMsg('Preencha nome, e-mail válido e senha com no mínimo 8 caracteres.');
      return;
    }
    setSubmitting(true);
    setErrorMsg(null);
    try {
      await createOperationalAdminApi(token, {
        name: name.trim(),
        email: email.trim().toLowerCase(),
        password,
        permissions,
      });
      setCreateOpen(false);
      setName('');
      setEmail('');
      setPassword('');
      setPermissions({ ...DEFAULT_ADMIN_PERMISSIONS });
      setFeedback('Administrador operacional criado com sucesso.');
      setTimeout(() => setFeedback(null), 3500);
      await loadAdmins();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao criar administrador.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleActive = async (adm: OperationalAdminRecord) => {
    if (!token) return;
    try {
      await updateOperationalAdminApi(token, adm.id, { active: !adm.active });
      setFeedback(
        adm.active
          ? `Administrador "${adm.name}" suspenso.`
          : `Administrador "${adm.name}" reativado.`
      );
      setTimeout(() => setFeedback(null), 3000);
      await loadAdmins();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao atualizar status.');
    }
  };

  const handleTogglePermission = async (
    adm: OperationalAdminRecord,
    key: keyof AdminPermissions
  ) => {
    if (!token) return;
    const nextPerms: AdminPermissions = {
      ...adm.permissions,
      [key]: !adm.permissions[key],
    };
    try {
      await updateOperationalAdminApi(token, adm.id, { permissions: nextPerms });
      await loadAdmins();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao atualizar permissão.');
    }
  };

  const handleDelete = async (adm: OperationalAdminRecord) => {
    if (!token) return;
    try {
      await deleteOperationalAdminApi(token, adm.id);
      setFeedback(`Administrador "${adm.name}" removido.`);
      setTimeout(() => setFeedback(null), 3000);
      await loadAdmins();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao remover administrador.');
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-[19px] font-extrabold text-[#16181D]">
            Gerenciamento de Administradores (ADMIN)
          </h2>
          <p className="text-[13px] text-[#5F6368]">
            Crie operadores administrativos com acesso à rota /admin e controle granular de permissões.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void loadAdmins()}
            className="h-[42px] px-3.5 rounded-[11px] border border-[#D5D8DF] bg-white text-[13px] font-semibold inline-flex items-center gap-1.5"
          >
            <RefreshCw size={15} className={loading ? 'animate-spin' : ''} />
            <span>Atualizar</span>
          </button>
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="h-[42px] px-4 rounded-[11px] bg-[var(--brand)] hover:bg-[var(--brand-hover)] text-white text-[13px] font-bold inline-flex items-center gap-1.5"
          >
            <Plus size={16} />
            <span>Novo ADMIN</span>
          </button>
        </div>
      </div>

      {feedback && (
        <div className="rounded-[12px] bg-[#ECFDF5] border border-[#A7F3D0] px-4 py-3 text-[13px] font-semibold text-[#065F46] flex items-center gap-2">
          <CheckCircle2 size={16} />
          <span>{feedback}</span>
        </div>
      )}

      {errorMsg && (
        <div className="rounded-[12px] bg-[#FEF2F2] border border-[#FECACA] px-4 py-3 text-[13px] font-semibold text-[#991B1B] flex items-center gap-2">
          <AlertTriangle size={16} />
          <span>{errorMsg}</span>
        </div>
      )}

      <div className="space-y-3">
        {admins.map((adm) => (
          <div
            key={adm.id}
            className="bg-white border border-[#E3E4E8] rounded-[16px] p-4 space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <Shield size={16} className="text-[var(--brand)]" />
                  <span className="text-[15px] font-extrabold text-[#16181D]">
                    {adm.name}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                      adm.active
                        ? 'bg-[#DCFCE7] text-[#166534]'
                        : 'bg-[#FEE2E2] text-[#991B1B]'
                    }`}
                  >
                    {adm.active ? 'Ativo' : 'Suspenso'}
                  </span>
                </div>
                <p className="text-[12.5px] text-[#5F6368] mt-0.5">{adm.email}</p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleToggleActive(adm)}
                  className={`h-[36px] px-3 rounded-[10px] text-[12.5px] font-bold inline-flex items-center gap-1.5 border ${
                    adm.active
                      ? 'border-[#FECACA] bg-[#FEF2F2] text-[#991B1B]'
                      : 'border-[#A7F3D0] bg-[#ECFDF5] text-[#065F46]'
                  }`}
                >
                  {adm.active ? <UserX size={14} /> : <UserCheck size={14} />}
                  <span>{adm.active ? 'Suspender' : 'Reativar'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleDelete(adm)}
                  aria-label="Excluir administrador"
                  className="h-[36px] w-[36px] rounded-[10px] border border-[#E3E4E8] hover:bg-[#FEF2F2] text-[#6B7280] hover:text-[#991B1B] inline-flex items-center justify-center"
                >
                  <Trash2 size={15} />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-4 gap-2 pt-2 border-t border-[#F0F1F4]">
              {PERM_OPTIONS.map((opt) => {
                const enabled = Boolean(adm.permissions[opt.key]);
                return (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => void handleTogglePermission(adm, opt.key)}
                    className={`text-left px-2.5 py-2 rounded-[10px] border text-[12px] font-semibold transition-colors ${
                      enabled
                        ? 'bg-[#FDF2F3] border-[#F5C2CB] text-[#8E1F32]'
                        : 'bg-[#F9FAFB] border-[#E5E7EB] text-[#6B7280]'
                    }`}
                  >
                    {enabled ? '✓ ' : '○ '}
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>
        ))}

        {admins.length === 0 && !loading && (
          <div className="bg-white border border-[#E3E4E8] rounded-[16px] p-8 text-center text-[13.5px] text-[#5F6368]">
            Nenhum administrador operacional cadastrado. Clique em <strong>Novo ADMIN</strong> para criar o primeiro.
          </div>
        )}
      </div>

      {createOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleCreate}
            className="w-full max-w-[500px] bg-white rounded-[18px] p-5 space-y-3.5 max-h-[90dvh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-[17px] font-extrabold text-[#16181D]">
                Criar Administrador Operacional
              </h3>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                aria-label="Fechar"
                className="w-[36px] h-[36px] rounded-full hover:bg-[#F3F4F6] flex items-center justify-center"
              >
                <X size={18} />
              </button>
            </div>

            <input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Nome completo do administrador"
              className="w-full h-[44px] px-3 rounded-[10px] border border-[#D5D8DF] text-[14px]"
            />
            <input
              required
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="E-mail de acesso (ex: operador@zunet.com.br)"
              className="w-full h-[44px] px-3 rounded-[10px] border border-[#D5D8DF] text-[14px]"
            />
            <input
              required
              type="password"
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Senha inicial (mínimo 8 caracteres)"
              className="w-full h-[44px] px-3 rounded-[10px] border border-[#D5D8DF] text-[14px]"
            />

            <div className="space-y-1.5">
              <p className="text-[12.5px] font-bold text-[#16181D]">
                Permissões concedidas
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {PERM_OPTIONS.map((opt) => (
                  <label
                    key={opt.key}
                    className="flex items-center gap-2 text-[12.5px] font-medium text-[#374151] bg-[#F9FAFB] border border-[#E5E7EB] rounded-[10px] px-2.5 py-2 cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={permissions[opt.key]}
                      onChange={(e) =>
                        setPermissions((prev) => ({
                          ...prev,
                          [opt.key]: e.target.checked,
                        }))
                      }
                    />
                    <span>{opt.label}</span>
                  </label>
                ))}
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="h-[42px] px-4 rounded-[10px] border border-[#D5D8DF] text-[13px] font-semibold"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="h-[42px] px-5 rounded-[10px] bg-[var(--brand)] text-white text-[13px] font-bold disabled:opacity-60"
              >
                {submitting ? 'Criando...' : 'Criar ADMIN'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

export function MasterUsersReportsSection({
  token,
  users,
}: {
  token: string | null;
  users: UserAccount[];
}) {
  const [reports, setReports] = useState<ComplaintReportRecord[]>([]);
  const [loading, setLoading] = useState(false);

  const loadReports = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    try {
      const res = await fetchAdminReportsApi(token);
      setReports(res.reports);
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    void loadReports();
  }, [loadReports]);

  const handleUpdateReport = async (
    id: string,
    status: ComplaintReportRecord['status']
  ) => {
    if (!token) return;
    await updateAdminReportApi(token, id, status, `Moderado pelo MASTER (${status}).`);
    await loadReports();
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
      <div className="bg-white border border-[#E3E4E8] rounded-[16px] p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-[16px] font-extrabold flex items-center gap-2">
            <Users size={18} className="text-[var(--brand)]" />
            <span>Usuários da plataforma ({users.length})</span>
          </h2>
        </div>
        <div className="divide-y divide-[#F0F1F4] max-h-[460px] overflow-y-auto">
          {users.map((u) => (
            <div key={u.id} className="py-2.5 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[13.5px] font-bold text-[#16181D] truncate">{u.name}</p>
                <p className="text-[12px] text-[#5F6368] truncate">{u.email}</p>
              </div>
              <span className="px-2.5 py-1 rounded-full bg-[#F3F4F6] text-[11px] font-bold uppercase text-[#374151]">
                {u.role}
              </span>
            </div>
          ))}
        </div>
      </div>

      <div className="bg-white border border-[#E3E4E8] rounded-[16px] p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-[16px] font-extrabold flex items-center gap-2">
            <ShieldAlert size={18} className="text-[var(--brand)]" />
            <span>Denúncias e Moderação ({reports.length})</span>
          </h2>
          <button
            type="button"
            onClick={() => void loadReports()}
            className="h-[34px] px-3 rounded-[9px] border border-[#D5D8DF] text-[12px] font-semibold inline-flex items-center gap-1"
          >
            <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
            <span>Atualizar</span>
          </button>
        </div>

        <div className="space-y-2.5 max-h-[460px] overflow-y-auto">
          {reports.map((rep) => (
            <div
              key={rep.id}
              className="rounded-[12px] border border-[#E6E8EC] p-3.5 space-y-2"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[13.5px] font-bold text-[#16181D]">
                  {rep.target_name}
                </span>
                <span className="px-2 py-0.5 rounded-full bg-[#F3F4F6] text-[11px] font-bold">
                  {rep.status}
                </span>
              </div>
              <p className="text-[12.5px] text-[#4B5563]">{rep.reason}</p>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => void handleUpdateReport(rep.id, 'resolvida')}
                  className="h-[32px] px-3 rounded-[8px] bg-[#0E7A3E] text-white text-[12px] font-bold"
                >
                  Resolver
                </button>
                <button
                  type="button"
                  onClick={() => void handleUpdateReport(rep.id, 'arquivada')}
                  className="h-[32px] px-3 rounded-[8px] border border-[#D5D8DF] text-[12px] font-semibold"
                >
                  Arquivar
                </button>
              </div>
            </div>
          ))}
          {reports.length === 0 && (
            <p className="text-[13px] text-[#5F6368] py-4">
              Nenhuma denúncia registrada no servidor.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

export function MasterAuditLogsSection({ token }: { token: string | null }) {
  const [logs, setLogs] = useState<AuditLogRecord[]>([]);
  const [loading, setLoading] = useState(false);

  const loadLogs = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    try {
      const res = await fetchMasterAuditLogs(token);
      setLogs(res.logs);
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    void loadLogs();
  }, [loadLogs]);

  return (
    <div className="bg-white border border-[#E3E4E8] rounded-[16px] p-5 space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-[17px] font-extrabold flex items-center gap-2">
            <History size={18} className="text-[var(--brand)]" />
            <span>Logs e Histórico Global de Auditoria ({logs.length})</span>
          </h2>
          <p className="text-[12.5px] text-[#5F6368]">
            Registro persistente em SQLite de todas as ações MASTER, ADMIN e LOJA.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadLogs()}
          className="h-[38px] px-3.5 rounded-[10px] border border-[#D5D8DF] text-[12.5px] font-semibold inline-flex items-center gap-1.5"
        >
          <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
          <span>Atualizar</span>
        </button>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse text-[12.5px]">
          <thead>
            <tr className="bg-[#F9FAFB] border-b border-[#E6E8EC] text-[#5F6368]">
              <th className="py-2.5 px-3">Data/Hora</th>
              <th className="py-2.5 px-3">Ator</th>
              <th className="py-2.5 px-3">Ação</th>
              <th className="py-2.5 px-3">Alvo</th>
              <th className="py-2.5 px-3">Detalhes</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#F0F1F4]">
            {logs.map((log) => (
              <tr key={log.id} className="hover:bg-[#FAFAFB]">
                <td className="py-2.5 px-3 whitespace-nowrap text-[#5F6368]">
                  {new Date(log.created_at).toLocaleString('pt-BR')}
                </td>
                <td className="py-2.5 px-3">
                  <span className="font-bold text-[#16181D]">{log.actor_role}</span>
                  <div className="text-[11px] text-[#5F6368]">{log.actor_email}</div>
                </td>
                <td className="py-2.5 px-3 font-mono text-[11.5px] font-semibold text-[#8E1F32]">
                  {log.action}
                </td>
                <td className="py-2.5 px-3">
                  {log.target_type} ({log.target_id})
                </td>
                <td className="py-2.5 px-3 text-[#4B5563]">{log.details}</td>
              </tr>
            ))}
            {logs.length === 0 && (
              <tr>
                <td colSpan={5} className="py-8 text-center text-[#5F6368]">
                  Nenhum evento de auditoria registrado ainda.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
