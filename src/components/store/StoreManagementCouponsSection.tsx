import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Award,
  Check,
  CheckCircle2,
  Clock,
  Lock,
  Megaphone,
  Minus,
  RefreshCw,
  RotateCcw,
  Save,
  ShieldCheck,
  Sparkles,
  Star,
  Ticket,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  CouponPackageId,
  Store,
  StoreBadgesStatus,
  StoreCouponPurchase,
  StoreCouponWallet,
} from '../../types';
import { formatBRLCents, getInitials, getPlanLabel } from '../../utils/format';
import { StoreAvatar } from '../BrandUI';
import {
  fetchStoreManagementApi,
  generateCouponIdempotencyKey,
  OFFICIAL_COUPON_PACKAGES,
  purchaseStoreCouponsApi,
  updateStoreProfileApi,
} from '../../services/storeManagementApi';
import {
  mirrorStoreCouponPurchaseToFirestore,
  mirrorStoreProfileToFirestore,
  subscribeStoreCouponPurchasesFromFirestore,
  subscribeStoreCouponWalletFromFirestore,
} from '../../services/firestoreSync';
import { useKora } from '../../context/KoraContext';

interface StoreManagementCouponsSectionProps {
  store: Store;
  authToken?: string | null;
  onFeedback: (message: string) => void;
}

type PaymentMethodOption = 'Pix' | 'Cartão de Crédito' | 'Saldo ZUNET';

const PAYMENT_METHODS: PaymentMethodOption[] = ['Pix', 'Cartão de Crédito', 'Saldo ZUNET'];

function formatDateTimeBR(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatPurchaseBreakdown(p: StoreCouponPurchase): string {
  const parts: string[] = [];
  if (p.qty1 > 0) parts.push(`${p.qty1}× 1 cupom`);
  if (p.qty2 > 0) parts.push(`${p.qty2}× 2 cupons`);
  if (p.qty3 > 0) parts.push(`${p.qty3}× 3 cupons`);
  return parts.join(' • ') || `${p.totalCoupons} cupom(ns)`;
}

function computeLocalBadgesFallback(store: Store): StoreBadgesStatus {
  const createdMs = new Date(store.createdAt).getTime();
  const nowMs = Date.now();
  const daysSinceCreated = Number.isFinite(createdMs)
    ? Math.max(0, Math.floor((nowMs - createdMs) / (24 * 60 * 60 * 1000)))
    : 999;
  const isNew =
    Number.isFinite(createdMs) &&
    nowMs - createdMs >= 0 &&
    nowMs - createdMs < 30 * 24 * 60 * 60 * 1000;
  const topRated = typeof store.rating === 'number' && store.rating >= 4.8;

  return {
    topRated,
    topRatedRating: typeof store.rating === 'number' ? store.rating : null,
    isNew,
    daysSinceCreated,
    sponsored: false,
    activeCampaign: null,
  };
}

export function StoreManagementCouponsSection({
  store,
  authToken,
  onFeedback,
}: StoreManagementCouponsSectionProps) {
  const { updateStoreProfile, updateStoreLogo, toggleStoreOpen } = useKora();

  // Authoritative server / Firestore state
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [badges, setBadges] = useState<StoreBadgesStatus>(() => computeLocalBadgesFallback(store));
  const [wallet, setWallet] = useState<StoreCouponWallet>({
    storeId: store.id,
    balance: 0,
    totalPurchased: 0,
    totalSpent: 0,
    updatedAt: new Date().toISOString(),
  });
  const [purchases, setPurchases] = useState<StoreCouponPurchase[]>([]);

  // Store update form state
  const [name, setName] = useState(store.name);
  const [whatsapp, setWhatsapp] = useState(store.whatsapp || '');
  const [address, setAddress] = useState(store.address || '');
  const [neighborhood, setNeighborhood] = useState(store.neighborhood || '');
  const [categoryLabel, setCategoryLabel] = useState(store.categoryLabel || '');
  const [etaText, setEtaText] = useState(store.etaText || '30–45 min');
  const [freeDelivery, setFreeDelivery] = useState(Boolean(store.freeDelivery));
  const [isOpen, setIsOpen] = useState(Boolean(store.isOpen));
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [logoPreviewUrl, setLogoPreviewUrl] = useState<string | null>(null);
  const [removeLogo, setRemoveLogo] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);
  const logoInputRef = useRef<HTMLInputElement | null>(null);

  // Coupon packages multi-selection state
  const [selection, setSelection] = useState<Record<CouponPackageId, number>>({
    pack_1: 0,
    pack_2: 0,
    pack_3: 0,
  });
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethodOption>('Pix');
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [purchasing, setPurchasing] = useState(false);
  const [purchaseError, setPurchaseError] = useState<string | null>(null);
  const [lastReceipt, setLastReceipt] = useState<StoreCouponPurchase | null>(null);

  // Idempotency & double-click lock refs
  const purchaseInFlightRef = useRef(false);
  const idempotencyKeyRef = useRef<string>(generateCouponIdempotencyKey(store.id));

  // Keep form synchronized when switching store
  useEffect(() => {
    setName(store.name);
    setWhatsapp(store.whatsapp || '');
    setAddress(store.address || '');
    setNeighborhood(store.neighborhood || '');
    setCategoryLabel(store.categoryLabel || '');
    setEtaText(store.etaText || '30–45 min');
    setFreeDelivery(Boolean(store.freeDelivery));
    setIsOpen(Boolean(store.isOpen));
    setLogoFile(null);
    setLogoPreviewUrl(null);
    setRemoveLogo(false);
    idempotencyKeyRef.current = generateCouponIdempotencyKey(store.id);
  }, [store.id]);

  // Clean up object URL for logo preview
  useEffect(() => {
    return () => {
      if (logoPreviewUrl && logoPreviewUrl.startsWith('blob:')) {
        URL.revokeObjectURL(logoPreviewUrl);
      }
    };
  }, [logoPreviewUrl]);

  const loadSnapshot = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      setLoadError(null);
      try {
        const snapshot = await fetchStoreManagementApi(store.id, authToken, {
          rating: store.rating,
          createdAt: store.createdAt,
        });
        setBadges(snapshot.badges);
        setWallet(snapshot.wallet);
        setPurchases(snapshot.purchases);

        if (snapshot.store.name) {
          setName(snapshot.store.name);
          setWhatsapp(snapshot.store.whatsapp || store.whatsapp || '');
          setAddress(snapshot.store.address || store.address || '');
          setNeighborhood(snapshot.store.neighborhood || store.neighborhood || '');
          setCategoryLabel(snapshot.store.categoryLabel || store.categoryLabel || '');
          setEtaText(snapshot.store.etaText || store.etaText || '30–45 min');
          setFreeDelivery(Boolean(snapshot.store.freeDelivery));
          setIsOpen(Boolean(snapshot.store.isOpen));
        }
      } catch (err) {
        setLoadError(
          err instanceof Error
            ? err.message
            : 'Não foi possível carregar os dados atualizados da loja.'
        );
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [store.id, store.rating, store.createdAt, store.whatsapp, store.address, store.neighborhood, store.categoryLabel, store.etaText, authToken]
  );

  useEffect(() => {
    void loadSnapshot(false);
  }, [loadSnapshot]);

  // Real-time Firestore subscriptions (supplements server snapshot when Firebase Auth is active)
  useEffect(() => {
    const unsubWallet = subscribeStoreCouponWalletFromFirestore(store.id, (fsWallet) => {
      if (fsWallet) {
        setWallet((prev) =>
          fsWallet.totalPurchased >= prev.totalPurchased ? fsWallet : prev
        );
      }
    });
    const unsubPurchases = subscribeStoreCouponPurchasesFromFirestore(store.id, (fsList) => {
      if (fsList.length > 0) {
        setPurchases((prev) => {
          const map = new Map<string, StoreCouponPurchase>();
          for (const item of prev) map.set(item.id, item);
          for (const item of fsList) {
            if (!map.has(item.id)) map.set(item.id, item);
          }
          return Array.from(map.values()).sort(
            (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
          );
        });
      }
    });
    return () => {
      unsubWallet();
      unsubPurchases();
    };
  }, [store.id]);

  // Computed coupon totals (UI preview — server recomputes authoritatively on POST)
  const couponSummary = useMemo(() => {
    let totalPackages = 0;
    let totalCoupons = 0;
    let totalPrice = 0;
    let totalSavings = 0;
    const selectedLines: Array<{
      id: CouponPackageId;
      label: string;
      qty: number;
      coupons: number;
      subtotal: number;
      savings: number;
    }> = [];

    for (const pkg of OFFICIAL_COUPON_PACKAGES) {
      const qty = selection[pkg.id] || 0;
      if (qty > 0) {
        totalPackages += qty;
        totalCoupons += qty * pkg.coupons;
        totalPrice += qty * pkg.price;
        totalSavings += qty * pkg.savings;
        selectedLines.push({
          id: pkg.id,
          label: pkg.label,
          qty,
          coupons: qty * pkg.coupons,
          subtotal: qty * pkg.price,
          savings: qty * pkg.savings,
        });
      }
    }

    return {
      totalPackages,
      totalCoupons,
      totalPrice,
      totalSavings,
      selectedLines,
    };
  }, [selection]);

  // Rotate idempotency key whenever selection changes (never during an in-flight submit)
  const mutateSelection = (updater: (prev: Record<CouponPackageId, number>) => Record<CouponPackageId, number>) => {
    if (purchasing || purchaseInFlightRef.current) return;
    setPurchaseError(null);
    setLastReceipt(null);
    setSelection((prev) => {
      const next = updater(prev);
      idempotencyKeyRef.current = generateCouponIdempotencyKey(store.id);
      return next;
    });
  };

  const handleAddPackage = (pkgId: CouponPackageId) => {
    mutateSelection((prev) => {
      const currentTotal = prev.pack_1 + prev.pack_2 + prev.pack_3;
      if (currentTotal >= 50) {
        onFeedback('Limite máximo de 50 pacotes por compra.');
        return prev;
      }
      return {
        ...prev,
        [pkgId]: (prev[pkgId] || 0) + 1,
      };
    });
  };

  const handleDecrementPackage = (pkgId: CouponPackageId, e: React.MouseEvent) => {
    e.stopPropagation();
    mutateSelection((prev) => ({
      ...prev,
      [pkgId]: Math.max(0, (prev[pkgId] || 0) - 1),
    }));
  };

  const handleClearSelection = () => {
    mutateSelection(() => ({ pack_1: 0, pack_2: 0, pack_3: 0 }));
    setConfirmOpen(false);
  };

  const handleConfirmPurchase = async () => {
    if (purchaseInFlightRef.current || purchasing) return;
    if (couponSummary.totalPackages < 1) {
      setPurchaseError('Selecione ao menos um pacote de cupons antes de confirmar.');
      return;
    }

    purchaseInFlightRef.current = true;
    setPurchasing(true);
    setPurchaseError(null);

    try {
      const key = idempotencyKeyRef.current || generateCouponIdempotencyKey(store.id);
      idempotencyKeyRef.current = key;

      const res = await purchaseStoreCouponsApi(
        store.id,
        {
          items: {
            pack_1: selection.pack_1,
            pack_2: selection.pack_2,
            pack_3: selection.pack_3,
          },
          idempotencyKey: key,
          paymentMethod,
        },
        authToken
      );

      setWallet(res.wallet);
      setPurchases(res.purchases);
      setLastReceipt(res.purchase);
      setConfirmOpen(false);
      setSelection({ pack_1: 0, pack_2: 0, pack_3: 0 });
      idempotencyKeyRef.current = generateCouponIdempotencyKey(store.id);

      // Mirror verified purchase & wallet to Firestore
      void mirrorStoreCouponPurchaseToFirestore(store.id, res.purchase, res.wallet);

      onFeedback(
        res.duplicate
          ? 'Compra já confirmada anteriormente — nenhuma cobrança duplicada foi feita.'
          : `Compra confirmada! +${res.purchase.totalCoupons} cupom(ns) adicionados ao saldo.`
      );
    } catch (err) {
      setPurchaseError(
        err instanceof Error ? err.message : 'Não foi possível concluir a compra dos cupons.'
      );
    } finally {
      purchaseInFlightRef.current = false;
      setPurchasing(false);
    }
  };

  const handleLogoFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setProfileError('Selecione uma imagem válida (PNG, JPG ou WebP).');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setProfileError('A imagem da logo deve ter no máximo 5 MB.');
      return;
    }
    if (logoPreviewUrl && logoPreviewUrl.startsWith('blob:')) {
      URL.revokeObjectURL(logoPreviewUrl);
    }
    setProfileError(null);
    setLogoFile(file);
    setRemoveLogo(false);
    setLogoPreviewUrl(URL.createObjectURL(file));
  };

  const handleSaveStoreProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingProfile) return;

    const trimmedName = name.trim();
    if (trimmedName.length < 2) {
      setProfileError('Informe o nome comercial da loja (mínimo 2 caracteres).');
      return;
    }

    setSavingProfile(true);
    setProfileError(null);

    try {
      const res = await updateStoreProfileApi(
        store.id,
        {
          name: trimmedName,
          whatsapp: whatsapp.trim(),
          address: address.trim(),
          neighborhood: neighborhood.trim() || 'Centro',
          categoryLabel: categoryLabel.trim() || 'Smartphones e Assistência',
          etaText: etaText.trim() || '30–45 min',
          freeDelivery,
          isOpen,
          logoFile,
          removeLogo,
        },
        authToken
      );

      // Update live context so Destaques carousel, header and storefront refresh automatically
      updateStoreProfile(store.id, {
        name: res.store.name,
        whatsapp: res.store.whatsapp,
        address: res.store.address,
        neighborhood: res.store.neighborhood,
        categoryLabel: res.store.categoryLabel,
        etaText: res.store.etaText,
        freeDelivery: res.store.freeDelivery,
      });
      updateStoreLogo(store.id, res.store.logoUrl);
      if (store.status === 'ativa' && res.store.isOpen !== store.isOpen) {
        toggleStoreOpen(store.id);
      }

      // Mirror allowed profile fields to Firestore
      void mirrorStoreProfileToFirestore(store.id, {
        name: res.store.name,
        initials: getInitials(res.store.name),
        neighborhood: res.store.neighborhood,
        categoryLabel: res.store.categoryLabel,
        isOpen: res.store.isOpen,
        freeDelivery: res.store.freeDelivery,
        etaText: res.store.etaText,
        logoUrl: res.store.logoUrl,
      });

      setLogoFile(null);
      if (logoPreviewUrl && logoPreviewUrl.startsWith('blob:')) {
        URL.revokeObjectURL(logoPreviewUrl);
      }
      setLogoPreviewUrl(null);
      setRemoveLogo(false);
      if (logoInputRef.current) logoInputRef.current.value = '';

      // Re-fetch authoritative management snapshot
      await loadSnapshot(true);
      onFeedback('Informações da loja atualizadas com sucesso!');
    } catch (err) {
      setProfileError(
        err instanceof Error ? err.message : 'Não foi possível atualizar os dados da loja.'
      );
    } finally {
      setSavingProfile(false);
    }
  };

  const previewStoreForAvatar: Store = useMemo(
    () => ({
      ...store,
      name: name.trim() || store.name,
      initials: getInitials(name.trim() || store.name),
      logoUrl: removeLogo ? undefined : logoPreviewUrl || store.logoUrl,
    }),
    [store, name, removeLogo, logoPreviewUrl]
  );

  const activeBadgesCount =
    (badges.topRated ? 1 : 0) + (badges.isNew ? 1 : 0) + (badges.sponsored ? 1 : 0);

  return (
    <div className="space-y-4">
      {/* ===================== RESUMO ATUAL DA LOJA ===================== */}
      <section
        aria-label="Resumo atual da loja"
        className="bg-white rounded-[16px] border border-[#E3E4E8] p-4 space-y-3"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <StoreAvatar store={previewStoreForAvatar} size="md" />
            <div className="min-w-0">
              <div className="text-[12px] font-semibold uppercase tracking-wide text-[#5F6368]">
                Atualização da loja
              </div>
              <h2 className="text-[17px] font-bold text-[#16181D] truncate leading-tight">
                {store.name}
              </h2>
              <div className="text-[13px] text-[#5F6368] truncate">
                {store.neighborhood} · {store.city} · Plano {getPlanLabel(store.plan)}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => void loadSnapshot(false)}
            disabled={loading}
            aria-label="Atualizar informações"
            className="h-[36px] w-[36px] rounded-[10px] border border-[#E3E4E8] bg-white hover:bg-[#F7F8FA] text-[#16181D] flex items-center justify-center shrink-0 disabled:opacity-50"
          >
            <RefreshCw size={15} className={loading ? 'animate-spin' : ''} />
          </button>
        </div>

        {loadError && (
          <div className="rounded-[12px] bg-[#FEF2F2] border border-[#FECACA] px-3 py-2 text-[13px] text-[#991B1B]">
            {loadError}
          </div>
        )}

        {/* Indicadores rápidos: Cupons disponíveis + Selos ativos */}
        <div className="grid grid-cols-2 gap-2.5">
          <div className="rounded-[14px] bg-[#16181D] text-white p-3">
            <div className="flex items-center gap-1.5 text-[12px] font-medium text-white/75">
              <Ticket size={14} />
              <span>Cupons disponíveis</span>
            </div>
            <div className="text-[24px] font-bold tabular-nums leading-tight mt-1">
              {wallet.balance}
            </div>
            <div className="text-[12px] text-white/70 mt-0.5 tabular-nums">
              {wallet.totalPurchased} comprado(s) no total
            </div>
          </div>

          <div className="rounded-[14px] bg-[#F7F8FA] border border-[#ECEDF0] p-3">
            <div className="flex items-center gap-1.5 text-[12px] font-medium text-[#5F6368]">
              <Award size={14} className="text-[#B01E23]" />
              <span>Selos ativos</span>
            </div>
            <div className="text-[24px] font-bold text-[#16181D] tabular-nums leading-tight mt-1">
              {activeBadgesCount} / 3
            </div>
            <div className="text-[12px] text-[#5F6368] mt-0.5 truncate">
              Exibidos nos Destaques
            </div>
          </div>
        </div>
      </section>

      {/* ===================== 1. PACOTES DE CUPONS ===================== */}
      <section
        aria-label="Pacotes de cupons"
        className="bg-white rounded-[16px] border border-[#E3E4E8] p-4 space-y-3.5"
      >
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="flex items-center gap-2">
              <span className="w-7 h-7 rounded-[9px] bg-[#FDF2F3] text-[#B01E23] flex items-center justify-center shrink-0">
                <Ticket size={16} />
              </span>
              <h3 className="text-[16px] font-bold text-[#16181D]">Pacotes de cupons</h3>
            </div>
            <p className="text-[13px] text-[#5F6368] mt-1">
              Toque em um pacote para adicionar à seleção. Toque novamente para somar mais unidades.
            </p>
          </div>
          {couponSummary.totalPackages > 0 && (
            <button
              type="button"
              onClick={handleClearSelection}
              disabled={purchasing}
              className="h-[34px] px-3 rounded-[10px] border border-[#E3E4E8] bg-white hover:bg-[#F7F8FA] text-[#5F6368] text-[13px] font-semibold inline-flex items-center gap-1.5 shrink-0 disabled:opacity-50"
            >
              <RotateCcw size={13} />
              <span>Limpar</span>
            </button>
          )}
        </div>

        {/* 3 Opções Selecionáveis */}
        <div className="space-y-2.5">
          {OFFICIAL_COUPON_PACKAGES.map((pkg) => {
            const qty = selection[pkg.id] || 0;
            const selected = qty > 0;
            return (
              <div
                key={pkg.id}
                role="button"
                tabIndex={0}
                onClick={() => handleAddPackage(pkg.id)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    handleAddPackage(pkg.id);
                  }
                }}
                aria-pressed={selected}
                className={`w-full text-left rounded-[14px] p-3.5 border transition-all cursor-pointer select-none ${
                  selected
                    ? 'border-[#B01E23] bg-[#FFF8F8] ring-1 ring-[#B01E23]/20'
                    : 'border-[#E3E4E8] bg-white hover:border-[#C9CCD4] active:scale-[0.99]'
                }`}
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-[16px] font-bold text-[#16181D]">{pkg.label}</span>
                      {pkg.savings > 0 && (
                        <span className="px-2 py-0.5 rounded-[6px] bg-[#EAF8EE] text-[#17692F] text-[12px] font-semibold">
                          Economia de {formatBRLCents(pkg.savings)}
                        </span>
                      )}
                    </div>
                    <div className="text-[13px] text-[#5F6368] mt-0.5">
                      {formatBRLCents(pkg.unitPrice)} cada.
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    <div className="text-[18px] font-bold text-[#16181D] tabular-nums">
                      {formatBRLCents(pkg.price)}
                    </div>
                    <div className="text-[12px] font-medium text-[#B01E23]">
                      {selected ? 'Toque para +1' : 'Toque para selecionar'}
                    </div>
                  </div>
                </div>

                {selected && (
                  <div className="mt-2.5 pt-2.5 border-t border-[#F2D6D8] flex items-center justify-between gap-2">
                    <div className="text-[13px] font-semibold text-[#16181D] tabular-nums">
                      Selecionado: {qty} pacote{qty > 1 ? 's' : ''} ({qty * pkg.coupons}{' '}
                      {qty * pkg.coupons === 1 ? 'cupom' : 'cupons'})
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={(e) => handleDecrementPackage(pkg.id, e)}
                        disabled={purchasing}
                        aria-label={`Remover um pacote de ${pkg.label}`}
                        className="w-[30px] h-[30px] rounded-[8px] border border-[#E3E4E8] bg-white text-[#16181D] flex items-center justify-center hover:bg-[#F7F8FA]"
                      >
                        <Minus size={14} />
                      </button>
                      <span className="min-w-[24px] text-center text-[14px] font-bold text-[#B01E23] tabular-nums">
                        {qty}
                      </span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleAddPackage(pkg.id);
                        }}
                        disabled={purchasing}
                        aria-label={`Adicionar mais um pacote de ${pkg.label}`}
                        className="w-[30px] h-[30px] rounded-[8px] bg-[#B01E23] text-white flex items-center justify-center hover:bg-[#991B1B]"
                      >
                        +
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Painel dinâmico de seleção + totais */}
        <div className="rounded-[14px] bg-[#F7F8FA] border border-[#E3E4E8] p-3.5 space-y-2.5">
          <div className="flex items-center justify-between text-[14px]">
            <span className="text-[#5F6368] font-medium">Quantidade total de cupons</span>
            <span className="font-bold text-[#16181D] tabular-nums">
              {couponSummary.totalCoupons}{' '}
              {couponSummary.totalCoupons === 1 ? 'cupom' : 'cupons'}
            </span>
          </div>

          <div className="flex items-center justify-between text-[14px]">
            <span className="text-[#5F6368] font-medium">Economia total</span>
            <span className="font-bold text-[#17692F] tabular-nums">
              {formatBRLCents(couponSummary.totalSavings)}
            </span>
          </div>

          <div className="pt-2 border-t border-[#E3E4E8] flex items-center justify-between">
            <span className="text-[15px] font-semibold text-[#16181D]">Valor total</span>
            <span className="text-[20px] font-bold text-[#16181D] tabular-nums">
              {formatBRLCents(couponSummary.totalPrice)}
            </span>
          </div>

          <div className="flex gap-2 pt-1">
            <button
              type="button"
              onClick={handleClearSelection}
              disabled={couponSummary.totalPackages === 0 || purchasing}
              className="h-[44px] px-4 rounded-[12px] border border-[#D5D8DF] bg-white text-[#16181D] text-[14px] font-semibold disabled:opacity-45"
            >
              Limpar
            </button>
            <button
              type="button"
              onClick={() => {
                setPurchaseError(null);
                setConfirmOpen(true);
              }}
              disabled={couponSummary.totalPackages === 0 || purchasing}
              className="flex-1 h-[44px] px-4 rounded-[12px] bg-[var(--brand)] text-white text-[14px] font-semibold disabled:opacity-45 flex items-center justify-center gap-1.5"
            >
              <Ticket size={16} />
              <span>Revisar e comprar</span>
            </button>
          </div>
        </div>

        {lastReceipt && (
          <div className="rounded-[14px] bg-[#EAF8EE] border border-[#BFE3CB] p-3 flex items-start gap-2.5">
            <CheckCircle2 size={18} className="text-[#17692F] shrink-0 mt-0.5" />
            <div className="text-[13px] text-[#14532D]">
              <div className="font-bold">
                Compra #{lastReceipt.id} confirmada (+{lastReceipt.totalCoupons} cupons)
              </div>
              <div>
                Total pago: {formatBRLCents(lastReceipt.totalPrice)}
                {lastReceipt.totalSavings > 0
                  ? ` · Economia: ${formatBRLCents(lastReceipt.totalSavings)}`
                  : ''}{' '}
                · {lastReceipt.paymentMethod}
              </div>
            </div>
          </div>
        )}
      </section>

      {/* ===================== 2. SELOS DA LOJA (SOMENTE LEITURA) ===================== */}
      <section
        aria-label="Selos"
        className="bg-white rounded-[16px] border border-[#E3E4E8] p-4 space-y-3"
      >
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="flex items-center gap-2">
              <span className="w-7 h-7 rounded-[9px] bg-[#FEF3C7] text-[#B45309] flex items-center justify-center shrink-0">
                <Award size={16} />
              </span>
              <h3 className="text-[16px] font-bold text-[#16181D]">Selos</h3>
            </div>
            <p className="text-[13px] text-[#5F6368] mt-1">
              Selos atribuídos automaticamente e exibidos no círculo da sua loja no carrossel Destaques.
            </p>
          </div>
          <span className="inline-flex items-center gap-1 px-2 py-1 rounded-[8px] bg-[#F4F5F7] text-[#5F6368] text-[11px] font-semibold shrink-0">
            <Lock size={11} /> Automático
          </span>
        </div>

        <div className="space-y-2.5">
          {/* Selo 1: Bem avaliada */}
          <div className="rounded-[13px] border border-[#ECEDF0] bg-[#FAFAFB] p-3 flex items-start justify-between gap-3">
            <div className="flex items-start gap-2.5 min-w-0">
              <span className="w-8 h-8 rounded-full bg-[#FEF3C7] text-[#D97706] flex items-center justify-center shrink-0">
                <Star size={16} className="fill-[#F59E0B] text-[#D97706]" />
              </span>
              <div className="min-w-0">
                <div className="text-[14px] font-bold text-[#16181D]">⭐ Bem avaliada</div>
                <div className="text-[13px] text-[#5F6368]">
                  Concedido automaticamente para lojas com nota igual ou superior a 4,8.
                </div>
                <div className="text-[12px] font-medium text-[#5F6368] mt-0.5">
                  Nota atual:{' '}
                  {badges.topRatedRating !== null
                    ? badges.topRatedRating.toFixed(1).replace('.', ',')
                    : 'Sem avaliações suficientes'}
                </div>
              </div>
            </div>
            <span
              className={`px-2.5 py-1 rounded-full text-[12px] font-semibold shrink-0 ${
                badges.topRated
                  ? 'bg-[#EAF8EE] text-[#17692F]'
                  : 'bg-[#ECEEF2] text-[#5F6368]'
              }`}
            >
              {badges.topRated ? 'Ativo' : 'Inativo'}
            </span>
          </div>

          {/* Selo 2: Novo */}
          <div className="rounded-[13px] border border-[#ECEDF0] bg-[#FAFAFB] p-3 flex items-start justify-between gap-3">
            <div className="flex items-start gap-2.5 min-w-0">
              <span className="w-8 h-8 rounded-full bg-[#DCFCE7] text-[#15803D] flex items-center justify-center shrink-0">
                <Sparkles size={16} />
              </span>
              <div className="min-w-0">
                <div className="text-[14px] font-bold text-[#16181D]">Novo</div>
                <div className="text-[13px] text-[#5F6368]">
                  Exibido automaticamente para lojas cadastradas há menos de 30 dias.
                </div>
                <div className="text-[12px] font-medium text-[#5F6368] mt-0.5">
                  Tempo de cadastro: {badges.daysSinceCreated} dia(s)
                </div>
              </div>
            </div>
            <span
              className={`px-2.5 py-1 rounded-full text-[12px] font-semibold shrink-0 ${
                badges.isNew
                  ? 'bg-[#EAF8EE] text-[#17692F]'
                  : 'bg-[#ECEEF2] text-[#5F6368]'
              }`}
            >
              {badges.isNew ? 'Ativo' : 'Inativo'}
            </span>
          </div>

          {/* Selo 3: Patrocinado */}
          <div className="rounded-[13px] border border-[#ECEDF0] bg-[#FAFAFB] p-3 flex items-start justify-between gap-3">
            <div className="flex items-start gap-2.5 min-w-0">
              <span className="w-8 h-8 rounded-full bg-[#FEE2E2] text-[#B01E23] flex items-center justify-center shrink-0">
                <Megaphone size={16} />
              </span>
              <div className="min-w-0">
                <div className="text-[14px] font-bold text-[#16181D]">Patrocinado</div>
                <div className="text-[13px] text-[#5F6368]">
                  Ativo somente com campanha vigente e autorizada pelo Admin Master.
                </div>
                {badges.activeCampaign ? (
                  <div className="text-[12px] font-medium text-[#B01E23] mt-0.5">
                    Posição #{badges.activeCampaign.position} · até{' '}
                    {formatDateTimeBR(badges.activeCampaign.endsAt)}
                  </div>
                ) : (
                  <div className="text-[12px] font-medium text-[#5F6368] mt-0.5">
                    Nenhuma campanha patrocinada ativa no momento
                  </div>
                )}
              </div>
            </div>
            <span
              className={`px-2.5 py-1 rounded-full text-[12px] font-semibold shrink-0 ${
                badges.sponsored
                  ? 'bg-[#FEE2E2] text-[#B01E23]'
                  : 'bg-[#ECEEF2] text-[#5F6368]'
              }`}
            >
              {badges.sponsored ? 'Ativo' : 'Inativo'}
            </span>
          </div>
        </div>

        <div className="rounded-[11px] bg-[#F7F8FA] border border-[#ECEDF0] px-3 py-2 text-[12px] text-[#5F6368] flex items-center gap-2">
          <ShieldCheck size={14} className="text-[#5F6368] shrink-0" />
          <span>
            Por segurança, os selos não podem ser ativados ou alterados manualmente pela loja.
          </span>
        </div>
      </section>

      {/* ===================== 3. ATUALIZAÇÃO DE DADOS E LOGO DA LOJA ===================== */}
      <section
        aria-label="Atualizar dados da loja"
        className="bg-white rounded-[16px] border border-[#E3E4E8] p-4 space-y-3.5"
      >
        <div>
          <h3 className="text-[16px] font-bold text-[#16181D]">Dados comerciais e logo</h3>
          <p className="text-[13px] text-[#5F6368] mt-0.5">
            Atualize a logo e as informações exibidas aos clientes no app ZUNET.
          </p>
        </div>

        <form onSubmit={handleSaveStoreProfile} className="space-y-3">
          {/* Logo upload */}
          <div className="rounded-[14px] bg-[#F7F8FA] border border-[#ECEDF0] p-3 flex items-center gap-3">
            <StoreAvatar store={previewStoreForAvatar} size="md" />
            <div className="flex-1 min-w-0 space-y-2">
              <div className="text-[13px] font-semibold text-[#16181D]">Logo da loja</div>
              <div className="flex flex-wrap gap-2">
                <label className="h-[36px] px-3 rounded-[10px] bg-[#16181D] text-white text-[13px] font-medium inline-flex items-center gap-1.5 cursor-pointer">
                  <Upload size={14} />
                  <span>{previewStoreForAvatar.logoUrl ? 'Trocar logo' : 'Enviar logo'}</span>
                  <input
                    ref={logoInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={handleLogoFileChange}
                    className="hidden"
                  />
                </label>
                {previewStoreForAvatar.logoUrl && (
                  <button
                    type="button"
                    onClick={() => {
                      if (logoPreviewUrl && logoPreviewUrl.startsWith('blob:')) {
                        URL.revokeObjectURL(logoPreviewUrl);
                      }
                      setLogoFile(null);
                      setLogoPreviewUrl(null);
                      setRemoveLogo(true);
                      if (logoInputRef.current) logoInputRef.current.value = '';
                    }}
                    className="h-[36px] px-3 rounded-[10px] border border-[#E3E4E8] bg-white text-[#5F6368] text-[13px] font-medium inline-flex items-center gap-1"
                  >
                    <Trash2 size={13} />
                    <span>Remover</span>
                  </button>
                )}
              </div>
            </div>
          </div>

          <label className="block">
            <span className="text-[13px] font-semibold text-[#5F6368]">Nome comercial da loja</span>
            <input
              type="text"
              required
              maxLength={120}
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full h-[42px] mt-1 px-3 rounded-[10px] border border-[#D5D8DF] bg-white text-[14px] text-[#16181D]"
            />
          </label>

          <div className="grid grid-cols-2 gap-2.5">
            <label className="block">
              <span className="text-[13px] font-semibold text-[#5F6368]">WhatsApp</span>
              <input
                type="text"
                maxLength={32}
                value={whatsapp}
                onChange={(e) => setWhatsapp(e.target.value)}
                placeholder="(99) 99999-9999"
                className="w-full h-[42px] mt-1 px-3 rounded-[10px] border border-[#D5D8DF] bg-white text-[14px] text-[#16181D]"
              />
            </label>
            <label className="block">
              <span className="text-[13px] font-semibold text-[#5F6368]">Prazo médio</span>
              <input
                type="text"
                maxLength={40}
                value={etaText}
                onChange={(e) => setEtaText(e.target.value)}
                placeholder="30–45 min"
                className="w-full h-[42px] mt-1 px-3 rounded-[10px] border border-[#D5D8DF] bg-white text-[14px] text-[#16181D]"
              />
            </label>
          </div>

          <label className="block">
            <span className="text-[13px] font-semibold text-[#5F6368]">Endereço comercial</span>
            <input
              type="text"
              maxLength={180}
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              className="w-full h-[42px] mt-1 px-3 rounded-[10px] border border-[#D5D8DF] bg-white text-[14px] text-[#16181D]"
            />
          </label>

          <div className="grid grid-cols-2 gap-2.5">
            <label className="block">
              <span className="text-[13px] font-semibold text-[#5F6368]">Bairro</span>
              <input
                type="text"
                maxLength={80}
                value={neighborhood}
                onChange={(e) => setNeighborhood(e.target.value)}
                className="w-full h-[42px] mt-1 px-3 rounded-[10px] border border-[#D5D8DF] bg-white text-[14px] text-[#16181D]"
              />
            </label>
            <label className="block">
              <span className="text-[13px] font-semibold text-[#5F6368]">Especialidade</span>
              <input
                type="text"
                maxLength={80}
                value={categoryLabel}
                onChange={(e) => setCategoryLabel(e.target.value)}
                className="w-full h-[42px] mt-1 px-3 rounded-[10px] border border-[#D5D8DF] bg-white text-[14px] text-[#16181D]"
              />
            </label>
          </div>

          <div className="space-y-2 pt-1">
            <label className="flex items-center gap-2.5 text-[14px] font-medium text-[#16181D] cursor-pointer">
              <input
                type="checkbox"
                checked={freeDelivery}
                onChange={(e) => setFreeDelivery(e.target.checked)}
                className="w-4 h-4 accent-[#B01E23]"
              />
              <span>Oferecer entrega grátis na cidade</span>
            </label>
            <label className="flex items-center gap-2.5 text-[14px] font-medium text-[#16181D] cursor-pointer">
              <input
                type="checkbox"
                checked={isOpen}
                disabled={store.status !== 'ativa'}
                onChange={(e) => setIsOpen(e.target.checked)}
                className="w-4 h-4 accent-[#B01E23]"
              />
              <span>Loja aberta para receber pedidos</span>
            </label>
          </div>

          {profileError && (
            <div className="rounded-[10px] bg-[#FEF2F2] border border-[#FECACA] px-3 py-2 text-[13px] text-[#991B1B]">
              {profileError}
            </div>
          )}

          <button
            type="submit"
            disabled={savingProfile}
            className="w-full h-[44px] rounded-[12px] bg-[var(--brand)] text-white text-[14px] font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-60"
          >
            <Save size={16} />
            <span>{savingProfile ? 'Salvando alterações...' : 'Salvar atualizações da loja'}</span>
          </button>
        </form>
      </section>

      {/* ===================== 4. HISTÓRICO DE COMPRAS DE PACOTES ===================== */}
      <section
        aria-label="Histórico de compras de pacotes"
        className="bg-white rounded-[16px] border border-[#E3E4E8] p-4 space-y-3"
      >
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="text-[16px] font-bold text-[#16181D]">
              Histórico de compras de pacotes
            </h3>
            <p className="text-[13px] text-[#5F6368]">
              Registro permanente das compras de cupons da loja.
            </p>
          </div>
          <span className="text-[13px] font-semibold text-[#5F6368] tabular-nums">
            {purchases.length} registro(s)
          </span>
        </div>

        {purchases.length === 0 ? (
          <div className="rounded-[12px] bg-[#F7F8FA] border border-[#ECEDF0] p-4 text-center text-[13px] text-[#5F6368]">
            Nenhuma compra de pacote de cupons registrada até o momento.
          </div>
        ) : (
          <div className="divide-y divide-[#F0F1F4] border border-[#ECEDF0] rounded-[12px] overflow-hidden">
            {purchases.map((item) => (
              <div
                key={item.id}
                className="px-3.5 py-3 bg-white flex items-start justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-[14px] font-bold text-[#16181D] tabular-nums">
                      +{item.totalCoupons} {item.totalCoupons === 1 ? 'cupom' : 'cupons'}
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-[#EAF8EE] text-[#17692F] text-[11px] font-semibold">
                      {item.status === 'confirmado' ? 'Confirmado' : 'Estornado'}
                    </span>
                  </div>
                  <div className="text-[13px] text-[#5F6368] mt-0.5">
                    {formatPurchaseBreakdown(item)} · {item.paymentMethod}
                  </div>
                  <div className="text-[12px] text-[#7A8089] mt-0.5 flex items-center gap-1">
                    <Clock size={11} />
                    <span>{formatDateTimeBR(item.createdAt)}</span>
                  </div>
                </div>

                <div className="text-right shrink-0">
                  <div className="text-[15px] font-bold text-[#16181D] tabular-nums">
                    {formatBRLCents(item.totalPrice)}
                  </div>
                  {item.totalSavings > 0 && (
                    <div className="text-[12px] font-semibold text-[#17692F] tabular-nums">
                      Economia {formatBRLCents(item.totalSavings)}
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* ===================== MODAL DE RESUMO ANTES DE CONFIRMAR COMPRA ===================== */}
      {confirmOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/50 flex items-end sm:items-center justify-center p-3"
          role="dialog"
          aria-modal="true"
          aria-label="Resumo da compra de pacotes de cupons"
          onClick={() => {
            if (!purchasing) setConfirmOpen(false);
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[440px] bg-white rounded-[20px] p-4 pb-5 space-y-3.5 shadow-2xl"
          >
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-[18px] font-bold text-[#16181D]">Resumo da compra</h3>
                <p className="text-[13px] text-[#5F6368]">
                  Confira os pacotes selecionados antes de confirmar.
                </p>
              </div>
              <button
                type="button"
                disabled={purchasing}
                onClick={() => setConfirmOpen(false)}
                aria-label="Fechar resumo"
                className="w-9 h-9 rounded-full hover:bg-[#F3F4F6] text-[#16181D] flex items-center justify-center"
              >
                <X size={18} />
              </button>
            </div>

            <div className="rounded-[14px] bg-[#F7F8FA] border border-[#ECEDF0] p-3 space-y-2">
              {couponSummary.selectedLines.map((line) => (
                <div
                  key={line.id}
                  className="flex items-center justify-between text-[14px] gap-2"
                >
                  <div className="text-[#16181D] font-medium">
                    {line.qty}× {line.label}{' '}
                    <span className="text-[#5F6368] text-[13px]">
                      ({line.coupons} {line.coupons === 1 ? 'cupom' : 'cupons'})
                    </span>
                  </div>
                  <div className="font-semibold text-[#16181D] tabular-nums">
                    {formatBRLCents(line.subtotal)}
                  </div>
                </div>
              ))}

              <div className="pt-2 border-t border-[#E3E4E8] space-y-1.5 text-[14px]">
                <div className="flex items-center justify-between">
                  <span className="text-[#5F6368]">Total de cupons</span>
                  <span className="font-bold text-[#16181D] tabular-nums">
                    {couponSummary.totalCoupons}{' '}
                    {couponSummary.totalCoupons === 1 ? 'cupom' : 'cupons'}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[#5F6368]">Economia total</span>
                  <span className="font-bold text-[#17692F] tabular-nums">
                    {formatBRLCents(couponSummary.totalSavings)}
                  </span>
                </div>
                <div className="flex items-center justify-between text-[16px] pt-1">
                  <span className="font-bold text-[#16181D]">Valor total</span>
                  <span className="font-bold text-[#B01E23] tabular-nums">
                    {formatBRLCents(couponSummary.totalPrice)}
                  </span>
                </div>
              </div>
            </div>

            <div>
              <div className="text-[13px] font-semibold text-[#5F6368] mb-1.5">
                Forma de pagamento
              </div>
              <div className="grid grid-cols-3 gap-2">
                {PAYMENT_METHODS.map((method) => {
                  const active = paymentMethod === method;
                  return (
                    <button
                      key={method}
                      type="button"
                      disabled={purchasing}
                      onClick={() => setPaymentMethod(method)}
                      className={`h-[38px] px-2 rounded-[10px] border text-[12px] font-semibold transition-colors ${
                        active
                          ? 'border-[#B01E23] bg-[#FFF1F2] text-[#B01E23]'
                          : 'border-[#E3E4E8] bg-white text-[#5F6368]'
                      }`}
                    >
                      {method}
                    </button>
                  );
                })}
              </div>
            </div>

            {purchaseError && (
              <div className="rounded-[10px] bg-[#FEF2F2] border border-[#FECACA] px-3 py-2 text-[13px] text-[#991B1B]">
                {purchaseError}
              </div>
            )}

            <div className="flex gap-2 pt-1">
              <button
                type="button"
                disabled={purchasing}
                onClick={() => setConfirmOpen(false)}
                className="flex-1 h-[46px] rounded-[12px] border border-[#D5D8DF] text-[14px] font-semibold text-[#16181D] disabled:opacity-50"
              >
                Voltar
              </button>
              <button
                type="button"
                disabled={purchasing}
                onClick={() => void handleConfirmPurchase()}
                className="flex-[1.5] h-[46px] rounded-[12px] bg-[var(--brand)] text-white text-[14px] font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-60"
              >
                <Check size={16} />
                <span>{purchasing ? 'Confirmando...' : 'Confirmar compra'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
