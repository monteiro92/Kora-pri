import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  Check,
  CheckCircle2,
  ClipboardCheck,
  FileCheck2,
  Headset,
  History,
  LayoutDashboard,
  Lock,
  LogOut,
  Package,
  Plus,
  RefreshCw,
  Search,
  Shield,
  Store as StoreIcon,
  Wrench,
  X,
} from 'lucide-react';
import { useKora } from '../../context/KoraContext';
import {
  approveAdminStoreApi,
  AuditLogRecord,
  ComplaintReportRecord,
  createAdminStoreApi,
  fetchAdminAuditLogsApi,
  fetchAdminOrdersApi,
  fetchAdminReportsApi,
  fetchAdminStoresApi,
  fetchAdminSupportTicketsApi,
  ManagedStoreRecord,
  updateAdminReportApi,
  verifyAdminStoreDocsApi,
} from '../../services/rbacApi';
import { PlanId } from '../../types';
import { formatBRL, getPlanLabel, getStoreStatusLabel, ORDER_STATUS_LABEL } from '../../utils/format';
import { KoraLogo } from '../BrandUI';
import { useZunetTheme } from '../../context/ThemeContext';
import { ThemeSwitcher } from '../ThemeSwitcher';

type AdminSection = 'dashboard' | 'lojas' | 'catalogo' | 'suporte' | 'relatorios';

const PERMISSION_LABELS: {
  key: keyof NonNullable<ReturnType<typeof useKora>['operationalAdmin']>['permissions'];
  label: string;
}[] = [
  { key: 'canManageStores', label: 'Gerenciar lojas' },
  { key: 'canVerifyDocs', label: 'Verificar documentos' },
  { key: 'canApproveStores', label: 'Aprovar/Recusar lojas' },
  { key: 'canManageProducts', label: 'Gerenciar produtos' },
  { key: 'canManageServices', label: 'Gerenciar serviços' },
  { key: 'canManageCategories', label: 'Gerenciar categorias' },
  { key: 'canManageSupport', label: 'Suporte e denúncias' },
  { key: 'canViewReports', label: 'Relatórios e histórico' },
];

export function OperationalAdminApp({ onLogout }: { onLogout?: () => void }) {
  const {
    state,
    logout,
    operationalAdmin,
    operationalAdminToken,
    storeProducts,
    storeCategories,
    refreshStoreProducts,
    syncManagedStoresIntoState,
    syncServerOrdersIntoState,
    syncServerTicketsIntoState,
    masterResolveTicket,
  } = useKora();

  const handleLogout = onLogout ?? logout;
  const { theme } = useZunetTheme();

  const [section, setSection] = useState<AdminSection>('dashboard');
  const [stores, setStores] = useState<ManagedStoreRecord[]>([]);
  const [reports, setReports] = useState<ComplaintReportRecord[]>([]);
  const [logs, setLogs] = useState<AuditLogRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [search, setSearch] = useState('');

  // Modal cadastrar loja
  const [createOpen, setCreateOpen] = useState(false);
  const [storeName, setStoreName] = useState('');
  const [ownerName, setOwnerName] = useState('');
  const [ownerEmail, setOwnerEmail] = useState('');
  const [ownerPassword, setOwnerPassword] = useState('');
  const [document, setDocument] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [address, setAddress] = useState('');
  const [neighborhood, setNeighborhood] = useState('Centro');
  const [city, setCity] = useState('Balsas - MA');
  const [categoryLabel, setCategoryLabel] = useState('Smartphones e Assistência');
  const [plan, setPlan] = useState<PlanId>('gratis');
  const [submitting, setSubmitting] = useState(false);

  const perms = operationalAdmin?.permissions;

  const showToast = (msg: string) => {
    setFeedback(msg);
    setErrorMsg(null);
    setTimeout(() => setFeedback(null), 3500);
  };

  const loadOperationalData = useCallback(async (silent = false) => {
    if (!operationalAdminToken || !perms) return;
    if (!silent) {
      setLoading(true);
      setErrorMsg(null);
    }
    try {
      const tasks: Promise<void>[] = [
        fetchAdminOrdersApi(operationalAdminToken)
          .then((res) => {
            if (Array.isArray(res.orders)) {
              syncServerOrdersIntoState(res.orders);
            }
          })
          .catch(() => {}),
      ];
      if (perms.canManageStores || perms.canVerifyDocs || perms.canApproveStores) {
        tasks.push(
          fetchAdminStoresApi(operationalAdminToken).then((res) => {
            setStores(res.stores);
            syncManagedStoresIntoState(res.stores);
          })
        );
      }
      if (perms.canManageSupport) {
        tasks.push(
          fetchAdminReportsApi(operationalAdminToken).then((res) => setReports(res.reports))
        );
        tasks.push(
          fetchAdminSupportTicketsApi(operationalAdminToken)
            .then((res) => {
              if (Array.isArray(res.tickets)) {
                syncServerTicketsIntoState(res.tickets);
              }
            })
            .catch(() => {})
        );
      }
      if (perms.canViewReports) {
        tasks.push(
          fetchAdminAuditLogsApi(operationalAdminToken).then((res) => setLogs(res.logs))
        );
      }
      await Promise.all(tasks);
      await refreshStoreProducts();
    } catch (err) {
      if (!silent) {
        setErrorMsg(
          err instanceof Error ? err.message : 'Erro ao carregar dados administrativos.'
        );
      }
    } finally {
      if (!silent) setLoading(false);
    }
  }, [
    operationalAdminToken,
    perms,
    refreshStoreProducts,
    syncManagedStoresIntoState,
    syncServerOrdersIntoState,
    syncServerTicketsIntoState,
  ]);

  useEffect(() => {
    void loadOperationalData(false);
    const intervalId = window.setInterval(() => {
      if (window.document.visibilityState === 'visible') {
        void loadOperationalData(true);
      }
    }, 12000);
    const onVisible = () => {
      if (window.document.visibilityState === 'visible') {
        void loadOperationalData(true);
      }
    };
    window.document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.clearInterval(intervalId);
      window.document.removeEventListener('visibilitychange', onVisible);
    };
  }, [loadOperationalData]);

  const navItems = useMemo(() => {
    const items: {
      id: AdminSection;
      label: string;
      icon: React.ComponentType<{ size?: number; strokeWidth?: number; className?: string }>;
    }[] = [{ id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard }];

    if (perms?.canManageStores || perms?.canVerifyDocs || perms?.canApproveStores) {
      items.push({ id: 'lojas', label: 'Lojas e Documentos', icon: StoreIcon });
    }
    if (perms?.canManageProducts || perms?.canManageServices || perms?.canManageCategories) {
      items.push({ id: 'catalogo', label: 'Produtos e Serviços', icon: Package });
    }
    if (perms?.canManageSupport) {
      items.push({ id: 'suporte', label: 'Suporte e Denúncias', icon: Headset });
    }
    if (perms?.canViewReports) {
      items.push({ id: 'relatorios', label: 'Relatórios e Histórico', icon: BarChart3 });
    }
    return items;
  }, [perms]);

  if (!operationalAdmin || !operationalAdminToken || !perms) {
    return (
      <div className="min-h-dvh w-full bg-[#F8F8F9] flex items-center justify-center p-6">
        <div className="w-full max-w-[380px] bg-white border border-[#E4E4E7] rounded-2xl p-6 text-center space-y-3">
          <Lock size={28} className="mx-auto text-[#BE263E]" />
          <h1 className="text-[18px] font-extrabold text-[#16181D]">
            Sessão administrativa expirada
          </h1>
          <p className="text-[13px] text-[#52525B]">
            Faça login novamente para acessar o Painel ADMIN.
          </p>
          <button
            type="button"
            onClick={handleLogout}
            className="w-full h-[46px] rounded-xl bg-[var(--brand)] text-white text-[14px] font-bold"
          >
            Voltar ao login
          </button>
        </div>
      </div>
    );
  }

  const filteredStores = stores.filter((s) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      s.name.toLowerCase().includes(q) ||
      s.ownerName.toLowerCase().includes(q) ||
      s.ownerEmail.toLowerCase().includes(q) ||
      s.neighborhood.toLowerCase().includes(q)
    );
  });

  const handleCreateStore = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!storeName.trim() || !ownerName.trim() || !ownerEmail.trim() || ownerPassword.length < 8) {
      setErrorMsg('Preencha nome da loja, responsável, e-mail e senha inicial (mín. 8 caracteres).');
      return;
    }
    setSubmitting(true);
    setErrorMsg(null);
    try {
      await createAdminStoreApi(operationalAdminToken, {
        storeName: storeName.trim(),
        ownerName: ownerName.trim(),
        ownerEmail: ownerEmail.trim().toLowerCase(),
        ownerPassword,
        document: document.trim() || '00.000.000/0001-00',
        whatsapp: whatsapp.trim() || '(99) 99999-0000',
        address: address.trim() || 'Av. Principal, 100',
        neighborhood: neighborhood.trim() || 'Centro',
        city: city.trim() || 'Balsas - MA',
        categoryLabel: categoryLabel.trim() || 'Smartphones e Assistência',
        plan,
      });
      setCreateOpen(false);
      setStoreName('');
      setOwnerName('');
      setOwnerEmail('');
      setOwnerPassword('');
      setDocument('');
      setWhatsapp('');
      setAddress('');
      showToast('Loja cadastrada e enviada para aprovação (status: Em análise).');
      await loadOperationalData();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Não foi possível cadastrar a loja.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifyDocs = async (store: ManagedStoreRecord) => {
    try {
      await verifyAdminStoreDocsApi(operationalAdminToken, store.id, !store.docsVerified);
      showToast(
        !store.docsVerified
          ? `Documentos da loja "${store.name}" verificados.`
          : `Verificação documental removida de "${store.name}".`
      );
      await loadOperationalData();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Sem permissão para verificar documentos.');
    }
  };

  const handleApproveDecision = async (
    store: ManagedStoreRecord,
    decision: 'ativa' | 'recusada'
  ) => {
    try {
      await approveAdminStoreApi(operationalAdminToken, store.id, decision);
      showToast(
        decision === 'ativa'
          ? `Loja "${store.name}" aprovada e ativada.`
          : `Cadastro da loja "${store.name}" recusado.`
      );
      await loadOperationalData();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Sem permissão para aprovar ou recusar lojas.'
      );
    }
  };

  const handleResolveReport = async (
    report: ComplaintReportRecord,
    nextStatus: ComplaintReportRecord['status']
  ) => {
    try {
      await updateAdminReportApi(
        operationalAdminToken,
        report.id,
        nextStatus,
        `Atualizado por ${operationalAdmin.name} em ${new Date().toLocaleDateString('pt-BR')}`
      );
      showToast(`Denúncia marcada como ${nextStatus}.`);
      await loadOperationalData();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao atualizar denúncia.');
    }
  };

  const activeStoresCount = stores.filter((s) => s.status === 'ativa').length;
  const pendingStoresCount = stores.filter((s) => s.status === 'em_analise').length;
  const verifiedDocsCount = stores.filter((s) => s.docsVerified).length;

  const isLightTheme = theme === 'claro';
  const isRedTheme = theme === 'vermelho';
  const sidebarClass = isLightTheme
    ? 'bg-[#FFFFFF] text-[#09090B] border-r border-[#E4E4E7]'
    : isRedTheme
    ? 'bg-[#B01E23] text-[#FFFFFF] border-r border-[#FFFFFF]/18'
    : 'bg-[#111115] text-[#F4F4F5] border-r border-[#24242C]';
  const mobileHeaderClass = isLightTheme
    ? 'bg-[#FFFFFF] text-[#09090B] border-b border-[#E4E4E7]'
    : isRedTheme
    ? 'bg-[#B01E23] text-[#FFFFFF]'
    : 'bg-[#111115] text-[#F4F4F5] border-b border-[#24242C]';

  return (
    <div className="min-h-dvh w-full bg-[var(--z-canvas)] text-[var(--z-ink)] flex flex-col lg:flex-row transition-colors duration-200">
      {/* Sidebar Desktop */}
      <aside
        data-theme-static="true"
        className={`hidden lg:flex lg:w-[264px] shrink-0 flex-col justify-between p-5 transition-colors duration-200 ${sidebarClass}`}
      >
        <div>
          <div className={`pb-5 border-b ${isLightTheme ? 'border-[#E4E4E7]' : 'border-white/15'}`}>
            <KoraLogo size="md" dark={!isLightTheme} suffix="admin" />
            <p
              className={`text-[12px] mt-2 ${
                isLightTheme
                  ? 'text-[#52525B]'
                  : isRedTheme
                  ? 'text-[#FFFFFF]/85'
                  : 'text-white/60'
              }`}
            >
              Painel Operacional · Permissões delegadas pelo MASTER
            </p>
          </div>

          <nav className="mt-5 space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = section === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSection(item.id)}
                  className={`w-full h-[44px] px-3.5 rounded-[12px] text-[13.5px] font-semibold flex items-center gap-3 transition-colors ${
                    active
                      ? isRedTheme
                        ? 'bg-[#FFFFFF] text-[#B01E23] shadow-xs'
                        : 'bg-[var(--brand)] text-white'
                      : isLightTheme
                      ? 'text-[#3F3F46] hover:bg-[#F4F4F5] hover:text-[#09090B]'
                      : isRedTheme
                      ? 'text-[#FFFFFF]/90 hover:bg-white/14 hover:text-white'
                      : 'text-white/75 hover:bg-white/10 hover:text-white'
                  }`}
                >
                  <Icon size={18} strokeWidth={2} />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>

          <div
            className={`mt-6 rounded-[12px] border p-3 text-[11.5px] space-y-1 ${
              isLightTheme
                ? 'bg-[#F8FAFC] border-[#E4E4E7] text-[#52525B]'
                : 'bg-white/8 border-white/15 text-white/80'
            }`}
          >
            <div
              className={`flex items-center gap-1.5 font-semibold ${
                isLightTheme ? 'text-[#09090B]' : 'text-white'
              }`}
            >
              <Shield size={14} className={isLightTheme ? 'text-[#B01E23]' : 'text-[#FCA5A5]'} />
              <span>Escopo restrito</span>
            </div>
            <p>
              Criação de admins, alteração de permissões e suspensão global de lojas são
              exclusivas do Painel MASTER.
            </p>
          </div>
        </div>

        <div className={`pt-4 border-t space-y-3 ${isLightTheme ? 'border-[#E4E4E7]' : 'border-white/15'}`}>
          <ThemeSwitcher
            variant="sidebar"
            title="Tema global"
            surfaceTone={isLightTheme ? 'light' : isRedTheme ? 'red' : 'dark'}
          />

          <div>
            <p
              className={`text-[13px] font-bold truncate ${
                isLightTheme ? 'text-[#09090B]' : 'text-white'
              }`}
            >
              {operationalAdmin.name}
            </p>
            <p
              className={`text-[11.5px] truncate ${
                isLightTheme ? 'text-[#52525B]' : 'text-white/70'
              }`}
            >
              {operationalAdmin.email}
            </p>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className={`w-full h-[42px] rounded-[11px] text-[13px] font-semibold inline-flex items-center justify-center gap-2 transition-colors ${
              isLightTheme
                ? 'bg-[#F4F4F5] hover:bg-[#E4E4E7] text-[#09090B]'
                : 'bg-white/12 hover:bg-white/20 text-white'
            }`}
          >
            <LogOut size={16} />
            <span>Sair do Painel ADMIN</span>
          </button>
        </div>
      </aside>

      {/* Mobile Header */}
      <header
        data-theme-static="true"
        className={`lg:hidden px-4 py-3 space-y-2.5 transition-colors duration-200 ${mobileHeaderClass}`}
      >
        <div className="flex items-center justify-between gap-2">
          <KoraLogo size="sm" dark={!isLightTheme} suffix="admin" />
          <button
            type="button"
            onClick={handleLogout}
            className={`h-[38px] px-3 rounded-[10px] text-[12.5px] font-semibold inline-flex items-center gap-1.5 ${
              isLightTheme
                ? 'bg-[#F4F4F5] text-[#09090B]'
                : 'bg-white/15 text-white'
            }`}
          >
            <LogOut size={15} />
            <span>Sair</span>
          </button>
        </div>
        <div className="flex items-center justify-between gap-2">
          <ThemeSwitcher
            variant="compact"
            surfaceTone={isLightTheme ? 'light' : isRedTheme ? 'red' : 'dark'}
          />
        </div>
      </header>

      {/* Mobile Nav */}
      <div className="lg:hidden bg-[var(--z-surface)] border-b border-[var(--z-border)] px-3 py-2 flex gap-1.5 overflow-x-auto">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = section === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setSection(item.id)}
              className={`shrink-0 h-[38px] px-3 rounded-[10px] text-[12.5px] font-semibold inline-flex items-center gap-1.5 ${
                active ? 'bg-[var(--brand)] text-white' : 'bg-[var(--z-surface-subtle)] text-[var(--z-ink)]'
              }`}
            >
              <Icon size={15} />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      {/* Main content */}
      <main className="flex-1 min-w-0 p-4 lg:p-8 max-w-[1280px] w-full mx-auto space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-[22px] font-extrabold tracking-[-0.4px] text-[#16181D]">
              {navItems.find((n) => n.id === section)?.label ?? 'Painel ADMIN'}
            </h1>
            <p className="text-[13px] text-[#5F6368]">
              Operador autenticado: {operationalAdmin.name} ({operationalAdmin.email})
            </p>
          </div>
          <button
            type="button"
            onClick={() => void loadOperationalData()}
            disabled={loading}
            className="h-[40px] px-3.5 rounded-[10px] border border-[#D5D8DF] bg-white hover:bg-[#F9FAFB] text-[13px] font-semibold text-[#16181D] inline-flex items-center gap-2"
          >
            <RefreshCw size={15} className={loading ? 'animate-spin' : ''} />
            <span>Atualizar</span>
          </button>
        </div>

        {feedback && (
          <div className="rounded-[12px] bg-[#ECFDF5] border border-[#A7F3D0] px-4 py-3 text-[13px] font-semibold text-[#065F46] flex items-center gap-2">
            <CheckCircle2 size={17} />
            <span>{feedback}</span>
          </div>
        )}

        {errorMsg && (
          <div className="rounded-[12px] bg-[#FEF2F2] border border-[#FECACA] px-4 py-3 text-[13px] font-semibold text-[#991B1B] flex items-center gap-2">
            <AlertTriangle size={17} />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* DASHBOARD */}
        {section === 'dashboard' && (
          <div className="space-y-5">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
              <div className="bg-white border border-[#E6E8EC] rounded-[16px] p-4">
                <p className="text-[12px] font-semibold text-[#5F6368]">Lojas ativas</p>
                <p className="text-[26px] font-extrabold text-[#16181D] mt-1">
                  {activeStoresCount}
                </p>
              </div>
              <div className="bg-white border border-[#E6E8EC] rounded-[16px] p-4">
                <p className="text-[12px] font-semibold text-[#5F6368]">Aguardando aprovação</p>
                <p className="text-[26px] font-extrabold text-[#B45309] mt-1">
                  {pendingStoresCount}
                </p>
              </div>
              <div className="bg-white border border-[#E6E8EC] rounded-[16px] p-4">
                <p className="text-[12px] font-semibold text-[#5F6368]">Docs verificados</p>
                <p className="text-[26px] font-extrabold text-[#047857] mt-1">
                  {verifiedDocsCount}
                </p>
              </div>
              <div className="bg-white border border-[#E6E8EC] rounded-[16px] p-4">
                <p className="text-[12px] font-semibold text-[#5F6368]">Produtos no marketplace</p>
                <p className="text-[26px] font-extrabold text-[#16181D] mt-1">
                  {storeProducts.length}
                </p>
              </div>
            </div>

            <div className="bg-white border border-[#E6E8EC] rounded-[16px] p-5 space-y-3">
              <h2 className="text-[15px] font-bold text-[#16181D]">
                Permissões concedidas pelo MASTER
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                {PERMISSION_LABELS.map((p) => {
                  const granted = Boolean(perms[p.key]);
                  return (
                    <div
                      key={p.key}
                      className={`rounded-[12px] border px-3 py-2.5 text-[12.5px] font-semibold flex items-center justify-between ${
                        granted
                          ? 'bg-[#ECFDF5] border-[#A7F3D0] text-[#065F46]'
                          : 'bg-[#F3F4F6] border-[#E5E7EB] text-[#6B7280]'
                      }`}
                    >
                      <span>{p.label}</span>
                      {granted ? <Check size={15} /> : <Lock size={14} />}
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="bg-white border border-[#E6E8EC] rounded-[16px] p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-[15px] font-bold text-[#16181D]">
                  Pedidos e orçamentos recentes ({state.orders.length})
                </h2>
                <span className="text-[12px] font-semibold text-[#5F6368]">
                  Sincronização automática ativa
                </span>
              </div>
              {state.orders.length === 0 ? (
                <p className="text-[13px] text-[#5F6368]">
                  Nenhum pedido ou orçamento recebido ainda.
                </p>
              ) : (
                <div className="divide-y divide-[#F0F1F4]">
                  {state.orders.slice(0, 8).map((ord) => (
                    <div
                      key={ord.id}
                      className="py-2.5 flex flex-wrap items-center justify-between gap-2 text-[13px]"
                    >
                      <div className="min-w-0">
                        <p className="font-bold text-[#16181D] truncate">
                          #{ord.code} · {ord.serviceName}
                        </p>
                        <p className="text-[12px] text-[#5F6368] truncate">
                          {ord.storeName} · {ord.clientName} · {ord.deviceModel}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-[12px] font-bold text-[#16181D]">
                          {ord.total > 0 ? formatBRL(ord.total) : 'Orçamento'}
                        </span>
                        <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#F3F4F6] text-[#374151]">
                          {ORDER_STATUS_LABEL[ord.status] ?? ord.status}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* LOJAS E DOCUMENTOS */}
        {section === 'lojas' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="relative flex-1 min-w-[220px] max-w-[380px]">
                <Search
                  size={16}
                  className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#6B7280]"
                />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Buscar loja, responsável ou e-mail..."
                  className="w-full h-[42px] pl-10 pr-3 rounded-[12px] border border-[#D5D8DF] bg-white text-[13.5px] outline-none focus:border-[var(--brand)]"
                />
              </div>

              {perms.canManageStores && (
                <button
                  type="button"
                  onClick={() => setCreateOpen(true)}
                  className="h-[42px] px-4 rounded-[12px] bg-[var(--brand)] hover:bg-[var(--brand-hover)] text-white text-[13.5px] font-bold inline-flex items-center gap-2"
                >
                  <Plus size={16} />
                  <span>Cadastrar loja</span>
                </button>
              )}
            </div>

            <div className="bg-white border border-[#E6E8EC] rounded-[16px] overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-[#F9FAFB] border-b border-[#E6E8EC] text-[12px] font-bold text-[#5F6368]">
                      <th className="py-3 px-4">Loja</th>
                      <th className="py-3 px-4">Responsável / E-mail</th>
                      <th className="py-3 px-4">Plano</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4">Documentos</th>
                      <th className="py-3 px-4 text-right">Ações permitidas</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F0F1F4] text-[13px]">
                    {filteredStores.map((st) => (
                      <tr key={st.id} className="hover:bg-[#FAFAFB]">
                        <td className="py-3.5 px-4">
                          <p className="font-bold text-[#16181D]">{st.name}</p>
                          <p className="text-[11.5px] text-[#5F6368]">
                            {st.neighborhood} · {st.city}
                          </p>
                        </td>
                        <td className="py-3.5 px-4">
                          <p className="font-medium text-[#16181D]">{st.ownerName}</p>
                          <p className="text-[11.5px] text-[#5F6368]">{st.ownerEmail}</p>
                        </td>
                        <td className="py-3.5 px-4 font-semibold">{getPlanLabel(st.plan)}</td>
                        <td className="py-3.5 px-4">
                          <span
                            className={`inline-flex px-2.5 py-1 rounded-full text-[11.5px] font-bold ${
                              st.status === 'ativa'
                                ? 'bg-[#DCFCE7] text-[#166534]'
                                : st.status === 'em_analise'
                                ? 'bg-[#FEF3C7] text-[#92400E]'
                                : 'bg-[#FEE2E2] text-[#991B1B]'
                            }`}
                          >
                            {getStoreStatusLabel(st.status).label}
                          </span>
                        </td>
                        <td className="py-3.5 px-4">
                          <span
                            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11.5px] font-bold ${
                              st.docsVerified
                                ? 'bg-[#DBEAFE] text-[#1E40AF]'
                                : 'bg-[#F3F4F6] text-[#4B5563]'
                            }`}
                          >
                            <FileCheck2 size={13} />
                            {st.docsVerified ? 'Verificados' : 'Pendente'}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 text-right">
                          <div className="inline-flex flex-wrap justify-end gap-1.5">
                            {perms.canVerifyDocs && (
                              <button
                                type="button"
                                onClick={() => void handleVerifyDocs(st)}
                                className="h-[34px] px-2.5 rounded-[9px] border border-[#D5D8DF] bg-white hover:bg-[#F3F4F6] text-[12px] font-semibold text-[#16181D]"
                              >
                                {st.docsVerified ? 'Desmarcar docs' : 'Verificar docs'}
                              </button>
                            )}
                            {perms.canApproveStores && st.status === 'em_analise' && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => void handleApproveDecision(st, 'ativa')}
                                  className="h-[34px] px-2.5 rounded-[9px] bg-[#0E7A3E] text-white text-[12px] font-bold"
                                >
                                  Aprovar
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void handleApproveDecision(st, 'recusada')}
                                  className="h-[34px] px-2.5 rounded-[9px] bg-[#B91C1C] text-white text-[12px] font-bold"
                                >
                                  Recusar
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                    {filteredStores.length === 0 && (
                      <tr>
                        <td colSpan={6} className="py-8 text-center text-[#5F6368]">
                          Nenhuma loja encontrada.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* PRODUTOS, SERVIÇOS E CATEGORIAS */}
        {section === 'catalogo' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {perms.canManageProducts && (
              <div className="bg-white border border-[#E6E8EC] rounded-[16px] p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-[15px] font-bold flex items-center gap-2">
                    <Package size={17} className="text-[var(--brand)]" />
                    <span>Produtos cadastrados ({storeProducts.length})</span>
                  </h2>
                </div>
                <div className="divide-y divide-[#F0F1F4] max-h-[420px] overflow-y-auto">
                  {storeProducts.map((p) => (
                    <div key={p.id} className="py-2.5 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-[13.5px] font-bold truncate">{p.name}</p>
                        <p className="text-[12px] text-[#5F6368]">
                          {p.category} · Loja {p.storeId} · Estoque: {p.stockQuantity ?? 0}
                        </p>
                      </div>
                      <span className="text-[13.5px] font-extrabold text-[#16181D] shrink-0">
                        {formatBRL(p.price)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {perms.canManageServices && (
              <div className="bg-white border border-[#E6E8EC] rounded-[16px] p-5 space-y-3">
                <h2 className="text-[15px] font-bold flex items-center gap-2">
                  <Wrench size={17} className="text-[var(--brand)]" />
                  <span>Serviços de assistência ({state.services.length})</span>
                </h2>
                <div className="divide-y divide-[#F0F1F4] max-h-[420px] overflow-y-auto">
                  {state.services.map((srv) => (
                    <div key={srv.id} className="py-2.5 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-[13.5px] font-bold truncate">{srv.name}</p>
                        <p className="text-[12px] text-[#5F6368]">
                          {srv.category} · {srv.deviceModel} · {srv.estimatedTime}
                        </p>
                      </div>
                      <span className="text-[13.5px] font-extrabold shrink-0">
                        {formatBRL(srv.price)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {perms.canManageCategories && (
              <div className="bg-white border border-[#E6E8EC] rounded-[16px] p-5 space-y-3 lg:col-span-2">
                <h2 className="text-[15px] font-bold">
                  Categorias de catálogo ({storeCategories.length})
                </h2>
                <div className="flex flex-wrap gap-2">
                  {storeCategories.map((cat) => (
                    <span
                      key={cat.id}
                      className="px-3 py-1.5 rounded-[10px] bg-[#F3F4F6] text-[12.5px] font-semibold text-[#16181D]"
                    >
                      {cat.name}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* SUPORTE E DENÚNCIAS */}
        {section === 'suporte' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="bg-white border border-[#E6E8EC] rounded-[16px] p-5 space-y-3">
              <h2 className="text-[15px] font-bold flex items-center gap-2">
                <ClipboardCheck size={17} className="text-[var(--brand)]" />
                <span>Denúncias e moderação ({reports.length})</span>
              </h2>
              <div className="space-y-3">
                {reports.map((rep) => (
                  <div
                    key={rep.id}
                    className="rounded-[12px] border border-[#E6E8EC] p-3.5 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[13px] font-bold">{rep.target_name}</span>
                      <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-[#F3F4F6]">
                        {rep.status}
                      </span>
                    </div>
                    <p className="text-[12.5px] text-[#4B5563]">{rep.reason}</p>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => void handleResolveReport(rep, 'resolvida')}
                        className="h-[32px] px-3 rounded-[8px] bg-[#0E7A3E] text-white text-[12px] font-bold"
                      >
                        Resolver
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleResolveReport(rep, 'arquivada')}
                        className="h-[32px] px-3 rounded-[8px] border border-[#D5D8DF] text-[12px] font-semibold"
                      >
                        Arquivar
                      </button>
                    </div>
                  </div>
                ))}
                {reports.length === 0 && (
                  <p className="text-[13px] text-[#5F6368]">Nenhuma denúncia pendente.</p>
                )}
              </div>
            </div>

            <div className="bg-white border border-[#E6E8EC] rounded-[16px] p-5 space-y-3">
              <h2 className="text-[15px] font-bold flex items-center gap-2">
                <Headset size={17} className="text-[var(--brand)]" />
                <span>Chamados de suporte ({state.tickets.length})</span>
              </h2>
              <div className="space-y-3">
                {state.tickets.map((t) => (
                  <div
                    key={t.id}
                    className="rounded-[12px] border border-[#E6E8EC] p-3.5 space-y-1.5"
                  >
                    <div className="flex items-center justify-between">
                      <p className="text-[13px] font-bold">{t.subject}</p>
                      <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-[#F3F4F6]">
                        {t.status}
                      </span>
                    </div>
                    <p className="text-[12.5px] text-[#4B5563]">{t.message}</p>
                    {t.status !== 'resolvido' && (
                      <button
                        type="button"
                        onClick={() => masterResolveTicket(t.id)}
                        className="h-[32px] px-3 rounded-[8px] bg-[var(--brand)] text-white text-[12px] font-bold mt-1"
                      >
                        Marcar como resolvido
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* RELATÓRIOS E HISTÓRICO */}
        {section === 'relatorios' && (
          <div className="bg-white border border-[#E6E8EC] rounded-[16px] p-5 space-y-3">
            <h2 className="text-[15px] font-bold flex items-center gap-2">
              <History size={17} className="text-[var(--brand)]" />
              <span>Histórico das suas ações administrativas ({logs.length})</span>
            </h2>
            <div className="divide-y divide-[#F0F1F4]">
              {logs.map((log) => (
                <div key={log.id} className="py-3 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-[13px] font-bold text-[#16181D]">{log.action}</p>
                    <p className="text-[12px] text-[#5F6368]">
                      {log.target_type} ({log.target_id}) · {log.details}
                    </p>
                  </div>
                  <span className="text-[11.5px] font-semibold text-[#6B7280]">
                    {new Date(log.created_at).toLocaleString('pt-BR')}
                  </span>
                </div>
              ))}
              {logs.length === 0 && (
                <p className="text-[13px] text-[#5F6368] py-4">
                  Nenhuma ação registrada ainda nesta conta.
                </p>
              )}
            </div>
          </div>
        )}
      </main>

      {/* Modal Cadastrar Loja */}
      {createOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="w-full max-w-[520px] bg-white rounded-[20px] p-5 max-h-[90dvh] overflow-y-auto space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-[18px] font-extrabold text-[#16181D]">
                Cadastrar nova loja (ADMIN)
              </h2>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                aria-label="Fechar"
                className="w-[36px] h-[36px] rounded-full hover:bg-[#F3F4F6] flex items-center justify-center"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleCreateStore} className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  required
                  value={storeName}
                  onChange={(e) => setStoreName(e.target.value)}
                  placeholder="Nome da loja"
                  className="h-[44px] px-3 rounded-[10px] border border-[#D5D8DF] text-[14px]"
                />
                <input
                  required
                  value={ownerName}
                  onChange={(e) => setOwnerName(e.target.value)}
                  placeholder="Nome do responsável"
                  className="h-[44px] px-3 rounded-[10px] border border-[#D5D8DF] text-[14px]"
                />
                <input
                  required
                  type="email"
                  value={ownerEmail}
                  onChange={(e) => setOwnerEmail(e.target.value)}
                  placeholder="E-mail de acesso da loja"
                  className="h-[44px] px-3 rounded-[10px] border border-[#D5D8DF] text-[14px]"
                />
                <input
                  required
                  type="password"
                  minLength={8}
                  value={ownerPassword}
                  onChange={(e) => setOwnerPassword(e.target.value)}
                  placeholder="Senha inicial (mín. 8 caracteres)"
                  className="h-[44px] px-3 rounded-[10px] border border-[#D5D8DF] text-[14px]"
                />
                <input
                  value={document}
                  onChange={(e) => setDocument(e.target.value)}
                  placeholder="CNPJ ou CPF"
                  className="h-[44px] px-3 rounded-[10px] border border-[#D5D8DF] text-[14px]"
                />
                <input
                  value={whatsapp}
                  onChange={(e) => setWhatsapp(e.target.value)}
                  placeholder="WhatsApp (99) 99999-9999"
                  className="h-[44px] px-3 rounded-[10px] border border-[#D5D8DF] text-[14px]"
                />
                <input
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="Endereço"
                  className="h-[44px] px-3 rounded-[10px] border border-[#D5D8DF] text-[14px]"
                />
                <input
                  value={neighborhood}
                  onChange={(e) => setNeighborhood(e.target.value)}
                  placeholder="Bairro"
                  className="h-[44px] px-3 rounded-[10px] border border-[#D5D8DF] text-[14px]"
                />
                <input
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="Cidade - UF"
                  className="h-[44px] px-3 rounded-[10px] border border-[#D5D8DF] text-[14px]"
                />
                <select
                  value={plan}
                  onChange={(e) => setPlan(e.target.value as PlanId)}
                  className="h-[44px] px-3 rounded-[10px] border border-[#D5D8DF] text-[14px] bg-white"
                >
                  <option value="gratis">Grátis</option>
                  <option value="destaque">Destaque</option>
                  <option value="profissional">Profissional</option>
                  <option value="business">Business</option>
                </select>
              </div>
              <input
                value={categoryLabel}
                onChange={(e) => setCategoryLabel(e.target.value)}
                placeholder="Categoria comercial"
                className="w-full h-[44px] px-3 rounded-[10px] border border-[#D5D8DF] text-[14px]"
              />

              <p className="text-[12px] text-[#5F6368]">
                Lojas cadastradas pelo ADMIN entram automaticamente em <strong>Em análise</strong>{' '}
                para aprovação do MASTER.
              </p>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="h-[44px] px-4 rounded-[11px] border border-[#D5D8DF] text-[13.5px] font-semibold"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="h-[44px] px-5 rounded-[11px] bg-[var(--brand)] text-white text-[13.5px] font-bold disabled:opacity-60"
                >
                  {submitting ? 'Salvando...' : 'Salvar loja'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
