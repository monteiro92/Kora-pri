import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Clock,
  DollarSign,
  Eye,
  History,
  PauseCircle,
  PlayCircle,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Star,
  Store as StoreIcon,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import {
  HighlightAuditRecord,
  HighlightCampaign,
  HighlightCampaignStatus,
  HighlightPaymentStatus,
  HighlightPricingTier,
  Store,
  StoreStory,
} from '../../types';
import { computeStoreHighlightBadges, isCampaignActiveNow } from '../../utils/highlights';
import { formatBRL } from '../../utils/format';
import {
  createMasterHighlightCampaignsApi,
  deleteMasterHighlightCampaignApi,
  deleteMasterHighlightPricingApi,
  fetchMasterHighlightsApi,
  MasterHighlightsStoreStat,
  updateMasterHighlightCampaignApi,
  upsertMasterHighlightPricingApi,
} from '../../services/highlightsApi';
import {
  mirrorHighlightAuditToFirestore,
  mirrorHighlightCampaignToFirestore,
  mirrorHighlightPricingToFirestore,
} from '../../services/firestoreSync';

interface MasterHighlightsSectionProps {
  stores: Store[];
  masterToken: string | null;
}

type SubTab = 'lojas' | 'campanhas' | 'precos' | 'historico';

function toDateInputValue(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return new Date().toISOString().slice(0, 10);
  return d.toISOString().slice(0, 10);
}

function addDaysIso(startDateStr: string, days: number): string {
  const base = new Date(`${startDateStr}T00:00:00`);
  if (Number.isNaN(base.getTime())) {
    return new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();
  }
  return new Date(base.getTime() + days * 24 * 60 * 60 * 1000).toISOString();
}

function formatDateBr(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

function formatDateTimeBr(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function MasterHighlightsSection({
  stores,
  masterToken,
}: MasterHighlightsSectionProps) {
  const [subTab, setSubTab] = useState<SubTab>('lojas');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [campaigns, setCampaigns] = useState<HighlightCampaign[]>([]);
  const [pricing, setPricing] = useState<HighlightPricingTier[]>([]);
  const [activeStories, setActiveStories] = useState<StoreStory[]>([]);
  const [storeStats, setStoreStats] = useState<MasterHighlightsStoreStat[]>([]);
  const [auditLogs, setAuditLogs] = useState<HighlightAuditRecord[]>([]);

  // Store selection & search
  const [storeSearch, setStoreSearch] = useState('');
  const [selectedStoreIds, setSelectedStoreIds] = useState<string[]>([]);
  const [campaignStatusFilter, setCampaignStatusFilter] = useState<'todas' | HighlightCampaignStatus>('todas');

  // Create batch sponsorship modal
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [formPosition, setFormPosition] = useState('1');
  const [formPriority, setFormPriority] = useState('100');
  const [formStartDate, setFormStartDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [formPeriodDays, setFormPeriodDays] = useState('7');
  const [formEndDate, setFormEndDate] = useState(() =>
    new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10)
  );
  const [formPrice, setFormPrice] = useState('149.90');
  const [formPaymentStatus, setFormPaymentStatus] = useState<HighlightPaymentStatus>('pendente');
  const [formPaymentAmount, setFormPaymentAmount] = useState('0');
  const [formPaymentMethod, setFormPaymentMethod] = useState('Pix');
  const [formNotes, setFormNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Edit / Payment modal for existing campaign
  const [editingCampaign, setEditingCampaign] = useState<HighlightCampaign | null>(null);
  const [editPosition, setEditPosition] = useState('1');
  const [editPriority, setEditPriority] = useState('100');
  const [editStartDate, setEditStartDate] = useState('');
  const [editEndDate, setEditEndDate] = useState('');
  const [editPrice, setEditPrice] = useState('0');
  const [editPaymentStatus, setEditPaymentStatus] = useState<HighlightPaymentStatus>('pendente');
  const [editPaymentAmount, setEditPaymentAmount] = useState('0');
  const [editPaymentMethod, setEditPaymentMethod] = useState('Pix');
  const [editNotes, setEditNotes] = useState('');

  // Pricing tier editor
  const [tierModalOpen, setTierModalOpen] = useState(false);
  const [editingTierId, setEditingTierId] = useState<string | undefined>(undefined);
  const [tierLabel, setTierLabel] = useState('');
  const [tierPosMin, setTierPosMin] = useState('1');
  const [tierPosMax, setTierPosMax] = useState('1');
  const [tierDays, setTierDays] = useState('7');
  const [tierPrice, setTierPrice] = useState('149.90');
  const [tierActive, setTierActive] = useState(true);

  const loadData = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const data = await fetchMasterHighlightsApi(masterToken);
      setCampaigns(data.campaigns);
      setPricing(data.pricing);
      setActiveStories(data.stories);
      setStoreStats(data.storeStats);
      setAuditLogs(data.auditLogs);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Falha ao carregar dados de Destaques.');
    } finally {
      setLoading(false);
    }
  }, [masterToken]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const statsByStoreId = useMemo(() => {
    const map = new Map<string, MasterHighlightsStoreStat>();
    for (const st of storeStats) map.set(st.storeId, st);
    return map;
  }, [storeStats]);

  const activeCampaignByStoreId = useMemo(() => {
    const map = new Map<string, HighlightCampaign>();
    for (const c of campaigns) {
      if (isCampaignActiveNow(c)) {
        const cur = map.get(c.storeId);
        if (!cur || c.position < cur.position) {
          map.set(c.storeId, c);
        }
      }
    }
    return map;
  }, [campaigns]);

  const filteredStores = useMemo(() => {
    const q = storeSearch.trim().toLowerCase();
    if (!q) return stores;
    return stores.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        s.city.toLowerCase().includes(q) ||
        s.neighborhood.toLowerCase().includes(q)
    );
  }, [stores, storeSearch]);

  const filteredCampaigns = useMemo(() => {
    if (campaignStatusFilter === 'todas') return campaigns;
    return campaigns.filter((c) => c.status === campaignStatusFilter);
  }, [campaigns, campaignStatusFilter]);

  const kpis = useMemo(() => {
    const activeCount = campaigns.filter((c) => c.status === 'ativa').length;
    const pausedCount = campaigns.filter((c) => c.status === 'pausada').length;
    const paidTotal = campaigns
      .filter((c) => c.paymentStatus === 'pago')
      .reduce((acc, c) => acc + c.paymentAmount, 0);
    const pendingTotal = campaigns
      .filter((c) => c.paymentStatus === 'pendente' && c.status !== 'encerrada')
      .reduce((acc, c) => acc + c.price, 0);
    return {
      activeCount,
      pausedCount,
      paidTotal,
      pendingTotal,
      activeStoriesCount: activeStories.length,
    };
  }, [campaigns, activeStories]);

  const suggestPriceForPositionAndPeriod = useCallback(
    (pos: number, days: number): number | null => {
      const exact = pricing.find(
        (t) => t.active && pos >= t.positionMin && pos <= t.positionMax && t.periodDays === days
      );
      if (exact) return exact.price;
      const byPos = pricing.find((t) => t.active && pos >= t.positionMin && pos <= t.positionMax);
      if (byPos) return Number(((byPos.price / byPos.periodDays) * days).toFixed(2));
      return null;
    },
    [pricing]
  );

  const openSponsorModal = (storeIdsToSponsor: string[]) => {
    setSelectedStoreIds(storeIdsToSponsor);
    const nextPos =
      campaigns
        .filter((c) => c.status === 'ativa')
        .reduce((max, c) => Math.max(max, c.position), 0) + 1;
    const pos = Math.max(1, nextPos);
    const today = new Date().toISOString().slice(0, 10);
    const days = 7;
    const suggested = suggestPriceForPositionAndPeriod(pos, days) ?? 149.9;

    setFormPosition(String(pos));
    setFormPriority('100');
    setFormStartDate(today);
    setFormPeriodDays(String(days));
    setFormEndDate(toDateInputValue(addDaysIso(today, days)));
    setFormPrice(suggested.toFixed(2));
    setFormPaymentStatus('pendente');
    setFormPaymentAmount('0');
    setFormPaymentMethod('Pix');
    setFormNotes('');
    setCreateModalOpen(true);
  };

  const toggleStoreSelect = (storeId: string) => {
    setSelectedStoreIds((prev) =>
      prev.includes(storeId) ? prev.filter((id) => id !== storeId) : [...prev, storeId]
    );
  };

  const handleApplyPeriodShortcut = (days: number) => {
    setFormPeriodDays(String(days));
    setFormEndDate(toDateInputValue(addDaysIso(formStartDate, days)));
    const pos = Number(formPosition) || 1;
    const suggested = suggestPriceForPositionAndPeriod(pos, days);
    if (suggested !== null) {
      setFormPrice(suggested.toFixed(2));
      if (formPaymentStatus === 'pago') {
        setFormPaymentAmount(suggested.toFixed(2));
      }
    }
  };

  const handleCreateCampaigns = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedStoreIds.length === 0) return;
    setSubmitting(true);
    setErrorMsg(null);
    setSuccessMsg(null);

    try {
      const storeNames: Record<string, string> = {};
      for (const s of stores) {
        if (selectedStoreIds.includes(s.id)) storeNames[s.id] = s.name;
      }
      const priceVal = Math.max(0, Number(formPrice.replace(',', '.')) || 0);
      const paidVal =
        formPaymentStatus === 'pago'
          ? Math.max(0, Number(formPaymentAmount.replace(',', '.')) || priceVal)
          : formPaymentStatus === 'isento'
          ? 0
          : Math.max(0, Number(formPaymentAmount.replace(',', '.')) || 0);

      const res = await createMasterHighlightCampaignsApi(
        {
          storeIds: selectedStoreIds,
          storeNames,
          position: Math.max(1, Number(formPosition) || 1),
          priority: Math.max(0, Number(formPriority) || 100),
          status: 'ativa',
          startsAt: new Date(`${formStartDate}T00:00:00`).toISOString(),
          endsAt: new Date(`${formEndDate}T23:59:59`).toISOString(),
          periodDays: Math.max(1, Number(formPeriodDays) || 7),
          price: priceVal,
          paymentStatus: formPaymentStatus,
          paymentAmount: paidVal,
          paymentMethod: formPaymentMethod,
          notes: formNotes,
        },
        masterToken
      );

      for (const camp of res.campaigns) {
        void mirrorHighlightCampaignToFirestore(camp);
        void mirrorHighlightAuditToFirestore({
          id: `hlog-${Date.now()}-${camp.id.slice(-6)}`,
          actorId: 'master',
          actorEmail: camp.createdBy,
          actorRole: 'master_admin',
          action: 'highlight_campaign_created',
          targetType: 'highlight_campaign',
          targetId: camp.id,
          details: `Patrocínio ativado para ${camp.storeName} (pos. #${camp.position})`,
          createdAt: new Date().toISOString(),
        });
      }

      setCreateModalOpen(false);
      setSelectedStoreIds([]);
      setSuccessMsg(
        res.campaigns.length === 1
          ? `Campanha patrocinada criada para ${res.campaigns[0].storeName}.`
          : `${res.campaigns.length} campanhas patrocinadas criadas com sucesso.`
      );
      await loadData();
      setSubTab('campanhas');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao criar campanha patrocinada.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleQuickStatusChange = async (
    camp: HighlightCampaign,
    status: HighlightCampaignStatus
  ) => {
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const res = await updateMasterHighlightCampaignApi(camp.id, { status }, masterToken);
      void mirrorHighlightCampaignToFirestore(res.campaign);
      setSuccessMsg(`Campanha de ${camp.storeName} atualizada para "${status}".`);
      await loadData();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao atualizar status da campanha.');
    }
  };

  const handleShiftPosition = async (camp: HighlightCampaign, delta: number) => {
    const nextPos = Math.max(1, camp.position + delta);
    if (nextPos === camp.position) return;
    setErrorMsg(null);
    try {
      const res = await updateMasterHighlightCampaignApi(
        camp.id,
        { position: nextPos },
        masterToken
      );
      void mirrorHighlightCampaignToFirestore(res.campaign);
      await loadData();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao reordenar posição.');
    }
  };

  const openEditCampaignModal = (camp: HighlightCampaign) => {
    setEditingCampaign(camp);
    setEditPosition(String(camp.position));
    setEditPriority(String(camp.priority));
    setEditStartDate(toDateInputValue(camp.startsAt));
    setEditEndDate(toDateInputValue(camp.endsAt));
    setEditPrice(camp.price.toFixed(2));
    setEditPaymentStatus(camp.paymentStatus);
    setEditPaymentAmount(camp.paymentAmount.toFixed(2));
    setEditPaymentMethod(camp.paymentMethod || 'Pix');
    setEditNotes(camp.notes || '');
  };

  const handleSaveEditCampaign = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCampaign) return;
    setSubmitting(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const priceVal = Math.max(0, Number(editPrice.replace(',', '.')) || 0);
      const amountVal =
        editPaymentStatus === 'pago'
          ? Math.max(0, Number(editPaymentAmount.replace(',', '.')) || priceVal)
          : editPaymentStatus === 'isento'
          ? 0
          : Math.max(0, Number(editPaymentAmount.replace(',', '.')) || 0);

      const res = await updateMasterHighlightCampaignApi(
        editingCampaign.id,
        {
          position: Math.max(1, Number(editPosition) || editingCampaign.position),
          priority: Math.max(0, Number(editPriority) || 0),
          startsAt: new Date(`${editStartDate}T00:00:00`).toISOString(),
          endsAt: new Date(`${editEndDate}T23:59:59`).toISOString(),
          price: priceVal,
          paymentStatus: editPaymentStatus,
          paymentAmount: amountVal,
          paymentMethod: editPaymentMethod,
          notes: editNotes,
        },
        masterToken
      );
      void mirrorHighlightCampaignToFirestore(res.campaign);
      setEditingCampaign(null);
      setSuccessMsg(`Campanha e pagamento de ${res.campaign.storeName} salvos.`);
      await loadData();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao atualizar campanha.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteCampaign = async (camp: HighlightCampaign) => {
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      await deleteMasterHighlightCampaignApi(camp.id, masterToken);
      setSuccessMsg(`Campanha de ${camp.storeName} excluída.`);
      await loadData();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao excluir campanha.');
    }
  };

  const openTierEditor = (tier?: HighlightPricingTier) => {
    if (tier) {
      setEditingTierId(tier.id);
      setTierLabel(tier.label);
      setTierPosMin(String(tier.positionMin));
      setTierPosMax(String(tier.positionMax));
      setTierDays(String(tier.periodDays));
      setTierPrice(tier.price.toFixed(2));
      setTierActive(tier.active);
    } else {
      setEditingTierId(undefined);
      setTierLabel('');
      setTierPosMin('1');
      setTierPosMax('1');
      setTierDays('15');
      setTierPrice('249.90');
      setTierActive(true);
    }
    setTierModalOpen(true);
  };

  const handleSaveTier = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const res = await upsertMasterHighlightPricingApi(
        {
          id: editingTierId,
          label: tierLabel.trim(),
          positionMin: Math.max(1, Number(tierPosMin) || 1),
          positionMax: Math.max(Number(tierPosMin) || 1, Number(tierPosMax) || 1),
          periodDays: Math.max(1, Number(tierDays) || 7),
          price: Math.max(0, Number(tierPrice.replace(',', '.')) || 0),
          active: tierActive,
        },
        masterToken
      );
      setPricing(res.pricing);
      const saved = res.pricing.find((t) => t.label === tierLabel.trim());
      if (saved) void mirrorHighlightPricingToFirestore(saved);
      setTierModalOpen(false);
      setSuccessMsg('Tabela de preços de Destaques atualizada.');
      await loadData();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao salvar preço.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteTier = async (tier: HighlightPricingTier) => {
    setErrorMsg(null);
    try {
      const res = await deleteMasterHighlightPricingApi(tier.id, masterToken);
      setPricing(res.pricing);
      setSuccessMsg(`Faixa "${tier.label}" removida.`);
      await loadData();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao remover faixa de preço.');
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-[24px] font-bold text-[#111827] flex items-center gap-2">
            <Sparkles size={22} className="text-[#B01E23]" />
            Destaques — Stories &amp; Patrocinados
          </h2>
          <p className="text-[14px] font-normal text-[#52525B] mt-0.5">
            Gerencie lojas patrocinadas, ordem de exibição, vigência, preços, pagamentos e histórico de alterações.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void loadData()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#E4E4E7] bg-white hover:bg-[#F9FAFB] text-[14px] font-medium text-[#18181B]"
          >
            <RefreshCw size={15} className={loading ? 'animate-spin' : ''} />
            Atualizar
          </button>
          <button
            type="button"
            onClick={() =>
              openSponsorModal(
                selectedStoreIds.length > 0
                  ? selectedStoreIds
                  : stores.slice(0, 1).map((s) => s.id)
              )
            }
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#B01E23] hover:bg-[#96191D] text-white text-[14px] font-medium shadow-sm"
          >
            <Plus size={16} />
            Patrocinar loja{selectedStoreIds.length > 1 ? `s (${selectedStoreIds.length})` : ''}
          </button>
        </div>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="rounded-2xl border border-[#E4E4E7] bg-white p-4">
          <p className="text-[13px] font-medium text-[#52525B]">Campanhas ativas</p>
          <p className="text-[24px] font-bold text-[#111827] mt-1">{kpis.activeCount}</p>
          <p className="text-[13px] text-[#71717A] mt-0.5">{kpis.pausedCount} pausadas</p>
        </div>
        <div className="rounded-2xl border border-[#E4E4E7] bg-white p-4">
          <p className="text-[13px] font-medium text-[#52525B]">Receita paga</p>
          <p className="text-[24px] font-bold text-[#15803D] mt-1">{formatBRL(kpis.paidTotal)}</p>
          <p className="text-[13px] text-[#71717A] mt-0.5">
            Pendente: {formatBRL(kpis.pendingTotal)}
          </p>
        </div>
        <div className="rounded-2xl border border-[#E4E4E7] bg-white p-4">
          <p className="text-[13px] font-medium text-[#52525B]">Stories no ar (24h)</p>
          <p className="text-[24px] font-bold text-[#B01E23] mt-1">{kpis.activeStoriesCount}</p>
          <p className="text-[13px] text-[#71717A] mt-0.5">Expiração automática 24h</p>
        </div>
        <div className="rounded-2xl border border-[#E4E4E7] bg-white p-4">
          <p className="text-[13px] font-medium text-[#52525B]">Lojas cadastradas</p>
          <p className="text-[24px] font-bold text-[#111827] mt-1">{stores.length}</p>
          <p className="text-[13px] text-[#71717A] mt-0.5">
            {activeCampaignByStoreId.size} patrocinadas agora
          </p>
        </div>
      </div>

      {/* Feedback banners */}
      {errorMsg && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-[14px] text-red-700 flex items-center justify-between gap-2">
          <span>{errorMsg}</span>
          <button type="button" onClick={() => setErrorMsg(null)} aria-label="Fechar aviso">
            <X size={16} />
          </button>
        </div>
      )}
      {successMsg && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-[14px] text-emerald-800 flex items-center justify-between gap-2">
          <span>{successMsg}</span>
          <button type="button" onClick={() => setSuccessMsg(null)} aria-label="Fechar aviso">
            <X size={16} />
          </button>
        </div>
      )}

      {/* Sub-tabs */}
      <div className="flex items-center gap-2 border-b border-[#E4E4E7] overflow-x-auto no-scrollbar">
        {(
          [
            { id: 'lojas', label: 'Lojas & Patrocínio', icon: StoreIcon },
            { id: 'campanhas', label: `Campanhas (${campaigns.length})`, icon: Sparkles },
            { id: 'precos', label: 'Tabela de Preços', icon: DollarSign },
            { id: 'historico', label: 'Histórico de Alterações', icon: History },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          const active = subTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setSubTab(item.id)}
              className={`inline-flex items-center gap-2 px-4 py-2.5 text-[14px] font-medium border-b-2 whitespace-nowrap transition-colors ${
                active
                  ? 'border-[#B01E23] text-[#B01E23]'
                  : 'border-transparent text-[#52525B] hover:text-[#18181B]'
              }`}
            >
              <Icon size={16} />
              {item.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: LOJAS & PATROCÍNIO (Seleção múltipla simultânea) */}
      {subTab === 'lojas' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <Search
                size={16}
                className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#71717A]"
              />
              <input
                type="text"
                value={storeSearch}
                onChange={(e) => setStoreSearch(e.target.value)}
                placeholder="Buscar loja por nome, bairro ou cidade..."
                className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-[#E4E4E7] bg-white text-[14px] text-[#111827] focus:outline-none focus:border-[#B01E23]"
              />
            </div>

            {selectedStoreIds.length > 0 && (
              <div className="flex items-center gap-2">
                <span className="text-[14px] font-medium text-[#18181B]">
                  {selectedStoreIds.length}{' '}
                  {selectedStoreIds.length === 1 ? 'loja selecionada' : 'lojas selecionadas'}
                </span>
                <button
                  type="button"
                  onClick={() => openSponsorModal(selectedStoreIds)}
                  className="px-4 py-2 rounded-xl bg-[#B01E23] hover:bg-[#96191D] text-white text-[14px] font-medium"
                >
                  Patrocinar selecionadas
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedStoreIds([])}
                  className="px-3 py-2 rounded-xl border border-[#E4E4E7] text-[14px] font-medium text-[#52525B]"
                >
                  Limpar
                </button>
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-[#E4E4E7] bg-white overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#E4E4E7] bg-[#FAFAFA] text-[13px] font-semibold text-[#52525B]">
                    <th className="py-3 px-4 w-10">
                      <input
                        type="checkbox"
                        aria-label="Selecionar todas as lojas"
                        checked={
                          filteredStores.length > 0 &&
                          filteredStores.every((s) => selectedStoreIds.includes(s.id))
                        }
                        onChange={(e) => {
                          if (e.target.checked) {
                            setSelectedStoreIds(filteredStores.map((s) => s.id));
                          } else {
                            setSelectedStoreIds([]);
                          }
                        }}
                        className="w-4 h-4 accent-[#B01E23]"
                      />
                    </th>
                    <th className="py-3 px-4">Loja</th>
                    <th className="py-3 px-4">Selos reais</th>
                    <th className="py-3 px-4">Stories / Views</th>
                    <th className="py-3 px-4">Status Patrocínio</th>
                    <th className="py-3 px-4 text-right">Ação</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F4F4F5] text-[14px]">
                  {filteredStores.map((store) => {
                    const checked = selectedStoreIds.includes(store.id);
                    const badges = computeStoreHighlightBadges(store);
                    const stat = statsByStoreId.get(store.id);
                    const activeCamp = activeCampaignByStoreId.get(store.id);

                    return (
                      <tr key={store.id} className="hover:bg-[#FAFAFA]">
                        <td className="py-3 px-4">
                          <input
                            type="checkbox"
                            aria-label={`Selecionar ${store.name}`}
                            checked={checked}
                            onChange={() => toggleStoreSelect(store.id)}
                            className="w-4 h-4 accent-[#B01E23]"
                          />
                        </td>
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-3">
                            {store.logoUrl ? (
                              <img
                                src={store.logoUrl}
                                alt={store.name}
                                className="w-10 h-10 rounded-full object-cover border border-[#E4E4E7]"
                              />
                            ) : (
                              <div className="w-10 h-10 rounded-full bg-[#FFF1F2] text-[#B01E23] font-semibold text-[14px] flex items-center justify-center">
                                {store.initials}
                              </div>
                            )}
                            <div>
                              <p className="font-semibold text-[#111827]">{store.name}</p>
                              <p className="text-[13px] text-[#71717A]">
                                {store.neighborhood} • {store.city}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            {badges.topRated && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-[12px] font-medium">
                                <Star size={12} className="fill-amber-500 text-amber-500" />
                                {store.rating?.toFixed(1)}
                              </span>
                            )}
                            {badges.isNew && (
                              <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[12px] font-medium">
                                Novo
                              </span>
                            )}
                            {!badges.topRated && !badges.isNew && (
                              <span className="text-[13px] text-[#71717A]">
                                Nota: {store.rating ? store.rating.toFixed(1) : 'Sem nota'}
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <div className="text-[13px] text-[#3F3F46]">
                            <span className="font-semibold text-[#111827]">
                              {stat?.activeStories ?? 0}
                            </span>{' '}
                            ativos
                            <span className="text-[#A1A1AA] mx-1.5">•</span>
                            <span className="inline-flex items-center gap-1">
                              <Eye size={13} />
                              {stat?.totalViews ?? 0}
                            </span>
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          {activeCamp ? (
                            <div>
                              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-[#FFF1F2] text-[#B01E23] text-[12px] font-semibold">
                                Patrocinado • #{activeCamp.position}
                              </span>
                              <p className="text-[12px] text-[#71717A] mt-0.5">
                                Até {formatDateBr(activeCamp.endsAt)}
                              </p>
                            </div>
                          ) : (
                            <span className="text-[13px] text-[#71717A]">Orgânico</span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right">
                          <button
                            type="button"
                            onClick={() => openSponsorModal([store.id])}
                            className="px-3 py-1.5 rounded-lg border border-[#B01E23] text-[#B01E23] hover:bg-[#FFF1F2] text-[13px] font-medium"
                          >
                            {activeCamp ? 'Nova campanha' : 'Patrocinar'}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: CAMPANHAS ATIVAS, PAUSADAS E ENCERRADAS */}
      {subTab === 'campanhas' && (
        <div className="space-y-4">
          <div className="flex items-center gap-2 flex-wrap">
            {(
              [
                { id: 'todas', label: 'Todas' },
                { id: 'ativa', label: 'Ativas' },
                { id: 'pausada', label: 'Pausadas' },
                { id: 'encerrada', label: 'Encerradas' },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setCampaignStatusFilter(f.id)}
                className={`px-3.5 py-1.5 rounded-full text-[13px] font-medium border transition-colors ${
                  campaignStatusFilter === f.id
                    ? 'bg-[#B01E23] text-white border-[#B01E23]'
                    : 'bg-white text-[#52525B] border-[#E4E4E7] hover:bg-[#FAFAFA]'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          {filteredCampaigns.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#D4D4D8] bg-white p-8 text-center">
              <p className="text-[16px] font-semibold text-[#18181B]">
                Nenhuma campanha encontrada neste filtro.
              </p>
              <p className="text-[14px] text-[#71717A] mt-1">
                Selecione uma ou mais lojas na aba &ldquo;Lojas &amp; Patrocínio&rdquo; para criar campanhas patrocinadas.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {filteredCampaigns.map((camp) => {
                const statusBadge =
                  camp.status === 'ativa'
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                    : camp.status === 'pausada'
                    ? 'bg-amber-50 text-amber-800 border-amber-200'
                    : 'bg-zinc-100 text-zinc-700 border-zinc-200';
                const payBadge =
                  camp.paymentStatus === 'pago'
                    ? 'bg-emerald-50 text-emerald-700'
                    : camp.paymentStatus === 'isento'
                    ? 'bg-sky-50 text-sky-700'
                    : 'bg-amber-50 text-amber-800';

                return (
                  <div
                    key={camp.id}
                    className="rounded-2xl border border-[#E4E4E7] bg-white p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                  >
                    <div className="flex items-start gap-3.5 min-w-0">
                      <div className="flex flex-col items-center gap-1 shrink-0">
                        <span className="w-10 h-10 rounded-xl bg-[#FFF1F2] text-[#B01E23] font-bold text-[15px] flex items-center justify-center">
                          #{camp.position}
                        </span>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => void handleShiftPosition(camp, -1)}
                            disabled={camp.position <= 1}
                            title="Subir posição"
                            className="p-1 rounded border border-[#E4E4E7] text-[#52525B] hover:bg-[#F4F4F5] disabled:opacity-40"
                          >
                            <ArrowUp size={13} />
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleShiftPosition(camp, 1)}
                            title="Descer posição"
                            className="p-1 rounded border border-[#E4E4E7] text-[#52525B] hover:bg-[#F4F4F5]"
                          >
                            <ArrowDown size={13} />
                          </button>
                        </div>
                      </div>

                      <div className="min-w-0 space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <h3 className="text-[16px] font-semibold text-[#111827]">
                            {camp.storeName}
                          </h3>
                          <span
                            className={`px-2.5 py-0.5 rounded-full text-[12px] font-medium border ${statusBadge}`}
                          >
                            {camp.status === 'ativa'
                              ? 'Ativa'
                              : camp.status === 'pausada'
                              ? 'Pausada'
                              : 'Encerrada'}
                          </span>
                          <span className="text-[13px] text-[#71717A]">
                            Prioridade: {camp.priority}
                          </span>
                        </div>

                        <div className="flex items-center gap-3 flex-wrap text-[13px] text-[#52525B]">
                          <span className="inline-flex items-center gap-1">
                            <Clock size={13} />
                            {formatDateBr(camp.startsAt)} até {formatDateBr(camp.endsAt)} ({camp.periodDays}d)
                          </span>
                          <span className="font-semibold text-[#111827]">
                            Valor: {formatBRL(camp.price)}
                          </span>
                          <span className={`px-2 py-0.5 rounded-full text-[12px] font-medium ${payBadge}`}>
                            {camp.paymentStatus === 'pago'
                              ? `Pago • ${formatBRL(camp.paymentAmount)}${camp.paymentMethod ? ` (${camp.paymentMethod})` : ''}`
                              : camp.paymentStatus === 'isento'
                              ? 'Isento'
                              : 'Pagamento pendente'}
                          </span>
                        </div>

                        {camp.notes && (
                          <p className="text-[13px] text-[#71717A]">{camp.notes}</p>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 flex-wrap shrink-0">
                      {camp.status !== 'ativa' && (
                        <button
                          type="button"
                          onClick={() => void handleQuickStatusChange(camp, 'ativa')}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[13px] font-medium"
                        >
                          <PlayCircle size={14} />
                          Ativar
                        </button>
                      )}
                      {camp.status === 'ativa' && (
                        <button
                          type="button"
                          onClick={() => void handleQuickStatusChange(camp, 'pausada')}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-900 text-[13px] font-medium"
                        >
                          <PauseCircle size={14} />
                          Pausar
                        </button>
                      )}
                      {camp.status !== 'encerrada' && (
                        <button
                          type="button"
                          onClick={() => void handleQuickStatusChange(camp, 'encerrada')}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[#E4E4E7] hover:bg-[#F4F4F5] text-[#3F3F46] text-[13px] font-medium"
                        >
                          <XCircle size={14} />
                          Encerrar
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => openEditCampaignModal(camp)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[#B01E23] text-[#B01E23] hover:bg-[#FFF1F2] text-[13px] font-medium"
                      >
                        <DollarSign size={14} />
                        Editar / Pagamento
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDeleteCampaign(camp)}
                        aria-label={`Excluir campanha de ${camp.storeName}`}
                        className="p-2 rounded-lg border border-[#E4E4E7] text-[#71717A] hover:text-red-600 hover:border-red-200"
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: TABELA DE PREÇOS POR POSIÇÃO E PERÍODO */}
      {subTab === 'precos' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-3">
            <p className="text-[14px] text-[#52525B]">
              Defina valores de referência por faixa de posição e período. Os valores são sugeridos automaticamente ao patrocinar lojas.
            </p>
            <button
              type="button"
              onClick={() => openTierEditor()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#B01E23] hover:bg-[#96191D] text-white text-[14px] font-medium shrink-0"
            >
              <Plus size={15} />
              Nova faixa de preço
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {pricing.map((tier) => (
              <div
                key={tier.id}
                className="rounded-2xl border border-[#E4E4E7] bg-white p-4 flex flex-col justify-between gap-3"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-[16px] font-semibold text-[#111827]">{tier.label}</h3>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[12px] font-medium ${
                        tier.active
                          ? 'bg-emerald-50 text-emerald-700'
                          : 'bg-zinc-100 text-zinc-600'
                      }`}
                    >
                      {tier.active ? 'Ativo' : 'Inativo'}
                    </span>
                  </div>
                  <p className="text-[13px] text-[#71717A] mt-1">
                    Posições #{tier.positionMin} até #{tier.positionMax} • {tier.periodDays} dias
                  </p>
                  <p className="text-[22px] font-bold text-[#B01E23] mt-2">
                    {formatBRL(tier.price)}
                  </p>
                </div>

                <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#F4F4F5]">
                  <button
                    type="button"
                    onClick={() => openTierEditor(tier)}
                    className="px-3 py-1.5 rounded-lg border border-[#E4E4E7] text-[13px] font-medium text-[#18181B] hover:bg-[#F4F4F5]"
                  >
                    Editar
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDeleteTier(tier)}
                    className="px-3 py-1.5 rounded-lg border border-red-200 text-[13px] font-medium text-red-600 hover:bg-red-50"
                  >
                    Excluir
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 4: HISTÓRICO DE ALTERAÇÕES (AUDITORIA) */}
      {subTab === 'historico' && (
        <div className="rounded-2xl border border-[#E4E4E7] bg-white overflow-hidden">
          {auditLogs.length === 0 ? (
            <div className="p-8 text-center text-[14px] text-[#71717A]">
              Nenhuma alteração registrada ainda em Destaques.
            </div>
          ) : (
            <div className="divide-y divide-[#F4F4F5]">
              {auditLogs.map((log) => (
                <div
                  key={log.id}
                  className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                >
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="px-2 py-0.5 rounded bg-[#F4F4F5] text-[#18181B] text-[12px] font-semibold">
                        {log.action}
                      </span>
                      <span className="text-[13px] font-medium text-[#52525B]">
                        {log.actorEmail} ({log.actorRole})
                      </span>
                    </div>
                    <p className="text-[14px] text-[#111827] mt-1">{log.details}</p>
                  </div>
                  <span className="text-[13px] text-[#71717A] whitespace-nowrap">
                    {formatDateTimeBr(log.createdAt)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* MODAL: CRIAR PATROCÍNIO (1 OU MÚLTIPLAS LOJAS) */}
      {createModalOpen && (
        <div className="fixed inset-0 z-[80] bg-black/55 flex items-center justify-center p-4">
          <form
            onSubmit={handleCreateCampaigns}
            className="w-full max-w-xl max-h-[92vh] overflow-y-auto rounded-2xl bg-white p-5 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-[20px] font-semibold text-[#111827]">
                  Configurar Patrocínio nos Destaques
                </h3>
                <p className="text-[13px] text-[#71717A]">
                  {selectedStoreIds.length}{' '}
                  {selectedStoreIds.length === 1 ? 'loja selecionada' : 'lojas selecionadas'} (sem alterar notas ou selos reais).
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCreateModalOpen(false)}
                className="p-1.5 rounded-lg hover:bg-[#F4F4F5]"
              >
                <X size={20} />
              </button>
            </div>

            {/* Lista de lojas selecionáveis */}
            <div>
              <label className="block text-[13px] font-medium text-[#3F3F46] mb-1.5">
                Lojas incluídas na campanha
              </label>
              <div className="max-h-32 overflow-y-auto rounded-xl border border-[#E4E4E7] p-2 flex flex-wrap gap-1.5">
                {stores.map((s) => {
                  const sel = selectedStoreIds.includes(s.id);
                  return (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => toggleStoreSelect(s.id)}
                      className={`px-2.5 py-1 rounded-lg text-[13px] font-medium border transition-colors ${
                        sel
                          ? 'bg-[#B01E23] text-white border-[#B01E23]'
                          : 'bg-[#FAFAFA] text-[#3F3F46] border-[#E4E4E7]'
                      }`}
                    >
                      {s.name}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[13px] font-medium text-[#3F3F46] mb-1">
                  Posição inicial
                </label>
                <input
                  type="number"
                  min={1}
                  max={100}
                  value={formPosition}
                  onChange={(e) => {
                    setFormPosition(e.target.value);
                    const sug = suggestPriceForPositionAndPeriod(
                      Number(e.target.value) || 1,
                      Number(formPeriodDays) || 7
                    );
                    if (sug !== null) setFormPrice(sug.toFixed(2));
                  }}
                  className="w-full px-3 py-2 rounded-xl border border-[#E4E4E7] text-[14px]"
                  required
                />
              </div>
              <div>
                <label className="block text-[13px] font-medium text-[#3F3F46] mb-1">
                  Prioridade (0–1000)
                </label>
                <input
                  type="number"
                  min={0}
                  max={1000}
                  value={formPriority}
                  onChange={(e) => setFormPriority(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[#E4E4E7] text-[14px]"
                  required
                />
              </div>
            </div>

            <div>
              <span className="block text-[13px] font-medium text-[#3F3F46] mb-1.5">
                Período rápido
              </span>
              <div className="flex items-center gap-2">
                {[7, 15, 30].map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => handleApplyPeriodShortcut(d)}
                    className={`px-3 py-1.5 rounded-lg text-[13px] font-medium border ${
                      Number(formPeriodDays) === d
                        ? 'bg-[#FFF1F2] border-[#B01E23] text-[#B01E23]'
                        : 'border-[#E4E4E7] text-[#52525B]'
                    }`}
                  >
                    {d} dias
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[13px] font-medium text-[#3F3F46] mb-1">
                  Início da campanha
                </label>
                <input
                  type="date"
                  value={formStartDate}
                  onChange={(e) => setFormStartDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[#E4E4E7] text-[14px]"
                  required
                />
              </div>
              <div>
                <label className="block text-[13px] font-medium text-[#3F3F46] mb-1">
                  Término da campanha
                </label>
                <input
                  type="date"
                  value={formEndDate}
                  onChange={(e) => setFormEndDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[#E4E4E7] text-[14px]"
                  required
                />
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[13px] font-medium text-[#3F3F46] mb-1">
                  Valor (R$)
                </label>
                <input
                  type="number"
                  step="0.01"
                  min={0}
                  value={formPrice}
                  onChange={(e) => setFormPrice(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[#E4E4E7] text-[14px]"
                  required
                />
              </div>
              <div>
                <label className="block text-[13px] font-medium text-[#3F3F46] mb-1">
                  Pagamento
                </label>
                <select
                  value={formPaymentStatus}
                  onChange={(e) => {
                    const next = e.target.value as HighlightPaymentStatus;
                    setFormPaymentStatus(next);
                    if (next === 'pago') setFormPaymentAmount(formPrice);
                    if (next === 'isento') setFormPaymentAmount('0');
                  }}
                  className="w-full px-3 py-2 rounded-xl border border-[#E4E4E7] text-[14px] bg-white"
                >
                  <option value="pendente">Pendente</option>
                  <option value="pago">Pago</option>
                  <option value="isento">Isento</option>
                </select>
              </div>
              <div className="col-span-2 sm:col-span-1">
                <label className="block text-[13px] font-medium text-[#3F3F46] mb-1">
                  Forma
                </label>
                <input
                  type="text"
                  value={formPaymentMethod}
                  onChange={(e) => setFormPaymentMethod(e.target.value)}
                  placeholder="Pix, Cartão..."
                  className="w-full px-3 py-2 rounded-xl border border-[#E4E4E7] text-[14px]"
                />
              </div>
            </div>

            {formPaymentStatus === 'pago' && (
              <div>
                <label className="block text-[13px] font-medium text-[#3F3F46] mb-1">
                  Valor pago registrado (R$)
                </label>
                <input
                  type="number"
                  step="0.01"
                  min={0}
                  value={formPaymentAmount}
                  onChange={(e) => setFormPaymentAmount(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[#E4E4E7] text-[14px]"
                />
              </div>
            )}

            <div>
              <label className="block text-[13px] font-medium text-[#3F3F46] mb-1">
                Observações internas
              </label>
              <textarea
                rows={2}
                value={formNotes}
                onChange={(e) => setFormNotes(e.target.value)}
                placeholder="Ex.: Pagamento confirmado via Pix, posição combinada..."
                className="w-full px-3 py-2 rounded-xl border border-[#E4E4E7] text-[14px]"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setCreateModalOpen(false)}
                className="px-4 py-2 rounded-xl border border-[#E4E4E7] text-[14px] font-medium text-[#52525B]"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={submitting || selectedStoreIds.length === 0}
                className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-[#B01E23] hover:bg-[#96191D] text-white text-[14px] font-medium disabled:opacity-50"
              >
                <CheckCircle2 size={16} />
                {submitting ? 'Salvando...' : 'Ativar patrocínio'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: EDITAR CAMPANHA E REGISTRAR PAGAMENTO */}
      {editingCampaign && (
        <div className="fixed inset-0 z-[80] bg-black/55 flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveEditCampaign}
            className="w-full max-w-lg max-h-[92vh] overflow-y-auto rounded-2xl bg-white p-5 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-[20px] font-semibold text-[#111827]">
                  Editar Campanha e Pagamento
                </h3>
                <p className="text-[13px] text-[#71717A]">{editingCampaign.storeName}</p>
              </div>
              <button
                type="button"
                onClick={() => setEditingCampaign(null)}
                className="p-1.5 rounded-lg hover:bg-[#F4F4F5]"
              >
                <X size={20} />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[13px] font-medium text-[#3F3F46] mb-1">
                  Posição
                </label>
                <input
                  type="number"
                  min={1}
                  max={100}
                  value={editPosition}
                  onChange={(e) => setEditPosition(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[#E4E4E7] text-[14px]"
                  required
                />
              </div>
              <div>
                <label className="block text-[13px] font-medium text-[#3F3F46] mb-1">
                  Prioridade
                </label>
                <input
                  type="number"
                  min={0}
                  max={1000}
                  value={editPriority}
                  onChange={(e) => setEditPriority(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[#E4E4E7] text-[14px]"
                  required
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[13px] font-medium text-[#3F3F46] mb-1">
                  Início
                </label>
                <input
                  type="date"
                  value={editStartDate}
                  onChange={(e) => setEditStartDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[#E4E4E7] text-[14px]"
                  required
                />
              </div>
              <div>
                <label className="block text-[13px] font-medium text-[#3F3F46] mb-1">
                  Término
                </label>
                <input
                  type="date"
                  value={editEndDate}
                  onChange={(e) => setEditEndDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[#E4E4E7] text-[14px]"
                  required
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[13px] font-medium text-[#3F3F46] mb-1">
                  Valor contratado (R$)
                </label>
                <input
                  type="number"
                  step="0.01"
                  min={0}
                  value={editPrice}
                  onChange={(e) => setEditPrice(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[#E4E4E7] text-[14px]"
                  required
                />
              </div>
              <div>
                <label className="block text-[13px] font-medium text-[#3F3F46] mb-1">
                  Status do pagamento
                </label>
                <select
                  value={editPaymentStatus}
                  onChange={(e) => {
                    const next = e.target.value as HighlightPaymentStatus;
                    setEditPaymentStatus(next);
                    if (next === 'pago' && Number(editPaymentAmount) === 0) {
                      setEditPaymentAmount(editPrice);
                    }
                  }}
                  className="w-full px-3 py-2 rounded-xl border border-[#E4E4E7] text-[14px] bg-white"
                >
                  <option value="pendente">Pendente</option>
                  <option value="pago">Pago</option>
                  <option value="isento">Isento</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[13px] font-medium text-[#3F3F46] mb-1">
                  Valor recebido (R$)
                </label>
                <input
                  type="number"
                  step="0.01"
                  min={0}
                  value={editPaymentAmount}
                  onChange={(e) => setEditPaymentAmount(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[#E4E4E7] text-[14px]"
                />
              </div>
              <div>
                <label className="block text-[13px] font-medium text-[#3F3F46] mb-1">
                  Meio de pagamento
                </label>
                <input
                  type="text"
                  value={editPaymentMethod}
                  onChange={(e) => setEditPaymentMethod(e.target.value)}
                  placeholder="Pix, Cartão, Transferência..."
                  className="w-full px-3 py-2 rounded-xl border border-[#E4E4E7] text-[14px]"
                />
              </div>
            </div>

            <div>
              <label className="block text-[13px] font-medium text-[#3F3F46] mb-1">
                Observações
              </label>
              <textarea
                rows={2}
                value={editNotes}
                onChange={(e) => setEditNotes(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-[#E4E4E7] text-[14px]"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingCampaign(null)}
                className="px-4 py-2 rounded-xl border border-[#E4E4E7] text-[14px] font-medium text-[#52525B]"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-5 py-2 rounded-xl bg-[#B01E23] hover:bg-[#96191D] text-white text-[14px] font-medium disabled:opacity-50"
              >
                {submitting ? 'Salvando...' : 'Salvar alterações'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: FAIXA DE PREÇO */}
      {tierModalOpen && (
        <div className="fixed inset-0 z-[80] bg-black/55 flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveTier}
            className="w-full max-w-md rounded-2xl bg-white p-5 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-[20px] font-semibold text-[#111827]">
                {editingTierId ? 'Editar faixa de preço' : 'Nova faixa de preço'}
              </h3>
              <button
                type="button"
                onClick={() => setTierModalOpen(false)}
                className="p-1.5 rounded-lg hover:bg-[#F4F4F5]"
              >
                <X size={20} />
              </button>
            </div>

            <div>
              <label className="block text-[13px] font-medium text-[#3F3F46] mb-1">
                Descrição da faixa
              </label>
              <input
                type="text"
                value={tierLabel}
                onChange={(e) => setTierLabel(e.target.value)}
                placeholder="Ex.: 1ª Posição • 15 dias"
                className="w-full px-3 py-2 rounded-xl border border-[#E4E4E7] text-[14px]"
                required
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[13px] font-medium text-[#3F3F46] mb-1">
                  Posição inicial
                </label>
                <input
                  type="number"
                  min={1}
                  max={100}
                  value={tierPosMin}
                  onChange={(e) => setTierPosMin(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[#E4E4E7] text-[14px]"
                  required
                />
              </div>
              <div>
                <label className="block text-[13px] font-medium text-[#3F3F46] mb-1">
                  Posição final
                </label>
                <input
                  type="number"
                  min={1}
                  max={100}
                  value={tierPosMax}
                  onChange={(e) => setTierPosMax(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[#E4E4E7] text-[14px]"
                  required
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[13px] font-medium text-[#3F3F46] mb-1">
                  Período (dias)
                </label>
                <input
                  type="number"
                  min={1}
                  max={365}
                  value={tierDays}
                  onChange={(e) => setTierDays(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[#E4E4E7] text-[14px]"
                  required
                />
              </div>
              <div>
                <label className="block text-[13px] font-medium text-[#3F3F46] mb-1">
                  Valor (R$)
                </label>
                <input
                  type="number"
                  step="0.01"
                  min={0}
                  value={tierPrice}
                  onChange={(e) => setTierPrice(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[#E4E4E7] text-[14px]"
                  required
                />
              </div>
            </div>

            <label className="flex items-center gap-2 text-[14px] text-[#3F3F46]">
              <input
                type="checkbox"
                checked={tierActive}
                onChange={(e) => setTierActive(e.target.checked)}
                className="w-4 h-4 accent-[#B01E23]"
              />
              Faixa ativa na tabela de sugestões
            </label>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setTierModalOpen(false)}
                className="px-4 py-2 rounded-xl border border-[#E4E4E7] text-[14px] font-medium text-[#52525B]"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-5 py-2 rounded-xl bg-[#B01E23] hover:bg-[#96191D] text-white text-[14px] font-medium disabled:opacity-50"
              >
                {submitting ? 'Salvando...' : 'Salvar preço'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
