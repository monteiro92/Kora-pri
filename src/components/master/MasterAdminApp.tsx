import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  ClipboardCheck,
  CreditCard,
  Eye,
  EyeOff,
  Headset,
  History,
  Image as ImageIcon,
  KeyRound,
  LayoutDashboard,
  Loader2,
  Lock,
  LogOut,
  MapPin,
  Plus,
  RefreshCw,
  Search,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Store as StoreIcon,
  Trash2,
  Upload,
  User,
  Wallet,
  X,
  Zap,
} from 'lucide-react';
import { BALSAS_NEIGHBORHOODS } from '../../utils/seedData';
import { useKora } from '../../context/KoraContext';
import { PlanAddon, PlanConfig, PlanId, Store, StoreStatus } from '../../types';
import {
  formatBRL,
  formatBRLCents,
  formatCpfCnpj,
  formatPhoneBR,
  formatShortDate,
  getPlanLabel,
  getStoreStatusLabel,
  readImageAsLogoDataUrl,
} from '../../utils/format';
import { EmptyState, KoraLogo, StoreAvatar, VerifiedBadge } from '../BrandUI';
import { BannerManagerSection } from './BannerManagerSection';
import { StoreRotationSection } from './StoreRotationSection';
import { ZunetAdminTickerManager } from '../ZunetLocationTicker';
import {
  MasterAdminsSection,
  MasterAuditLogsSection,
  MasterUsersReportsSection,
} from './MasterGovernanceSections';
import {
  fetchAdminOrdersApi,
  fetchAdminStoresApi,
  fetchAdminSupportTicketsApi,
} from '../../services/rbacApi';
import {
  DemoAuthApiError,
  DemoAuthStatus,
  DemoRole,
  fetchDemoAuthStatus,
  loginDemoAuth,
  setupDemoAuthPassword,
} from '../../services/demoAuthApi';
import { useZunetTheme } from '../../context/ThemeContext';
import { ThemeSwitcher } from '../ThemeSwitcher';

type MasterSection =
  | 'visao_geral'
  | 'lojas'
  | 'administradores'
  | 'cidades'
  | 'aprovacoes'
  | 'denuncias'
  | 'planos'
  | 'financeiro'
  | 'banners'
  | 'frases'
  | 'rodizio'
  | 'suporte'
  | 'auditoria';

const NAV_ITEMS: {
  id: MasterSection;
  label: string;
  icon: React.ComponentType<{ size?: number; strokeWidth?: number; className?: string }>;
}[] = [
  { id: 'visao_geral', label: 'Visão geral', icon: LayoutDashboard },
  { id: 'lojas', label: 'Lojas', icon: StoreIcon },
  { id: 'administradores', label: 'Administradores', icon: Shield },
  { id: 'cidades', label: 'Cidades', icon: MapPin },
  { id: 'aprovacoes', label: 'Aprovações', icon: ClipboardCheck },
  { id: 'denuncias', label: 'Usuários e Denúncias', icon: ShieldAlert },
  { id: 'planos', label: 'Planos e cobrança', icon: CreditCard },
  { id: 'financeiro', label: 'Financeiro', icon: Wallet },
  { id: 'banners', label: 'Gerenciar Banners', icon: ImageIcon },
  { id: 'frases', label: 'Loop de Frases', icon: Zap },
  { id: 'rodizio', label: 'Rodízio de Lojas', icon: RefreshCw },
  { id: 'suporte', label: 'Suporte', icon: Headset },
  { id: 'auditoria', label: 'Logs de Auditoria', icon: History },
];

const BR_UFS = [
  'MA', 'PI', 'TO', 'PA', 'BA', 'CE', 'PE', 'RN', 'PB', 'AL', 'SE',
  'SP', 'RJ', 'MG', 'ES', 'PR', 'SC', 'RS', 'DF', 'GO', 'MT', 'MS',
  'AM', 'AC', 'AP', 'RO', 'RR',
] as const;

export function MasterAdminApp({
  onLogout,
  onOpenPlans,
  onNavigatePortal,
}: {
  onLogout?: () => void;
  onOpenPlans?: () => void;
  onNavigatePortal?: (path: string) => void;
}) {
  const {
    state,
    currentUser,
    logout,
    masterUpdateStoreStatus,
    masterToggleStoreVerified,
    masterUpdateStoreCity,
    masterCreateStore,
    masterAddCity,
    masterToggleCityAvailable,
    masterDeleteCity,
    updateStoreLogo,
    masterUpdatePlan,
    masterUpdateAddon,
    masterUpdateInvoiceStatus,
    masterCreateInvoice,
    refreshPublicBanners,
    refreshStoreRotation,
    masterAdminToken,
    syncManagedStoresIntoState,
    syncServerOrdersIntoState,
    syncServerTicketsIntoState,
    completeDemoLogin,
    masterResolveTicket,
    masterUpdateTickerPhrases,
    masterToggleTickerEnabled,
    masterUpdateTickerInterval,
  } = useKora();

  const handleLogout = onLogout ?? logout;
  const { theme } = useZunetTheme();

  useEffect(() => {
    if (!masterAdminToken) return;
    const syncAll = () => {
      void fetchAdminStoresApi(masterAdminToken)
        .then((res) => syncManagedStoresIntoState(res.stores))
        .catch(() => {});
      void fetchAdminOrdersApi(masterAdminToken)
        .then((res) => syncServerOrdersIntoState(res.orders))
        .catch(() => {});
      void fetchAdminSupportTicketsApi(masterAdminToken)
        .then((res) => syncServerTicketsIntoState(res.tickets))
        .catch(() => {});
    };
    syncAll();
    const intervalId = window.setInterval(() => {
      if (document.visibilityState === 'visible') syncAll();
    }, 12000);
    const onVisible = () => {
      if (document.visibilityState === 'visible') syncAll();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [
    masterAdminToken,
    syncManagedStoresIntoState,
    syncServerOrdersIntoState,
    syncServerTicketsIntoState,
  ]);

  const [section, setSection] = useState<MasterSection>('lojas');
  const [search, setSearch] = useState('');
  const [planFilter, setPlanFilter] = useState<'todos' | PlanId>('todos');
  const [statusFilter, setStatusFilter] = useState<'todos' | StoreStatus>('todos');

  const [inspectStoreId, setInspectStoreId] = useState<string | null>(null);
  const [logoFeedback, setLogoFeedback] = useState<string | null>(null);
  const [createStoreOpen, setCreateStoreOpen] = useState(false);
  const [editingPlan, setEditingPlan] = useState<PlanConfig | null>(null);
  const [editingAddon, setEditingAddon] = useState<PlanAddon | null>(null);
  const [addonPriceInput, setAddonPriceInput] = useState('');
  const [addonCycleInput, setAddonCycleInput] = useState('');

  // Form cidades
  const [cityNameInput, setCityNameInput] = useState('');
  const [cityUfInput, setCityUfInput] = useState('MA');
  const [cityAvailableInput, setCityAvailableInput] = useState(true);
  const [cityFeedback, setCityFeedback] = useState<string | null>(null);
  const [cityError, setCityError] = useState<string | null>(null);

  // Form cadastrar loja
  const [newStoreName, setNewStoreName] = useState('');
  const [newOwnerName, setNewOwnerName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newDoc, setNewDoc] = useState('');
  const [newWhatsapp, setNewWhatsapp] = useState('');
  const [newAddress, setNewAddress] = useState('');
  const [newNeighborhood, setNewNeighborhood] = useState('Centro');
  const [newCity, setNewCity] = useState('Balsas - MA');
  const [newPlan, setNewPlan] = useState<PlanId>('gratis');
  const [newCategory, setNewCategory] = useState('Smartphones e Assistência');
  const [newStoreLogoUrl, setNewStoreLogoUrl] = useState<string>('');
  const [createError, setCreateError] = useState<string | null>(null);

  // Form editar plano
  const [planPriceInput, setPlanPriceInput] = useState('');
  const [planCommissionInput, setPlanCommissionInput] = useState('');
  const [planBenefitsInput, setPlanBenefitsInput] = useState('');

  // Nova cobrança
  const [newInvoiceStoreId, setNewInvoiceStoreId] = useState(
    state.stores[0]?.id ?? ''
  );
  const [newInvoiceDue, setNewInvoiceDue] = useState('05/12');

  // Acesso Demo movido para o painel Master Admin
  const [demoModalOpen, setDemoModalOpen] = useState(false);
  const [demoRole, setDemoRole] = useState<DemoRole>('cliente');
  const [demoPassword, setDemoPassword] = useState('');
  const [demoConfirmPassword, setDemoConfirmPassword] = useState('');
  const [showDemoPassword, setShowDemoPassword] = useState(false);
  const [demoAuthStatus, setDemoAuthStatus] = useState<DemoAuthStatus | null>(null);
  const [demoLoadingStatus, setDemoLoadingStatus] = useState(false);
  const [demoSubmitting, setDemoSubmitting] = useState(false);
  const [demoError, setDemoError] = useState<string | null>(null);

  const openDemoModal = () => {
    setDemoRole('cliente');
    setDemoPassword('');
    setDemoConfirmPassword('');
    setShowDemoPassword(false);
    setDemoError(null);
    setDemoModalOpen(true);
    setDemoLoadingStatus(true);
    void fetchDemoAuthStatus()
      .then((status) => setDemoAuthStatus(status))
      .catch(() => setDemoAuthStatus({ setupRequired: false, source: 'db' }))
      .finally(() => setDemoLoadingStatus(false));
  };

  const closeDemoModal = () => {
    if (demoSubmitting) return;
    setDemoModalOpen(false);
    setDemoPassword('');
    setDemoConfirmPassword('');
    setDemoError(null);
  };

  const handleDemoSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setDemoError(null);

    if (!demoPassword) {
      setDemoError('Informe a senha do modo Demo.');
      return;
    }

    const needsSetup = Boolean(demoAuthStatus?.setupRequired);
    if (needsSetup) {
      if (demoPassword.length < 6) {
        setDemoError('A senha do modo Demo deve ter no mínimo 6 caracteres.');
        return;
      }
      if (demoPassword !== demoConfirmPassword) {
        setDemoError('As senhas digitadas não coincidem.');
        return;
      }
    }

    setDemoSubmitting(true);
    try {
      const res = needsSetup
        ? await setupDemoAuthPassword(demoPassword, demoRole)
        : await loginDemoAuth(demoPassword, demoRole);

      setDemoAuthStatus({ setupRequired: false, source: 'db' });
      completeDemoLogin(res.role, {
        masterToken: res.masterToken,
        storeToken: res.storeToken,
        storeId: res.storeId,
        email: res.email,
      });
      setDemoModalOpen(false);
      setDemoPassword('');
      setDemoConfirmPassword('');
      if (onNavigatePortal) {
        if (res.role === 'admin') onNavigatePortal('/mestre');
        else if (res.role === 'lojista') onNavigatePortal('/loja');
        else onNavigatePortal('/');
      }
    } catch (err) {
      if (err instanceof DemoAuthApiError && err.setupRequired) {
        setDemoAuthStatus({ setupRequired: true, source: 'unconfigured' });
        setDemoError('Primeiro acesso Demo: confirme a senha abaixo para ativar.');
      } else {
        setDemoError(
          err instanceof Error ? err.message : 'Não foi possível validar a senha demo.'
        );
      }
    } finally {
      setDemoSubmitting(false);
    }
  };

  const activeStoresCount = state.stores.filter((s) => s.status === 'ativa').length;
  const pendingApprovalStores = state.stores.filter(
    (s) => s.status === 'em_analise'
  );
  const todayPrefix = new Date().toISOString().slice(0, 10);
  const ordersTodayCount = state.orders.filter(
    (o) =>
      o.createdAt.startsWith(todayPrefix) || o.createdAt.startsWith('2026-11-21')
  ).length;

  const totalCommissionAndSubs = useMemo(() => {
    const subs = state.invoices
      .filter((i) => i.status === 'pago')
      .reduce((acc, i) => acc + i.amount, 0);
    const comm = state.orders
      .filter((o) => o.status !== 'cancelado')
      .reduce((acc, o) => {
        const st = state.stores.find((s) => s.id === o.storeId);
        const pl = state.plans.find((p) => p.id === (st?.plan ?? 'gratis'));
        return acc + (o.total * (pl?.commissionPercent ?? 8)) / 100;
      }, 0);
    return Math.round(subs + comm);
  }, [state.invoices, state.orders, state.stores, state.plans]);

  const filteredStores = useMemo(() => {
    const q = search.trim().toLowerCase();
    return state.stores.filter((st) => {
      if (planFilter !== 'todos' && st.plan !== planFilter) return false;
      if (statusFilter !== 'todos' && st.status !== statusFilter) return false;
      if (q) {
        const match =
          st.name.toLowerCase().includes(q) ||
          st.neighborhood.toLowerCase().includes(q) ||
          st.ownerName.toLowerCase().includes(q);
        if (!match) return false;
      }
      return true;
    });
  }, [state.stores, search, planFilter, statusFilter]);

  const inspectStore: Store | null = inspectStoreId
    ? state.stores.find((s) => s.id === inspectStoreId) ?? null
    : null;

  const getStoreOrdersCount = (storeId: string) =>
    state.orders.filter((o) => o.storeId === storeId && o.status !== 'cancelado')
      .length;

  const openPlanEditor = (plan: PlanConfig) => {
    setEditingPlan(plan);
    setPlanPriceInput(String(plan.monthlyPrice));
    setPlanCommissionInput(String(plan.commissionPercent));
    setPlanBenefitsInput(plan.benefits.join('\n'));
  };

  const handleSavePlan = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingPlan) return;
    masterUpdatePlan(editingPlan.id, {
      monthlyPrice: Math.max(0, Number(planPriceInput.replace(',', '.')) || 0),
      commissionPercent: Math.max(0, Number(planCommissionInput) || 0),
      benefits: planBenefitsInput
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean),
    });
    setEditingPlan(null);
  };

  const openAddonEditor = (addon: PlanAddon) => {
    setEditingAddon(addon);
    setAddonPriceInput(String(addon.price));
    setAddonCycleInput(addon.billingCycle);
  };

  const handleSaveAddon = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingAddon) return;
    masterUpdateAddon(editingAddon.id, {
      price: Math.max(0, Number(addonPriceInput.replace(',', '.')) || 0),
      billingCycle: addonCycleInput.trim() || editingAddon.billingCycle,
    });
    setEditingAddon(null);
  };

  const handleCreateStore = (e: React.FormEvent) => {
    e.preventDefault();
    setCreateError(null);
    if (!newStoreName.trim() || !newOwnerName.trim() || !newEmail.trim()) {
      setCreateError('Preencha nome da loja, responsável e e-mail.');
      return;
    }
    const res = masterCreateStore({
      storeName: newStoreName,
      ownerName: newOwnerName,
      email: newEmail,
      document: newDoc || '00.000.000/0001-00',
      whatsapp: newWhatsapp || '(99) 99999-0000',
      address: newAddress || 'Centro',
      neighborhood: newNeighborhood,
      city: newCity || 'Balsas - MA',
      plan: newPlan,
      categoryLabel: newCategory,
      logoUrl: newStoreLogoUrl || undefined,
    });
    if (!res.ok) {
      setCreateError(res.error ?? 'Erro ao cadastrar loja.');
      return;
    }
    setCreateStoreOpen(false);
    setNewStoreName('');
    setNewOwnerName('');
    setNewEmail('');
    setNewDoc('');
    setNewWhatsapp('');
    setNewAddress('');
    setNewStoreLogoUrl('');
  };

  const handleAddCity = (e: React.FormEvent) => {
    e.preventDefault();
    setCityError(null);
    setCityFeedback(null);
    const res = masterAddCity({
      name: cityNameInput,
      uf: cityUfInput,
      available: cityAvailableInput,
    });
    if (!res.ok) {
      setCityError(res.error ?? 'Não foi possível adicionar a cidade.');
      return;
    }
    setCityFeedback(
      `${cityNameInput.trim()} - ${cityUfInput.toUpperCase()} adicionada com sucesso.`
    );
    setCityNameInput('');
    setTimeout(() => setCityFeedback(null), 3000);
  };

  const handleInspectLogoUpload = async (
    storeId: string,
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const dataUrl = await readImageAsLogoDataUrl(file);
      updateStoreLogo(storeId, dataUrl);
      setLogoFeedback('Foto da logo atualizada.');
      setTimeout(() => setLogoFeedback(null), 2600);
    } catch {
      setLogoFeedback('Não foi possível carregar esta imagem.');
      setTimeout(() => setLogoFeedback(null), 2600);
    }
  };

  const handleNewStoreLogoUpload = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const dataUrl = await readImageAsLogoDataUrl(file);
      setNewStoreLogoUrl(dataUrl);
    } catch {
      setCreateError('Não foi possível ler a imagem selecionada.');
    }
  };

  const isLightTheme = theme === 'claro';
  const isRedTheme = theme === 'vermelho';
  const sidebarSurfaceClass = isLightTheme
    ? 'bg-[#FFFFFF] text-[#09090B] border-b lg:border-b-0 lg:border-r border-[#E4E4E7]'
    : isRedTheme
    ? 'bg-[#B01E23] text-[#FFFFFF] border-b lg:border-b-0 lg:border-r border-[#FFFFFF]/18'
    : 'bg-[#111115] text-[#F4F4F5] border-b lg:border-b-0 lg:border-r border-[#24242C]';
  const sidebarInactiveItemClass = isLightTheme
    ? 'bg-transparent text-[#3F3F46] hover:bg-[#F4F4F5] hover:text-[#09090B]'
    : isRedTheme
    ? 'bg-transparent text-[#FFFFFF]/90 hover:bg-[#FFFFFF]/14 hover:text-[#FFFFFF]'
    : 'bg-transparent text-[#D4D4D8] hover:bg-[#FFFFFF]/10 hover:text-[#FFFFFF]';
  const sidebarActiveItemClass = isRedTheme
    ? 'bg-[#FFFFFF] text-[#B01E23] shadow-xs'
    : 'bg-[var(--brand)] text-[#FFFFFF]';
  const sidebarDividerClass = isLightTheme
    ? 'border-[#E4E4E7]'
    : 'border-[#FFFFFF]/12';

  return (
    <div className="min-h-dvh w-full flex flex-col lg:flex-row bg-[var(--z-canvas)] zunet-safe-top text-[var(--z-ink)] transition-colors duration-200">
      {/* ===================== MENU LATERAL ADAPTÁVEL AO TEMA ===================== */}
      <aside
        data-theme-static="true"
        className={`w-full lg:w-[244px] px-3 py-5 flex flex-col shrink-0 transition-colors duration-200 ${sidebarSurfaceClass}`}
      >
        <div className="px-3 pb-4 flex items-center justify-between gap-2">
          <KoraLogo size="md" dark={!isLightTheme} suffix="mestre" />
          <button
            type="button"
            onClick={openDemoModal}
            aria-label="Acesso demo com senha"
            className={`min-h-[36px] px-2.5 rounded-[10px] border text-[12px] font-bold inline-flex items-center gap-1 shrink-0 transition-colors ${
              isLightTheme
                ? 'border-[#E4E4E7] bg-[#FAFAFB] hover:bg-[#F3F4F6] text-[#52525B] hover:text-[#09090B]'
                : isRedTheme
                ? 'border-[#FFFFFF]/25 bg-[#FFFFFF]/14 hover:bg-[#FFFFFF]/22 text-[#FFFFFF]'
                : 'border-[#2E2E3A] bg-[#18181F] hover:bg-[#272731] text-[#E4E4E7]'
            }`}
          >
            <KeyRound size={14} strokeWidth={2.2} />
            <span>Demo</span>
          </button>
        </div>

        <nav className="flex lg:flex-col gap-1 overflow-x-auto lg:overflow-visible no-scrollbar">
          {NAV_ITEMS.map((item) => {
            const active = section === item.id;
            const NavIcon = item.icon;
            const badge =
              item.id === 'aprovacoes' && pendingApprovalStores.length > 0
                ? pendingApprovalStores.length
                : item.id === 'cidades'
                ? state.cities.filter((c) => c.available).length
                : item.id === 'suporte' &&
                  state.tickets.filter((t) => t.status === 'aberto').length > 0
                ? state.tickets.filter((t) => t.status === 'aberto').length
                : 0;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setSection(item.id)}
                className={`h-[44px] px-3 rounded-[10px] text-left text-[14px] font-semibold flex items-center justify-between gap-2 whitespace-nowrap shrink-0 transition-colors ${
                  active ? sidebarActiveItemClass : sidebarInactiveItemClass
                }`}
              >
                <span className="inline-flex items-center gap-2.5">
                  <NavIcon
                    size={17}
                    strokeWidth={2}
                    className={`shrink-0 ${
                      active
                        ? isRedTheme
                          ? 'text-[#B01E23]'
                          : 'text-[#FFFFFF]'
                        : isLightTheme
                        ? 'text-[#71717A]'
                        : isRedTheme
                        ? 'text-[#FFFFFF]/80'
                        : 'text-[#9CA3AF]'
                    }`}
                  />
                  <span>{item.label}</span>
                </span>
                {badge > 0 && (
                  <span
                    className={`min-w-[20px] h-[20px] px-1.5 rounded-full text-[11px] font-bold flex items-center justify-center tabular-nums ${
                      active && isRedTheme
                        ? 'bg-[#B01E23]/12 text-[#B01E23]'
                        : isLightTheme && !active
                        ? 'bg-[#F4F4F5] text-[#09090B]'
                        : 'bg-white/20 text-white'
                    }`}
                  >
                    {badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className={`mt-4 lg:mt-auto pt-4 border-t ${sidebarDividerClass} px-1.5 space-y-3`}>
          <ThemeSwitcher
            variant="sidebar"
            title="Tema global"
            surfaceTone={isLightTheme ? 'light' : isRedTheme ? 'red' : 'dark'}
          />

          <div className="flex items-center justify-between gap-2 px-1">
            <div className="min-w-0">
              <div className="text-[13px] font-bold truncate">
                {currentUser?.name}
              </div>
              <div
                className={`text-[11px] truncate ${
                  isLightTheme
                    ? 'text-[#52525B]'
                    : isRedTheme
                    ? 'text-[#FFFFFF]/80'
                    : 'text-[#B8BCC6]'
                }`}
              >
                {(() => {
                  const count = state.cities.filter((c) => c.available).length;
                  return `${count} ${count === 1 ? 'cidade ativa' : 'cidades ativas'}`;
                })()}
              </div>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              aria-label="Sair"
              className={`h-[40px] px-3 rounded-[10px] text-[13px] font-semibold flex items-center gap-1.5 shrink-0 transition-colors ${
                isLightTheme
                  ? 'bg-[#F4F4F5] hover:bg-[#E4E4E7] text-[#09090B]'
                  : 'bg-white/12 hover:bg-white/20 text-white'
              }`}
            >
              <LogOut size={16} />
              <span>Sair</span>
            </button>
          </div>
        </div>
      </aside>

      {/* ===================== CONTEÚDO PRINCIPAL ===================== */}
      <main className="flex-1 p-5 lg:p-7 overflow-x-auto bg-[var(--z-canvas)]">
        <div className="max-w-[1200px] mx-auto space-y-5">
          {/* KPIs compartilhados em Visão geral e Lojas */}
          {(section === 'visao_geral' || section === 'lojas') && (
            <>
              <div className="flex flex-wrap justify-between items-center gap-3">
                <h1 className="text-[22px] font-extrabold tracking-[-0.5px]">
                  {section === 'visao_geral'
                    ? 'Visão geral da operação'
                    : 'Gestão de lojas'}
                </h1>
                <button
                  type="button"
                  onClick={() => setCreateStoreOpen(true)}
                  className="h-[44px] px-4 rounded-[12px] bg-[var(--brand)] hover:bg-[var(--brand-hover)] text-white text-[14px] font-bold whitespace-nowrap"
                >
                  + Cadastrar loja
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
                <div className="bg-white border border-[#E3E4E8] rounded-[14px] p-3.5">
                  <div className="text-[12px] text-[#5F6368] font-semibold">
                    Lojas ativas
                  </div>
                  <div className="text-[28px] font-extrabold mt-1 tabular-nums">
                    {activeStoresCount}
                  </div>
                </div>
                <div className="bg-white border border-[#E3E4E8] rounded-[14px] p-3.5">
                  <div className="text-[12px] text-[#5F6368] font-semibold">
                    Pedidos hoje
                  </div>
                  <div className="text-[28px] font-extrabold mt-1 tabular-nums">
                    {ordersTodayCount}
                  </div>
                </div>
                <div className="bg-white border border-[#E3E4E8] rounded-[14px] p-3.5">
                  <div className="text-[12px] text-[#5F6368] font-semibold">
                    Comissão e assinaturas (mês)
                  </div>
                  <div className="text-[28px] font-extrabold mt-1 tabular-nums">
                    {formatBRL(totalCommissionAndSubs)}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSection('aprovacoes')}
                  className="text-left bg-[#FFF6E0] border border-[#F0D8A0] rounded-[14px] p-3.5 hover:brightness-[0.98] transition"
                >
                  <div className="text-[12px] text-[#8A5300] font-semibold">
                    Aguardando aprovação
                  </div>
                  <div className="text-[28px] font-extrabold mt-1 text-[#8A5300] tabular-nums">
                    {pendingApprovalStores.length}
                  </div>
                </button>
              </div>
            </>
          )}

          {/* ===================== SEÇÃO VISÃO GERAL ===================== */}
          {section === 'visao_geral' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="bg-white border border-[#E3E4E8] rounded-[14px] p-4">
                <div className="flex items-center justify-between mb-3">
                  <h2 className="text-[16px] font-bold">
                    Fila de aprovações ({pendingApprovalStores.length})
                  </h2>
                  <button
                    type="button"
                    onClick={() => setSection('aprovacoes')}
                    className="h-[44px] px-2 text-[13px] font-bold text-[var(--brand)]"
                  >
                    Ver todas
                  </button>
                </div>
                {pendingApprovalStores.length === 0 ? (
                  <p className="text-[13px] text-[#5F6368] py-4">
                    Nenhuma loja aguardando aprovação no momento.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {pendingApprovalStores.map((st) => (
                      <div
                        key={st.id}
                        className="border border-[#E3E4E8] rounded-[12px] p-3 flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <div className="text-[14px] font-bold truncate">
                            {st.name}
                          </div>
                          <div className="text-[12px] text-[#5F6368] truncate">
                            {st.ownerName} · {st.neighborhood}
                          </div>
                        </div>
                        <div className="flex gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => masterUpdateStoreStatus(st.id, 'ativa')}
                            className="h-[44px] px-3 rounded-[10px] bg-[var(--brand)] text-white text-[13px] font-bold"
                          >
                            Aprovar
                          </button>
                          <button
                            type="button"
                            onClick={() => masterUpdateStoreStatus(st.id, 'recusada')}
                            className="h-[44px] px-3 rounded-[10px] border border-[#E3E4E8] text-[13px] font-semibold"
                          >
                            Recusar
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="bg-white border border-[#E3E4E8] rounded-[14px] p-4">
                <h2 className="text-[16px] font-bold mb-3">
                  Últimos pedidos em Balsas
                </h2>
                {state.orders.length === 0 ? (
                  <p className="text-[13px] text-[#5F6368] py-4">
                    Nenhum pedido registrado ainda.
                  </p>
                ) : (
                  <div className="divide-y divide-[#F0F1F4]">
                    {state.orders.slice(0, 5).map((ord) => (
                      <div
                        key={ord.id}
                        className="py-2.5 flex items-center justify-between gap-2 text-[13px]"
                      >
                        <div className="min-w-0">
                          <div className="font-bold truncate">
                            #{ord.code} · {ord.serviceName}
                          </div>
                          <div className="text-[#5F6368] truncate">
                            {ord.storeName} · {ord.clientName}
                          </div>
                        </div>
                        <div className="text-right shrink-0 tabular-nums">
                          <div className="font-bold">{formatBRL(ord.total)}</div>
                          <div className="text-[11px] text-[#5F6368]">
                            {formatShortDate(ord.createdAt)}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ===================== SEÇÃO LOJAS ===================== */}
          {section === 'lojas' && (
            <>
              <div className="flex flex-wrap gap-2 items-center">
                <label className="flex-1 min-w-[240px] h-[44px] rounded-[12px] bg-white border border-[#E3E4E8] flex items-center gap-2 px-3.5">
                  <Search size={18} className="text-[#5F6368] shrink-0" />
                  <input
                    type="search"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Buscar loja por nome, bairro ou responsável"
                    className="flex-1 bg-transparent border-0 text-[14px] text-[#16181D] outline-none"
                  />
                </label>

                <select
                  aria-label="Filtrar por plano"
                  value={planFilter}
                  onChange={(e) => setPlanFilter(e.target.value as 'todos' | PlanId)}
                  className="h-[44px] px-4 rounded-[12px] border border-[#E3E4E8] bg-white text-[14px] font-semibold"
                >
                  <option value="todos">Plano: todos</option>
                  <option value="gratis">Plano: Grátis</option>
                  <option value="destaque">Plano: Destaque</option>
                  <option value="profissional">Plano: Profissional</option>
                  <option value="business">Plano: Business</option>
                </select>

                <select
                  aria-label="Filtrar por status"
                  value={statusFilter}
                  onChange={(e) =>
                    setStatusFilter(e.target.value as 'todos' | StoreStatus)
                  }
                  className="h-[44px] px-4 rounded-[12px] border border-[#E3E4E8] bg-white text-[14px] font-semibold"
                >
                  <option value="todos">Status: todos</option>
                  <option value="ativa">Status: Ativa</option>
                  <option value="em_analise">Status: Em análise</option>
                  <option value="pausada">Status: Pausada</option>
                  <option value="recusada">Status: Recusada</option>
                </select>
              </div>

              <div className="bg-white border border-[#E3E4E8] rounded-[14px] overflow-x-auto">
                <div className="min-w-[780px]">
                  <div className="grid grid-cols-[2.2fr_1fr_1fr_1fr_1fr_1.4fr] px-4 py-3 text-[12px] font-bold text-[#5F6368] bg-[#FAFAFB] border-b border-[#E3E4E8]">
                    <div>Loja</div>
                    <div>Plano</div>
                    <div>Status</div>
                    <div>Pedidos (mês)</div>
                    <div>Avaliação</div>
                    <div>Ações</div>
                  </div>

                  {filteredStores.length === 0 ? (
                    <div className="p-8 text-center text-[14px] text-[#5F6368]">
                      Nenhuma loja encontrada com os filtros selecionados.
                    </div>
                  ) : (
                    filteredStores.map((st, idx) => {
                      const statusMeta = getStoreStatusLabel(st.status);
                      const monthOrders = getStoreOrdersCount(st.id);
                      return (
                        <div
                          key={st.id}
                          className={`grid grid-cols-[2.2fr_1fr_1fr_1fr_1fr_1.4fr] px-4 py-2.5 items-center text-[14px] min-h-[60px] ${
                            idx < filteredStores.length - 1
                              ? 'border-b border-[#F0F1F4]'
                              : ''
                          }`}
                        >
                          <div className="min-w-0 pr-2 flex items-center gap-2.5">
                            <StoreAvatar store={st} size="sm" />
                            <div className="min-w-0">
                              <button
                                type="button"
                                onClick={() => setInspectStoreId(st.id)}
                                className="font-bold text-left hover:underline truncate block max-w-full"
                              >
                                {st.name}
                              </button>
                              <div className="text-[12px] text-[#5F6368] font-medium truncate">
                                {st.verified ? 'Verificada' : st.neighborhood}
                              </div>
                            </div>
                          </div>

                          <div>
                            <span
                              className={`px-2 py-0.5 rounded-[8px] text-[12px] font-bold ${
                                st.plan === 'profissional' || st.plan === 'business'
                                  ? 'bg-[#16181D] text-white'
                                  : st.plan === 'destaque'
                                  ? 'bg-[#FDF2F3] text-[#991B1B]'
                                  : 'bg-[#EEF0F3] text-[#3C4043]'
                              }`}
                            >
                              {getPlanLabel(st.plan)}
                            </span>
                          </div>

                          <div className={`font-semibold ${statusMeta.colorClass}`}>
                            {statusMeta.label}
                          </div>

                          <div className="tabular-nums">
                            {st.status === 'em_analise' ? '–' : monthOrders}
                          </div>

                          <div className="tabular-nums">
                            {st.rating ? (
                              <span className="text-[#B26A00] font-bold">
                                ★ {st.rating.toFixed(1)}
                              </span>
                            ) : (
                              '–'
                            )}
                          </div>

                          <div className="flex gap-1.5">
                            {st.status === 'em_analise' ? (
                              <>
                                <button
                                  type="button"
                                  onClick={() =>
                                    masterUpdateStoreStatus(st.id, 'ativa')
                                  }
                                  className="h-[44px] px-3 rounded-[10px] bg-[var(--brand)] text-white text-[13px] font-bold"
                                >
                                  Aprovar
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    masterUpdateStoreStatus(st.id, 'recusada')
                                  }
                                  className="h-[44px] px-3 rounded-[10px] border border-[#E3E4E8] bg-white text-[13px] font-semibold"
                                >
                                  Recusar
                                </button>
                              </>
                            ) : st.status === 'pausada' || st.status === 'recusada' ? (
                              <>
                                <button
                                  type="button"
                                  onClick={() => setInspectStoreId(st.id)}
                                  className="h-[44px] px-3 rounded-[10px] border border-[#E3E4E8] bg-white text-[13px] font-semibold"
                                >
                                  Abrir
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    masterUpdateStoreStatus(st.id, 'ativa')
                                  }
                                  className="h-[44px] px-3 rounded-[10px] border border-[#E3E4E8] bg-white text-[13px] font-semibold"
                                >
                                  Reativar
                                </button>
                              </>
                            ) : (
                              <>
                                <button
                                  type="button"
                                  onClick={() => setInspectStoreId(st.id)}
                                  className="h-[44px] px-3 rounded-[10px] border border-[#E3E4E8] bg-white text-[13px] font-semibold"
                                >
                                  Abrir
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    masterUpdateStoreStatus(st.id, 'pausada')
                                  }
                                  className="h-[44px] px-3 rounded-[10px] border border-[#E3E4E8] bg-white text-[13px] font-semibold"
                                >
                                  Pausar
                                </button>
                              </>
                            )}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            </>
          )}

          {/* ===================== SEÇÃO CIDADES ===================== */}
          {section === 'cidades' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h1 className="text-[22px] font-extrabold tracking-[-0.5px]">
                    Cidades atendidas
                  </h1>
                  <p className="text-[13px] text-[#5F6368] mt-0.5">
                    Adicione e gerencie as cidades exibidas no seletor do aplicativo ZUNET (ex.: Balsas, Riachão, Imperatriz).
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="bg-white border border-[#E3E4E8] rounded-[14px] p-3.5">
                  <div className="text-[12px] text-[#5F6368] font-semibold">
                    Total de cidades
                  </div>
                  <div className="text-[26px] font-extrabold mt-1 tabular-nums">
                    {state.cities.length}
                  </div>
                </div>
                <div className="bg-white border border-[#E3E4E8] rounded-[14px] p-3.5">
                  <div className="text-[12px] text-[#5F6368] font-semibold">
                    Ativas no app
                  </div>
                  <div className="text-[26px] font-extrabold mt-1 text-[#17692F] tabular-nums">
                    {state.cities.filter((c) => c.available).length}
                  </div>
                </div>
                <div className="bg-white border border-[#E3E4E8] rounded-[14px] p-3.5">
                  <div className="text-[12px] text-[#5F6368] font-semibold">
                    Em breve
                  </div>
                  <div className="text-[26px] font-extrabold mt-1 text-[#8A5300] tabular-nums">
                    {state.cities.filter((c) => !c.available).length}
                  </div>
                </div>
              </div>

              {/* Formulário: Adicionar nova cidade */}
              <form
                onSubmit={handleAddCity}
                className="bg-white border border-[#E3E4E8] rounded-[14px] p-4 space-y-3"
              >
                <div className="text-[15px] font-bold text-[#16181D]">
                  Adicionar nova cidade
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-[1fr_110px_180px_auto] gap-2.5 items-end">
                  <label className="block">
                    <span className="text-[12px] font-semibold text-[#5F6368]">
                      Nome da cidade
                    </span>
                    <input
                      type="text"
                      required
                      value={cityNameInput}
                      onChange={(e) => {
                        setCityNameInput(e.target.value);
                        setCityError(null);
                      }}
                      placeholder="Ex.: Riachão, Balsas, Estreito"
                      className="w-full h-[44px] mt-1 px-3 rounded-[10px] border border-[#D5D8DF] text-[14px] outline-none focus:border-[var(--brand)]"
                    />
                  </label>

                  <label className="block">
                    <span className="text-[12px] font-semibold text-[#5F6368]">
                      Estado (UF)
                    </span>
                    <select
                      value={cityUfInput}
                      onChange={(e) => setCityUfInput(e.target.value)}
                      className="w-full h-[44px] mt-1 px-3 rounded-[10px] border border-[#D5D8DF] bg-white text-[14px] font-semibold"
                    >
                      {BR_UFS.map((uf) => (
                        <option key={uf} value={uf}>
                          {uf}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="block">
                    <span className="text-[12px] font-semibold text-[#5F6368]">
                      Disponibilidade
                    </span>
                    <select
                      value={cityAvailableInput ? 'ativa' : 'breve'}
                      onChange={(e) =>
                        setCityAvailableInput(e.target.value === 'ativa')
                      }
                      className="w-full h-[44px] mt-1 px-3 rounded-[10px] border border-[#D5D8DF] bg-white text-[14px] font-semibold"
                    >
                      <option value="ativa">Ativa no app</option>
                      <option value="breve">Em breve</option>
                    </select>
                  </label>

                  <button
                    type="submit"
                    className="h-[44px] px-4 rounded-[10px] bg-[var(--brand)] hover:bg-[var(--brand-hover)] text-white text-[14px] font-bold flex items-center justify-center gap-1.5 whitespace-nowrap"
                  >
                    <Plus size={16} />
                    <span>Adicionar cidade</span>
                  </button>
                </div>

                {cityError && (
                  <div className="rounded-[10px] bg-[#FDECEF] border border-[#F5C2CB] px-3 py-2 text-[13px] font-semibold text-[#A8203A]">
                    {cityError}
                  </div>
                )}

                {cityFeedback && (
                  <div className="rounded-[10px] bg-[#EAF6EE] border border-[#BFE3CB] px-3 py-2 text-[13px] font-semibold text-[#17692F]">
                    {cityFeedback}
                  </div>
                )}
              </form>

              {/* Lista de cidades */}
              <div className="bg-white border border-[#E3E4E8] rounded-[14px] overflow-x-auto">
                <div className="min-w-[600px]">
                  <div className="grid grid-cols-[2fr_1fr_1fr_1.5fr] px-4 py-3 text-[12px] font-bold text-[#5F6368] bg-[#FAFAFB] border-b border-[#E3E4E8]">
                    <div>Cidade</div>
                    <div>Lojas vinculadas</div>
                    <div>Status</div>
                    <div>Ações</div>
                  </div>
                  {state.cities.map((city, idx) => {
                    const label = `${city.name} - ${city.uf}`;
                    const storesInCity = state.stores.filter(
                      (s) => s.city.toLowerCase() === label.toLowerCase()
                    ).length;
                    return (
                      <div
                        key={city.id}
                        className={`grid grid-cols-[2fr_1fr_1fr_1.5fr] px-4 py-3 items-center text-[14px] ${
                          idx < state.cities.length - 1
                            ? 'border-b border-[#F0F1F4]'
                            : ''
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span
                            className={`w-9 h-9 rounded-[10px] flex items-center justify-center shrink-0 ${
                              city.available
                                ? 'bg-[#FDF2F3] text-[#A62632]'
                                : 'bg-[#F4F5F7] text-[#5F6368]'
                            }`}
                          >
                            <MapPin size={17} />
                          </span>
                          <div className="min-w-0">
                            <div className="font-bold truncate">{label}</div>
                            <div className="text-[12px] text-[#5F6368]">
                              {city.available
                                ? 'Cidade ativa · Cadastro automático de clientes'
                                : 'Exibida como Em breve'}
                            </div>
                          </div>
                        </div>

                        <div className="tabular-nums font-semibold">
                          {storesInCity > 0
                            ? `${storesInCity} ${storesInCity === 1 ? 'loja' : 'lojas'}`
                            : 'Lojas disponíveis: Em breve'}
                        </div>

                        <div>
                          <span
                            className={`px-2.5 py-1 rounded-[8px] text-[12px] font-bold ${
                              city.available
                                ? 'bg-[#EAF6EE] text-[#17692F]'
                                : 'bg-[#FFF1D6] text-[#8A5300]'
                            }`}
                          >
                            {city.available ? 'Ativa' : 'Em breve'}
                          </span>
                        </div>

                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setCityError(null);
                              const res = masterToggleCityAvailable(city.id);
                              if (!res.ok && res.error) setCityError(res.error);
                            }}
                            className="h-[40px] px-3 rounded-[10px] border border-[#E3E4E8] bg-white text-[13px] font-semibold hover:bg-[#FAFAFB]"
                          >
                            {city.available ? 'Em breve' : 'Ativar'}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setCityError(null);
                              const res = masterDeleteCity(city.id);
                              if (!res.ok && res.error) setCityError(res.error);
                            }}
                            aria-label={`Remover ${label}`}
                            className="h-[40px] px-3 rounded-[10px] border border-[#E3E4E8] bg-white text-[#5F6368] hover:text-[#A8203A] text-[13px] font-semibold inline-flex items-center gap-1"
                          >
                            <Trash2 size={14} />
                            <span>Remover</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* ===================== SEÇÃO APROVAÇÕES ===================== */}
          {section === 'aprovacoes' && (
            <div className="space-y-4">
              <h1 className="text-[22px] font-extrabold tracking-[-0.5px]">
                Aprovações pendentes ({pendingApprovalStores.length})
              </h1>

              {pendingApprovalStores.length === 0 ? (
                <EmptyState
                  icon={<ShieldCheck size={22} />}
                  title="Nenhuma aprovação pendente"
                  description="Todas as lojas enviadas pelo cadastro já foram analisadas."
                />
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {pendingApprovalStores.map((st) => (
                    <div
                      key={st.id}
                      className="bg-white border border-[#E3E4E8] rounded-[16px] p-5 space-y-3"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-3">
                          <StoreAvatar store={st} size="md" />
                          <div>
                            <div className="text-[16px] font-extrabold">
                              {st.name}
                            </div>
                            <div className="text-[12px] text-[#5F6368]">
                              Responsável: {st.ownerName}
                            </div>
                          </div>
                        </div>
                        <span className="px-2.5 py-1 rounded-[8px] bg-[#FFF1D6] text-[#8A5300] text-[12px] font-bold">
                          Em análise
                        </span>
                      </div>

                      <div className="text-[13px] space-y-1.5 text-[#3C4043]">
                        <div>
                          <strong>CNPJ/CPF:</strong> {formatCpfCnpj(st.document)}
                        </div>
                        <div>
                          <strong>Endereço:</strong> {st.address}
                        </div>
                        <div>
                          <strong>WhatsApp:</strong> {formatPhoneBR(st.whatsapp)}
                        </div>
                        <div>
                          <strong>Plano escolhido:</strong>{' '}
                          <span className="capitalize font-semibold">{st.plan}</span>
                        </div>
                        <div>
                          <strong>Horário:</strong> Seg–Sex {st.hours.weekdaysStart}–
                          {st.hours.weekdaysEnd} · Sáb {st.hours.saturdayStart}–
                          {st.hours.saturdayEnd}
                        </div>
                        {st.documents && (
                          <div className="pt-1 text-[12px] text-[#5F6368]">
                            Documentos anexados: {st.documents.ownerDocName},{' '}
                            {st.documents.addressProofName},{' '}
                            {st.documents.facadePhotoName}
                          </div>
                        )}
                      </div>

                      <div className="flex gap-2 pt-2">
                        <button
                          type="button"
                          onClick={() => masterUpdateStoreStatus(st.id, 'ativa')}
                          className="flex-1 h-[46px] rounded-[12px] bg-[var(--brand)] text-white text-[14px] font-bold"
                        >
                          Aprovar e publicar
                        </button>
                        <button
                          type="button"
                          onClick={() => masterUpdateStoreStatus(st.id, 'recusada')}
                          className="h-[46px] px-4 rounded-[12px] border border-[#E3E4E8] bg-white text-[14px] font-semibold"
                        >
                          Recusar
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* ===================== SEÇÃO PLANOS E COBRANÇA ===================== */}
          {section === 'planos' && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h1 className="text-[22px] font-extrabold tracking-[-0.5px]">
                    Planos e cobrança
                  </h1>
                  <p className="text-[13px] text-[#5F6368] mt-0.5">
                    Configure mensalidades, comissões e valores dos adicionais exibidos na página pública de planos.
                  </p>
                </div>
                {onOpenPlans && (
                  <button
                    type="button"
                    onClick={onOpenPlans}
                    className="h-[44px] px-4 rounded-[12px] bg-[#991B1B] hover:bg-[#7F1D1D] text-white text-[13px] font-bold transition-colors"
                  >
                    Visualizar página de planos
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {state.plans.map((pl) => {
                  const count = state.stores.filter((s) => s.plan === pl.id).length;
                  const isRecommended = Boolean(pl.recommended || pl.id === 'profissional');
                  return (
                    <div
                      key={pl.id}
                      className={`rounded-[14px] p-4 ${
                        isRecommended
                          ? 'bg-[#16181D] text-white'
                          : 'bg-white border border-[#E3E4E8] text-[#16181D]'
                      }`}
                    >
                      <div className="flex justify-between items-center gap-2">
                        <div className="text-[17px] font-extrabold tabular-nums">
                          {pl.name} · {formatBRLCents(pl.monthlyPrice)}/mês
                        </div>
                        <button
                          type="button"
                          onClick={() => openPlanEditor(pl)}
                          className={`h-[40px] px-3.5 rounded-[10px] text-[13px] font-bold shrink-0 ${
                            isRecommended
                              ? 'bg-white text-[#16181D]'
                              : 'border border-[#E3E4E8] bg-white text-[#16181D]'
                          }`}
                        >
                          Editar
                        </button>
                      </div>
                      <div
                        className={`text-[12.5px] mt-1 tabular-nums ${
                          isRecommended ? 'text-[#C9CCD4]' : 'text-[#5F6368]'
                        }`}
                      >
                        {count} {count === 1 ? 'loja' : 'lojas'} · comissão{' '}
                        {pl.commissionPercent}% por pedido
                        {isRecommended ? ' · Recomendado' : ''}
                      </div>
                      <div className="text-[13.5px] leading-relaxed mt-2.5 space-y-0.5">
                        {pl.benefits.map((b) => (
                          <div key={b}>• {b}</div>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Adicionais configuráveis pelo administrador */}
              <div className="pt-2 space-y-2.5">
                <h2 className="text-[16px] font-bold">Adicionais opcionais (valores configuráveis)</h2>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                  {state.addons.map((addon) => (
                    <div
                      key={addon.id}
                      className="bg-white border border-[#E3E4E8] rounded-[14px] p-3.5 flex items-start justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="text-[14px] font-bold text-[#16181D]">
                          {addon.name}
                        </div>
                        <div className="text-[12.5px] font-bold text-[#991B1B] mt-0.5 tabular-nums">
                          {formatBRLCents(addon.price)} / {addon.billingCycle}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => openAddonEditor(addon)}
                        className="h-[36px] px-3 rounded-[10px] border border-[#E3E4E8] bg-white text-[12.5px] font-bold text-[#16181D] shrink-0"
                      >
                        Editar
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                <h2 className="text-[16px] font-bold">Cobranças recentes</h2>
                <div className="flex gap-2 items-center flex-wrap">
                  <select
                    value={newInvoiceStoreId}
                    onChange={(e) => setNewInvoiceStoreId(e.target.value)}
                    className="h-[44px] px-3 rounded-[10px] border border-[#E3E4E8] bg-white text-[13px] font-semibold"
                  >
                    {state.stores.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    value={newInvoiceDue}
                    onChange={(e) => setNewInvoiceDue(e.target.value)}
                    placeholder="dd/mm"
                    className="w-[86px] h-[44px] px-3 rounded-[10px] border border-[#E3E4E8] bg-white text-[13px] tabular-nums"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!newInvoiceStoreId) return;
                      masterCreateInvoice(newInvoiceStoreId, newInvoiceDue || '10/12');
                    }}
                    className="h-[44px] px-3.5 rounded-[10px] bg-[#16181D] text-white text-[13px] font-bold flex items-center gap-1"
                  >
                    <Plus size={16} /> Gerar cobrança
                  </button>
                </div>
              </div>

              <div className="bg-white border border-[#E3E4E8] rounded-[14px] overflow-x-auto">
                <div className="min-w-[600px]">
                  <div className="grid grid-cols-[2fr_1fr_1fr_1fr_1fr_1.1fr] px-4 py-3 text-[12px] font-bold text-[#5F6368] bg-[#FAFAFB]">
                    <div>Loja</div>
                    <div>Plano</div>
                    <div>Valor</div>
                    <div>Vencimento</div>
                    <div>Status</div>
                    <div>Ação</div>
                  </div>
                  {state.invoices.length === 0 ? (
                    <div className="p-6 text-center text-[13px] text-[#5F6368]">
                      Nenhuma cobrança registrada.
                    </div>
                  ) : (
                    state.invoices.map((inv) => (
                      <div
                        key={inv.id}
                        className="grid grid-cols-[2fr_1fr_1fr_1fr_1fr_1.1fr] px-4 py-2.5 items-center text-[14px] min-h-[54px] border-t border-[#F0F1F4]"
                      >
                        <div className="font-bold">{inv.storeName}</div>
                        <div className="capitalize">{inv.plan}</div>
                        <div className="tabular-nums font-semibold">
                          {formatBRL(inv.amount)}
                        </div>
                        <div className="tabular-nums">{inv.dueDate}</div>
                        <div
                          className={`font-semibold ${
                            inv.status === 'pago'
                              ? 'text-[#17692F]'
                              : inv.status === 'atrasado'
                              ? 'text-[#A8203A]'
                              : 'text-[#8A5300]'
                          }`}
                        >
                          {inv.status === 'pago'
                            ? 'Pago'
                            : inv.status === 'atrasado'
                            ? 'Atrasado'
                            : 'Pendente'}
                        </div>
                        <div>
                          {inv.status !== 'pago' ? (
                            <button
                              type="button"
                              onClick={() =>
                                masterUpdateInvoiceStatus(inv.id, 'pago')
                              }
                              className="h-[44px] px-3 rounded-[10px] border border-[#BFE3CB] bg-[#EAF6EE] text-[#17692F] text-[12px] font-bold"
                            >
                              Marcar pago
                            </button>
                          ) : (
                            <span className="text-[12px] text-[#5F6368]">
                              Liquidado
                            </span>
                          )}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          )}

          {/* ===================== SEÇÃO FINANCEIRO ===================== */}
          {section === 'financeiro' && (
            <div className="space-y-4">
              <h1 className="text-[22px] font-extrabold tracking-[-0.5px]">
                Financeiro da plataforma
              </h1>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="bg-white border border-[#E3E4E8] rounded-[14px] p-4">
                  <div className="text-[12px] text-[#5F6368] font-semibold">
                    Volume movimentado (GMV)
                  </div>
                  <div className="text-[26px] font-extrabold mt-1 tabular-nums">
                    {formatBRL(
                      state.orders
                        .filter((o) => o.status !== 'cancelado')
                        .reduce((acc, o) => acc + o.total, 0)
                    )}
                  </div>
                </div>
                <div className="bg-white border border-[#E3E4E8] rounded-[14px] p-4">
                  <div className="text-[12px] text-[#5F6368] font-semibold">
                    Receita ZUNET (comissões + assinaturas)
                  </div>
                  <div className="text-[26px] font-extrabold mt-1 text-[#17692F] tabular-nums">
                    {formatBRL(totalCommissionAndSubs)}
                  </div>
                </div>
                <div className="bg-white border border-[#E3E4E8] rounded-[14px] p-4">
                  <div className="text-[12px] text-[#5F6368] font-semibold">
                    Cobranças em aberto
                  </div>
                  <div className="text-[26px] font-extrabold mt-1 text-[#8A5300] tabular-nums">
                    {formatBRL(
                      state.invoices
                        .filter((i) => i.status !== 'pago')
                        .reduce((acc, i) => acc + i.amount, 0)
                    )}
                  </div>
                </div>
              </div>

              <div className="bg-white border border-[#E3E4E8] rounded-[14px] overflow-x-auto">
                <div className="min-w-[600px]">
                  <div className="grid grid-cols-[2fr_1fr_1fr_1fr_1fr] px-4 py-3 text-[12px] font-bold text-[#5F6368] bg-[#FAFAFB] border-b border-[#E3E4E8]">
                    <div>Loja</div>
                    <div>Plano</div>
                    <div>Pedidos</div>
                    <div>Faturamento</div>
                    <div>Comissão ZUNET</div>
                  </div>
                  {state.stores.map((st) => {
                    const orders = state.orders.filter(
                      (o) => o.storeId === st.id && o.status !== 'cancelado'
                    );
                    const total = orders.reduce((acc, o) => acc + o.total, 0);
                    const pl = state.plans.find((p) => p.id === st.plan);
                    const comm = (total * (pl?.commissionPercent ?? 8)) / 100;
                    return (
                      <div
                        key={st.id}
                        className="grid grid-cols-[2fr_1fr_1fr_1fr_1fr] px-4 py-3 items-center text-[14px] border-t border-[#F0F1F4]"
                      >
                        <div className="font-bold">{st.name}</div>
                        <div className="capitalize">{st.plan}</div>
                        <div className="tabular-nums">{orders.length}</div>
                        <div className="tabular-nums">{formatBRL(total)}</div>
                        <div className="tabular-nums font-bold text-[#17692F]">
                          {formatBRL(comm)}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* ===================== SEÇÃO GERENCIAR BANNERS ===================== */}
          {section === 'banners' && (
            <BannerManagerSection
              currentUserRole={currentUser?.role}
              masterToken={masterAdminToken}
              onSessionExpired={handleLogout}
              onPublicBannersChanged={refreshPublicBanners}
            />
          )}

          {/* ===================== SEÇÃO LOOP DE FRASES (TOPO) ===================== */}
          {section === 'frases' && (
            <div className="space-y-4">
              <h1 className="text-[22px] font-extrabold tracking-[-0.5px]">
                Loop de Frases (Topo)
              </h1>
              <ZunetAdminTickerManager
                phrases={state.tickerPhrases}
                enabled={state.tickerEnabled}
                intervalMs={state.tickerIntervalMs}
                onChangePhrases={masterUpdateTickerPhrases}
                onToggleEnabled={masterToggleTickerEnabled}
                onChangeInterval={masterUpdateTickerInterval}
              />
            </div>
          )}

          {/* ===================== SEÇÃO RODÍZIO DE LOJAS ===================== */}
          {section === 'rodizio' && (
            <StoreRotationSection
              currentUserRole={currentUser?.role}
              masterToken={masterAdminToken}
              onSessionExpired={handleLogout}
              appStores={state.stores}
              onPublicRotationChanged={() => refreshStoreRotation().then(() => undefined)}
            />
          )}

          {/* ===================== SEÇÃO SUPORTE ===================== */}
          {section === 'suporte' && (
            <div className="space-y-4">
              <h1 className="text-[22px] font-extrabold tracking-[-0.5px]">
                Suporte e chamados
              </h1>

              {state.tickets.length === 0 ? (
                <EmptyState
                  title="Nenhum chamado aberto"
                  description="Mensagens enviadas por clientes e lojistas aparecerão aqui."
                />
              ) : (
                <div className="space-y-2.5">
                  {state.tickets.map((tkt) => (
                    <div
                      key={tkt.id}
                      className="bg-white border border-[#E3E4E8] rounded-[14px] p-4 flex flex-wrap items-center justify-between gap-3"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <strong className="text-[15px]">{tkt.subject}</strong>
                          <span
                            className={`px-2 py-0.5 rounded-[8px] text-[11px] font-bold ${
                              tkt.status === 'aberto'
                                ? 'bg-[#FFF1D6] text-[#8A5300]'
                                : 'bg-[#EAF6EE] text-[#17692F]'
                            }`}
                          >
                            {tkt.status === 'aberto' ? 'Aberto' : 'Resolvido'}
                          </span>
                        </div>
                        <div className="text-[12px] text-[#5F6368] mt-0.5">
                          {tkt.userName} · {tkt.userRole} ·{' '}
                          {formatShortDate(tkt.createdAt)}
                        </div>
                        <p className="text-[13px] text-[#16181D] mt-2">
                          {tkt.message}
                        </p>
                      </div>
                      {tkt.status === 'aberto' && (
                        <button
                          type="button"
                          onClick={() => masterResolveTicket(tkt.id)}
                          className="h-[44px] px-4 rounded-[10px] bg-[#16181D] text-white text-[13px] font-bold flex items-center gap-1.5 shrink-0"
                        >
                          <Check size={16} /> Marcar resolvido
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* ===================== ADMINISTRADORES OPERACIONAIS ===================== */}
          {section === 'administradores' && (
            <MasterAdminsSection token={masterAdminToken} />
          )}

          {/* ===================== USUÁRIOS & DENÚNCIAS ===================== */}
          {section === 'denuncias' && (
            <MasterUsersReportsSection
              token={masterAdminToken}
              users={state.users}
            />
          )}

          {/* ===================== LOGS DE AUDITORIA ===================== */}
          {section === 'auditoria' && (
            <MasterAuditLogsSection token={masterAdminToken} />
          )}
        </div>
      </main>

      {/* ===================== MODAL DETALHE DA LOJA ===================== */}
      {inspectStore && (
        <div className="fixed inset-0 bg-black/45 z-50 flex items-center justify-center p-4">
          <div className="w-full max-w-[540px] bg-white rounded-[16px] border border-[#E3E4E8] p-5 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-3">
                <StoreAvatar store={inspectStore} size="md" />
                <div>
                  <div className="flex items-center gap-1.5">
                    <h2 className="text-[18px] font-extrabold">
                      {inspectStore.name}
                    </h2>
                    {inspectStore.verified && <VerifiedBadge />}
                  </div>
                  <div className="text-[12px] text-[#5F6368]">
                    Responsável: {inspectStore.ownerName}
                  </div>
                </div>
              </div>
              <button
                type="button"
                aria-label="Fechar"
                onClick={() => {
                  setInspectStoreId(null);
                  setLogoFeedback(null);
                }}
                className="w-[44px] h-[44px] -mr-2 -mt-2 flex items-center justify-center text-[#5F6368]"
              >
                <X size={20} />
              </button>
            </div>

            {/* Foto / Logo da loja */}
            <div className="rounded-[12px] border border-[#E3E4E8] bg-[#FAFAFB] p-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-3 flex-wrap">
                <div className="flex items-center gap-3 min-w-0">
                  <StoreAvatar store={inspectStore} size="lg" />
                  <div className="min-w-0">
                    <div className="text-[13px] font-bold text-[#16181D]">
                      Foto / Logo da loja
                    </div>
                    <div className="text-[12px] text-[#5F6368]">
                      PNG, JPG ou SVG exibida no app do cliente
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <label className="h-[40px] px-3.5 rounded-[10px] bg-[var(--brand)] hover:bg-[var(--brand-hover)] text-white text-[13px] font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors">
                    <Upload size={15} />
                    <span>{inspectStore.logoUrl ? 'Trocar foto' : 'Adicionar foto'}</span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={(e) => handleInspectLogoUpload(inspectStore.id, e)}
                      className="hidden"
                    />
                  </label>
                  {inspectStore.logoUrl && (
                    <button
                      type="button"
                      onClick={() => {
                        updateStoreLogo(inspectStore.id, undefined);
                        setLogoFeedback('Logo removida. Iniciais restauradas.');
                        setTimeout(() => setLogoFeedback(null), 2600);
                      }}
                      className="h-[40px] px-3 rounded-[10px] border border-[#E3E4E8] bg-white text-[#5F6368] hover:text-[#A8203A] text-[13px] font-semibold inline-flex items-center gap-1"
                    >
                      <Trash2 size={14} />
                      <span>Remover</span>
                    </button>
                  )}
                </div>
              </div>
              {logoFeedback && (
                <div className="rounded-[8px] bg-[#EAF6EE] border border-[#BFE3CB] px-3 py-1.5 text-[12px] font-semibold text-[#17692F]">
                  {logoFeedback}
                </div>
              )}
            </div>

            <div className="grid grid-cols-2 gap-3 text-[13px] bg-[#FAFAFB] border border-[#E3E4E8] rounded-[12px] p-3.5">
              <div>
                <span className="text-[#5F6368] block">CNPJ / CPF</span>
                <strong>{formatCpfCnpj(inspectStore.document)}</strong>
              </div>
              <div>
                <span className="text-[#5F6368] block">WhatsApp</span>
                <strong>{formatPhoneBR(inspectStore.whatsapp)}</strong>
              </div>
              <div className="col-span-2">
                <span className="text-[#5F6368] block">Endereço</span>
                <strong>{inspectStore.address}</strong>
              </div>
              <div className="col-span-2">
                <label className="block">
                  <span className="text-[#5F6368] block mb-1">Cidade da loja</span>
                  <select
                    value={inspectStore.city}
                    onChange={(e) =>
                      masterUpdateStoreCity(inspectStore.id, e.target.value)
                    }
                    className="w-full h-[42px] px-3 rounded-[10px] border border-[#D5D8DF] bg-white text-[13px] font-semibold text-[#16181D]"
                  >
                    {!state.cities.some(
                      (c) => `${c.name} - ${c.uf}` === inspectStore.city
                    ) && (
                      <option value={inspectStore.city}>
                        {inspectStore.city}
                      </option>
                    )}
                    {state.cities.map((c) => {
                      const label = `${c.name} - ${c.uf}`;
                      return (
                        <option key={c.id} value={label}>
                          {label}
                        </option>
                      );
                    })}
                  </select>
                </label>
              </div>
              <div>
                <span className="text-[#5F6368] block">Plano</span>
                <strong className="capitalize">{inspectStore.plan}</strong>
              </div>
              <div>
                <span className="text-[#5F6368] block">Serviços cadastrados</span>
                <strong>
                  {
                    state.services.filter((s) => s.storeId === inspectStore.id)
                      .length
                  }
                </strong>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => masterToggleStoreVerified(inspectStore.id)}
                className="h-[44px] px-4 rounded-[10px] border border-[#E3E4E8] bg-white text-[13px] font-bold"
              >
                {inspectStore.verified
                  ? 'Remover selo Verificada'
                  : 'Conceder selo Verificada'}
              </button>

              {inspectStore.status === 'ativa' ? (
                <button
                  type="button"
                  onClick={() => {
                    masterUpdateStoreStatus(inspectStore.id, 'pausada');
                  }}
                  className="h-[44px] px-4 rounded-[10px] border border-[#F5C2CB] bg-[#FDECEF] text-[#A8203A] text-[13px] font-bold"
                >
                  Pausar loja
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    masterUpdateStoreStatus(inspectStore.id, 'ativa');
                  }}
                  className="h-[44px] px-4 rounded-[10px] bg-[var(--brand)] text-white text-[13px] font-bold"
                >
                  Ativar loja
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ===================== MODAL CADASTRAR LOJA (ADMIN) ===================== */}
      {createStoreOpen && (
        <div className="fixed inset-0 bg-black/45 z-50 flex items-center justify-center p-4">
          <form
            onSubmit={handleCreateStore}
            className="w-full max-w-[520px] bg-white rounded-[16px] border border-[#E3E4E8] p-5 space-y-3 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-[18px] font-extrabold">Cadastrar nova loja</h2>
              <button
                type="button"
                aria-label="Fechar"
                onClick={() => {
                  setCreateStoreOpen(false);
                  setNewStoreLogoUrl('');
                }}
                className="w-[44px] h-[44px] -mr-2 flex items-center justify-center"
              >
                <X size={20} />
              </button>
            </div>

            <div className="rounded-[12px] border border-[#E3E4E8] bg-[#FAFAFB] p-3 flex items-center justify-between gap-3 flex-wrap">
              <div className="flex items-center gap-3 min-w-0">
                <StoreAvatar
                  store={{
                    name: newStoreName || 'Nova loja',
                    initials: (newStoreName.trim().slice(0, 2) || 'NL').toUpperCase(),
                    logoUrl: newStoreLogoUrl || undefined,
                  }}
                  size="md"
                />
                <div className="min-w-0">
                  <div className="text-[13px] font-bold text-[#16181D]">
                    Foto da logo (opcional)
                  </div>
                  <div className="text-[12px] text-[#5F6368]">
                    PNG, JPG ou SVG
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <label className="h-[38px] px-3 rounded-[10px] bg-[#16181D] text-white text-[12.5px] font-bold inline-flex items-center gap-1.5 cursor-pointer">
                  <Upload size={14} />
                  <span>{newStoreLogoUrl ? 'Trocar foto' : 'Enviar foto'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleNewStoreLogoUpload}
                    className="hidden"
                  />
                </label>
                {newStoreLogoUrl && (
                  <button
                    type="button"
                    onClick={() => setNewStoreLogoUrl('')}
                    className="h-[38px] px-2.5 rounded-[10px] border border-[#D5D8DF] bg-white text-[12px] font-semibold text-[#5F6368]"
                  >
                    Remover
                  </button>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block sm:col-span-2">
                <span className="text-[13px] font-semibold">Nome da loja</span>
                <input
                  type="text"
                  required
                  value={newStoreName}
                  onChange={(e) => setNewStoreName(e.target.value)}
                  placeholder="Ex.: Master Cell Balsas"
                  className="w-full h-[46px] mt-1 px-3 rounded-[10px] border border-[#D5D8DF] text-[14px]"
                />
              </label>

              <label className="block">
                <span className="text-[13px] font-semibold">Responsável</span>
                <input
                  type="text"
                  required
                  value={newOwnerName}
                  onChange={(e) => setNewOwnerName(e.target.value)}
                  className="w-full h-[46px] mt-1 px-3 rounded-[10px] border border-[#D5D8DF] text-[14px]"
                />
              </label>

              <label className="block">
                <span className="text-[13px] font-semibold">E-mail de acesso</span>
                <input
                  type="email"
                  required
                  value={newEmail}
                  onChange={(e) => setNewEmail(e.target.value)}
                  placeholder="loja@email.com"
                  className="w-full h-[46px] mt-1 px-3 rounded-[10px] border border-[#D5D8DF] text-[14px]"
                />
              </label>

              <label className="block">
                <span className="text-[13px] font-semibold">CNPJ ou CPF</span>
                <input
                  type="text"
                  inputMode="numeric"
                  autoComplete="off"
                  maxLength={18}
                  value={newDoc}
                  onChange={(e) => setNewDoc(formatCpfCnpj(e.target.value))}
                  placeholder="000.000.000-00 ou CNPJ"
                  className="w-full h-[46px] mt-1 px-3 rounded-[10px] border border-[#D5D8DF] text-[14px]"
                />
              </label>

              <label className="block">
                <span className="text-[13px] font-semibold">WhatsApp</span>
                <input
                  type="tel"
                  inputMode="numeric"
                  maxLength={15}
                  value={newWhatsapp}
                  onChange={(e) => setNewWhatsapp(formatPhoneBR(e.target.value))}
                  placeholder="(99) 99999-9999"
                  className="w-full h-[46px] mt-1 px-3 rounded-[10px] border border-[#D5D8DF] text-[14px]"
                />
              </label>

              <label className="block">
                <span className="text-[13px] font-semibold">Endereço</span>
                <input
                  type="text"
                  value={newAddress}
                  onChange={(e) => setNewAddress(e.target.value)}
                  placeholder="Rua e número"
                  className="w-full h-[46px] mt-1 px-3 rounded-[10px] border border-[#D5D8DF] text-[14px]"
                />
              </label>

              <label className="block">
                <span className="text-[13px] font-semibold">Cidade</span>
                <select
                  value={newCity}
                  onChange={(e) => setNewCity(e.target.value)}
                  className="w-full h-[46px] mt-1 px-3 rounded-[10px] border border-[#D5D8DF] bg-white text-[14px]"
                >
                  {state.cities.map((c) => {
                    const label = `${c.name} - ${c.uf}`;
                    return (
                      <option key={c.id} value={label}>
                        {label}
                      </option>
                    );
                  })}
                </select>
              </label>

              <label className="block">
                <span className="text-[13px] font-semibold">Bairro</span>
                <select
                  value={newNeighborhood}
                  onChange={(e) => setNewNeighborhood(e.target.value)}
                  className="w-full h-[46px] mt-1 px-3 rounded-[10px] border border-[#D5D8DF] bg-white text-[14px]"
                >
                  {BALSAS_NEIGHBORHOODS.map((b) => (
                    <option key={b} value={b}>
                      {b}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block">
                <span className="text-[13px] font-semibold">Categoria</span>
                <input
                  type="text"
                  value={newCategory}
                  onChange={(e) => setNewCategory(e.target.value)}
                  className="w-full h-[46px] mt-1 px-3 rounded-[10px] border border-[#D5D8DF] text-[14px]"
                />
              </label>

              <label className="block">
                <span className="text-[13px] font-semibold">Plano</span>
                <select
                  value={newPlan}
                  onChange={(e) => setNewPlan(e.target.value as PlanId)}
                  className="w-full h-[46px] mt-1 px-3 rounded-[10px] border border-[#D5D8DF] bg-white text-[14px]"
                >
                  <option value="gratis">Grátis</option>
                  <option value="destaque">Destaque</option>
                  <option value="profissional">Profissional</option>
                  <option value="business">Business</option>
                </select>
              </label>
            </div>

            {createError && (
              <div className="rounded-[10px] bg-[#FDECEF] px-3 py-2 text-[13px] text-[#A8203A] font-medium">
                {createError}
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setCreateStoreOpen(false)}
                className="h-[46px] px-4 rounded-[12px] border border-[#D5D8DF] text-[14px] font-semibold"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="h-[46px] px-5 rounded-[12px] bg-[var(--brand)] text-white text-[14px] font-bold"
              >
                Cadastrar e ativar
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ===================== MODAL EDITAR PLANO ===================== */}
      {editingPlan && (
        <div className="fixed inset-0 bg-black/45 z-50 flex items-center justify-center p-4">
          <form
            onSubmit={handleSavePlan}
            className="w-full max-w-[460px] bg-white rounded-[16px] border border-[#E3E4E8] p-5 space-y-3"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-[18px] font-extrabold">
                Editar plano {editingPlan.name}
              </h2>
              <button
                type="button"
                aria-label="Fechar"
                onClick={() => setEditingPlan(null)}
                className="w-[44px] h-[44px] -mr-2 flex items-center justify-center"
              >
                <X size={20} />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <label className="block">
                <span className="text-[13px] font-semibold">Mensalidade (R$)</span>
                <input
                  type="number"
                  step="0.10"
                  min={0}
                  value={planPriceInput}
                  onChange={(e) => setPlanPriceInput(e.target.value)}
                  className="w-full h-[46px] mt-1 px-3 rounded-[10px] border border-[#D5D8DF] text-[14px] tabular-nums"
                />
              </label>

              <label className="block">
                <span className="text-[13px] font-semibold">Comissão (%)</span>
                <input
                  type="number"
                  min={0}
                  max={50}
                  value={planCommissionInput}
                  onChange={(e) => setPlanCommissionInput(e.target.value)}
                  className="w-full h-[46px] mt-1 px-3 rounded-[10px] border border-[#D5D8DF] text-[14px] tabular-nums"
                />
              </label>
            </div>

            <label className="block">
              <span className="text-[13px] font-semibold">
                Benefícios (um por linha)
              </span>
              <textarea
                rows={5}
                value={planBenefitsInput}
                onChange={(e) => setPlanBenefitsInput(e.target.value)}
                className="w-full mt-1 p-3 rounded-[10px] border border-[#D5D8DF] text-[14px]"
              />
            </label>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingPlan(null)}
                className="h-[46px] px-4 rounded-[12px] border border-[#D5D8DF] text-[14px] font-semibold"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="h-[46px] px-5 rounded-[12px] bg-[var(--brand)] text-white text-[14px] font-bold"
              >
                Salvar plano
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ===================== MODAL EDITAR ADICIONAL ===================== */}
      {editingAddon && (
        <div className="fixed inset-0 bg-black/45 z-50 flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveAddon}
            className="w-full max-w-[420px] bg-white rounded-[16px] border border-[#E3E4E8] p-5 space-y-3"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-[18px] font-extrabold">
                Editar adicional
              </h2>
              <button
                type="button"
                aria-label="Fechar"
                onClick={() => setEditingAddon(null)}
                className="w-[44px] h-[44px] -mr-2 flex items-center justify-center"
              >
                <X size={20} />
              </button>
            </div>

            <div className="text-[14px] font-bold text-[#16181D]">
              {editingAddon.name}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <label className="block">
                <span className="text-[13px] font-semibold">Valor (R$)</span>
                <input
                  type="number"
                  step="0.10"
                  min={0}
                  value={addonPriceInput}
                  onChange={(e) => setAddonPriceInput(e.target.value)}
                  className="w-full h-[46px] mt-1 px-3 rounded-[10px] border border-[#D5D8DF] text-[14px] tabular-nums"
                />
              </label>

              <label className="block">
                <span className="text-[13px] font-semibold">Cobrança</span>
                <input
                  type="text"
                  value={addonCycleInput}
                  onChange={(e) => setAddonCycleInput(e.target.value)}
                  placeholder="mês / campanha"
                  className="w-full h-[46px] mt-1 px-3 rounded-[10px] border border-[#D5D8DF] text-[14px]"
                />
              </label>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingAddon(null)}
                className="h-[46px] px-4 rounded-[12px] border border-[#D5D8DF] text-[14px] font-semibold"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="h-[46px] px-5 rounded-[12px] bg-[var(--brand)] text-white text-[14px] font-bold"
              >
                Salvar adicional
              </button>
            </div>
          </form>
        </div>
      )}
      {/* ===================== MODAL ACESSO DEMO PROTEGIDO POR SENHA ===================== */}
      {demoModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-[#09090B]/55 backdrop-blur-[2px] flex items-center justify-center p-4"
          onClick={closeDemoModal}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="master-demo-login-title"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[390px] bg-white rounded-[20px] border border-[#E4E4E7] p-5 shadow-xl text-[#16181D]"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-[12px] bg-[#FDF2F3] text-[#A62632] flex items-center justify-center shrink-0">
                  <KeyRound size={18} strokeWidth={2.2} />
                </div>
                <div>
                  <h2
                    id="master-demo-login-title"
                    className="text-[17px] font-extrabold text-[#16181D] leading-tight"
                  >
                    Acesso Demo
                  </h2>
                  <p className="text-[12.5px] text-[#5F6368] mt-0.5">
                    Escolha o perfil e digite a senha demo.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={closeDemoModal}
                aria-label="Fechar acesso demo"
                className="w-9 h-9 -mr-1.5 -mt-1 rounded-xl flex items-center justify-center text-[#5F6368] hover:text-[#16181D] hover:bg-[#F3F4F6] transition-colors"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleDemoSubmit} className="mt-4 space-y-3.5" noValidate>
              <div className="space-y-2" role="radiogroup" aria-label="Perfil de demonstração">
                {(
                  [
                    {
                      role: 'cliente' as DemoRole,
                      title: 'Cliente',
                      subtitle: 'Ana Souza · App do cliente',
                      icon: <User size={16} />,
                    },
                    {
                      role: 'lojista' as DemoRole,
                      title: 'Lojista',
                      subtitle: 'iCenter Balsas · Painel da loja',
                      icon: <StoreIcon size={16} />,
                    },
                    {
                      role: 'admin' as DemoRole,
                      title: 'Admin mestre',
                      subtitle: 'Coordenação ZUNET · Painel mestre',
                      icon: <Shield size={16} />,
                    },
                  ] as const
                ).map((item) => {
                  const selected = demoRole === item.role;
                  return (
                    <button
                      key={item.role}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      onClick={() => {
                        setDemoRole(item.role);
                        setDemoError(null);
                      }}
                      className={`w-full min-h-[52px] px-3.5 py-2.5 rounded-[12px] border text-left flex items-center gap-3 transition-colors ${
                        selected
                          ? 'border-[#A62632] bg-[#FDF2F3]'
                          : 'border-[#E4E4E7] bg-white hover:bg-[#FAFAFB]'
                      }`}
                    >
                      <span
                        className={`w-8 h-8 rounded-[10px] flex items-center justify-center shrink-0 ${
                          selected
                            ? 'bg-[#A62632] text-white'
                            : 'bg-[#F3F4F6] text-[#5F6368]'
                        }`}
                      >
                        {item.icon}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-[14px] font-bold text-[#16181D] leading-tight">
                          {item.title}
                        </span>
                        <span className="block text-[12px] text-[#5F6368] truncate mt-0.5">
                          {item.subtitle}
                        </span>
                      </span>
                      <span
                        className={`w-4 h-4 rounded-full border-2 flex items-center justify-center shrink-0 ${
                          selected ? 'border-[#A62632]' : 'border-[#D4D4D8]'
                        }`}
                      >
                        {selected && (
                          <span className="w-2 h-2 rounded-full bg-[#A62632]" />
                        )}
                      </span>
                    </button>
                  );
                })}
              </div>

              {demoAuthStatus?.setupRequired && (
                <div className="rounded-[12px] bg-[#FEF2F2] border border-[#FECACA] px-3.5 py-2.5 text-[12px] font-medium text-[#991B1B] leading-relaxed">
                  Primeiro acesso Demo: defina a senha (mín. 6 caracteres) para proteger o login de demonstração.
                </div>
              )}

              <div>
                <label
                  htmlFor="master-demo-access-password"
                  className="block text-[13px] font-semibold text-[#16181D]"
                >
                  {demoAuthStatus?.setupRequired
                    ? 'Criar senha do modo Demo'
                    : 'Senha do modo Demo'}
                </label>
                <div className="relative mt-1.5">
                  <Lock
                    size={17}
                    className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#5F6368]"
                  />
                  <input
                    id="master-demo-access-password"
                    type={showDemoPassword ? 'text' : 'password'}
                    autoComplete="off"
                    value={demoPassword}
                    onChange={(e) => {
                      setDemoPassword(e.target.value);
                      setDemoError(null);
                    }}
                    placeholder={
                      demoAuthStatus?.setupRequired
                        ? 'Mínimo de 6 caracteres'
                        : 'Digite a senha demo'
                    }
                    className="w-full h-[48px] pl-10 pr-12 rounded-[12px] border border-[#D5D8DF] focus:border-[var(--brand)] bg-white text-[15px] text-[#16181D] outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowDemoPassword((prev) => !prev)}
                    aria-label={showDemoPassword ? 'Ocultar senha' : 'Mostrar senha'}
                    aria-pressed={showDemoPassword}
                    className="absolute right-1 top-1/2 -translate-y-1/2 w-[42px] h-[42px] rounded-lg flex items-center justify-center text-[#5F6368] hover:text-[#16181D]"
                  >
                    {showDemoPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                  </button>
                </div>
              </div>

              {demoAuthStatus?.setupRequired && (
                <div>
                  <label
                    htmlFor="master-demo-access-confirm-password"
                    className="block text-[13px] font-semibold text-[#16181D]"
                  >
                    Confirmar senha do modo Demo
                  </label>
                  <div className="relative mt-1.5">
                    <Lock
                      size={17}
                      className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#5F6368]"
                    />
                    <input
                      id="master-demo-access-confirm-password"
                      type={showDemoPassword ? 'text' : 'password'}
                      autoComplete="off"
                      value={demoConfirmPassword}
                      onChange={(e) => {
                        setDemoConfirmPassword(e.target.value);
                        setDemoError(null);
                      }}
                      placeholder="Repita a senha escolhida"
                      className="w-full h-[48px] pl-10 pr-3.5 rounded-[12px] border border-[#D5D8DF] focus:border-[var(--brand)] bg-white text-[15px] text-[#16181D] outline-none"
                    />
                  </div>
                </div>
              )}

              {demoError && (
                <div className="rounded-[12px] bg-[#FDECEF] border border-[#F5C2CB] px-3.5 py-2.5 text-[12.5px] font-medium text-[#A8203A]">
                  {demoError}
                </div>
              )}

              <button
                type="submit"
                disabled={demoSubmitting || demoLoadingStatus}
                className="w-full h-[50px] rounded-[14px] bg-[var(--brand)] hover:bg-[var(--brand-hover)] disabled:opacity-60 text-white text-[15px] font-bold transition-colors inline-flex items-center justify-center gap-2"
              >
                {(demoSubmitting || demoLoadingStatus) && (
                  <Loader2 size={17} className="animate-spin" />
                )}
                <span>
                  {demoAuthStatus?.setupRequired
                    ? 'Salvar senha e entrar'
                    : 'Entrar no modo Demo'}
                </span>
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
