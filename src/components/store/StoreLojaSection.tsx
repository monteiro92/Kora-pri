import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BatteryCharging,
  Boxes,
  Camera,
  Check,
  Clock,
  DollarSign,
  Headphones,
  History,
  Minus,
  Package,
  Pencil,
  Plus,
  Receipt,
  Search,
  Settings,
  Smartphone,
  Tag,
  Trash2,
  X,
  Zap,
} from 'lucide-react';
import { useKora } from '../../context/KoraContext';
import {
  DEFAULT_STORE_PRODUCT_CATEGORIES,
  Order,
  OrderStatus,
  Store,
  StoreProduct,
} from '../../types';
import {
  formatBRL,
  formatBRLCents,
  getOrderStatusStyle,
  NEXT_ORDER_STATUS,
  ORDER_STATUS_LABEL,
} from '../../utils/format';
import { EmptyState } from '../BrandUI';
import { StoreManagementCouponsSection } from './StoreManagementCouponsSection';

export type LojaSubSection =
  | 'atualizacao'
  | 'produtos'
  | 'celulares'
  | 'acessorios'
  | 'categorias'
  | 'precos'
  | 'estoque'
  | 'pedidos';

type LojaOrderFilter = 'ativos' | 'recebido' | 'em_andamento' | 'pronto' | 'historico';

interface StoreLojaSectionProps {
  store: Store;
  storeOrders: Order[];
  authToken?: string | null;
  initialSection?: LojaSubSection;
  onSelectOrder: (orderId: string) => void;
  onAdvanceStatus: (order: Order, nextStatus: OrderStatus) => void;
  onOpenQuoteModal: (order: Order) => void;
  onFeedback: (message: string) => void;
}

const LOJA_SECTIONS: Array<{
  id: LojaSubSection;
  label: string;
  icon: React.ReactNode;
}> = [
  { id: 'atualizacao', label: 'Atualizar loja', icon: <Settings size={15} /> },
  { id: 'produtos', label: 'Produtos', icon: <Package size={15} /> },
  { id: 'celulares', label: 'Celulares', icon: <Smartphone size={15} /> },
  { id: 'acessorios', label: 'Acessórios', icon: <Headphones size={15} /> },
  { id: 'categorias', label: 'Categorias', icon: <Tag size={15} /> },
  { id: 'precos', label: 'Preços', icon: <DollarSign size={15} /> },
  { id: 'estoque', label: 'Estoque', icon: <Boxes size={15} /> },
  { id: 'pedidos', label: 'Pedidos', icon: <Receipt size={15} /> },
];

function getCategoryIcon(category: string, size = 20) {
  switch (category) {
    case 'Celular':
      return <Smartphone size={size} />;
    case 'Fone':
      return <Headphones size={size} />;
    case 'Carregador':
      return <Zap size={size} />;
    default:
      return <Package size={size} />;
  }
}

function formatInstallmentShort(price: number): string {
  const val = price / 12;
  return `12x ${formatBRLCents(val)}`;
}

export function StoreLojaSection({
  store,
  storeOrders,
  authToken,
  initialSection,
  onSelectOrder,
  onAdvanceStatus,
  onOpenQuoteModal,
  onFeedback,
}: StoreLojaSectionProps) {
  const {
    storeCategories,
    getProductsForStoreLive,
    createStoreProduct,
    updateStoreProduct,
    patchStoreProduct,
    deleteStoreProduct,
    addStoreCategory,
    deleteStoreCategory,
  } = useKora();

  const [section, setSection] = useState<LojaSubSection>(initialSection || 'atualizacao');

  useEffect(() => {
    if (initialSection) {
      setSection(initialSection);
    }
  }, [initialSection]);
  const [searchTerm, setSearchTerm] = useState('');
  const [activeCategoryFilter, setActiveCategoryFilter] = useState<string>('Todas');

  // Price editor drafts keyed by product id
  const [priceDrafts, setPriceDrafts] = useState<Record<string, string>>({});
  const [savingRowId, setSavingRowId] = useState<string | null>(null);

  // Category creation state
  const [newCategoryName, setNewCategoryName] = useState('');
  const [savingCategory, setSavingCategory] = useState(false);
  const [confirmDeleteCategoryId, setConfirmDeleteCategoryId] = useState<string | null>(null);

  // Product delete inline confirmation
  const [confirmDeleteProductId, setConfirmDeleteProductId] = useState<string | null>(null);

  // Orders filter inside Loja > Pedidos
  const [orderFilter, setOrderFilter] = useState<LojaOrderFilter>('ativos');

  // Create / Edit Product Modal State
  const [productModalOpen, setProductModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<StoreProduct | null>(null);
  const [pName, setPName] = useState('');
  const [pCategory, setPCategory] = useState<string>('Celular');
  const [pDescription, setPDescription] = useState('');
  const [pCondition, setPCondition] = useState<'Novo' | 'Lacrado' | 'Seminovo'>('Novo');
  const [pBatteryHealth, setPBatteryHealth] = useState('95');
  const [pPrice, setPPrice] = useState('');
  const [pStockQuantity, setPStockQuantity] = useState('1');
  const [pWarrantyLabel, setPWarrantyLabel] = useState('90 dias de garantia');
  const [pInStock, setPInStock] = useState(true);
  const [pImageFile, setPImageFile] = useState<File | null>(null);
  const [pImagePreview, setPImagePreview] = useState<string>('');
  const [pRemoveImage, setPRemoveImage] = useState(false);
  const [pFormError, setPFormError] = useState<string | null>(null);
  const [pSaving, setPSaving] = useState(false);
  const imageInputRef = useRef<HTMLInputElement | null>(null);

  const allStoreProducts = useMemo(
    () => getProductsForStoreLive(store.id, { includeOutOfStock: true }),
    [getProductsForStoreLive, store.id]
  );

  const customCategories = useMemo(
    () => storeCategories.filter((c) => c.storeId === store.id),
    [storeCategories, store.id]
  );

  const allCategoryNames = useMemo(() => {
    const names: string[] = [...DEFAULT_STORE_PRODUCT_CATEGORIES];
    for (const c of customCategories) {
      if (!names.some((n) => n.toLowerCase() === c.name.toLowerCase())) {
        names.push(c.name);
      }
    }
    for (const p of allStoreProducts) {
      if (p.category && !names.some((n) => n.toLowerCase() === p.category.toLowerCase())) {
        names.push(p.category);
      }
    }
    return names;
  }, [customCategories, allStoreProducts]);

  // Keep price drafts synced when store products load/change
  useEffect(() => {
    setPriceDrafts((prev) => {
      const next = { ...prev };
      for (const p of allStoreProducts) {
        if (next[p.id] === undefined) {
          next[p.id] = String(p.price);
        }
      }
      return next;
    });
  }, [allStoreProducts]);

  // Clean up object URLs on unmount or preview replacement
  useEffect(() => {
    return () => {
      if (pImagePreview && pImagePreview.startsWith('blob:')) {
        URL.revokeObjectURL(pImagePreview);
      }
    };
  }, [pImagePreview]);

  const stats = useMemo(() => {
    const total = allStoreProducts.length;
    const available = allStoreProducts.filter(
      (p) => p.inStock && (p.stockQuantity ?? 1) > 0
    ).length;
    const outOfStock = total - available;
    const phones = allStoreProducts.filter((p) => p.category === 'Celular').length;
    const accessories = total - phones;
    const activeOrders = storeOrders.filter(
      (o) => o.status !== 'entregue' && o.status !== 'cancelado'
    ).length;
    return { total, available, outOfStock, phones, accessories, activeOrders };
  }, [allStoreProducts, storeOrders]);

  const filteredAllProducts = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return allStoreProducts.filter((p) => {
      if (activeCategoryFilter !== 'Todas' && p.category !== activeCategoryFilter) {
        return false;
      }
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        (p.description || p.specs).toLowerCase().includes(q) ||
        p.condition.toLowerCase().includes(q)
      );
    });
  }, [allStoreProducts, activeCategoryFilter, searchTerm]);

  const celularProducts = useMemo(
    () => allStoreProducts.filter((p) => p.category === 'Celular'),
    [allStoreProducts]
  );

  const accessoryProducts = useMemo(
    () => allStoreProducts.filter((p) => p.category !== 'Celular'),
    [allStoreProducts]
  );

  const filteredLojaOrders = useMemo(() => {
    switch (orderFilter) {
      case 'ativos':
        return storeOrders.filter((o) => o.status !== 'entregue' && o.status !== 'cancelado');
      case 'recebido':
        return storeOrders.filter((o) => o.status === 'recebido');
      case 'em_andamento':
        return storeOrders.filter((o) => o.status === 'diagnostico' || o.status === 'em_reparo');
      case 'pronto':
        return storeOrders.filter((o) => o.status === 'pronto');
      case 'historico':
        return storeOrders.filter((o) => o.status === 'entregue' || o.status === 'cancelado');
      default:
        return storeOrders;
    }
  }, [storeOrders, orderFilter]);

  const openCreateModal = (presetCategory?: string) => {
    setEditingProduct(null);
    setPName('');
    setPCategory(presetCategory || (section === 'acessorios' ? 'Acessório' : 'Celular'));
    setPDescription('');
    setPCondition('Novo');
    setPBatteryHealth('95');
    setPPrice('');
    setPStockQuantity('5');
    setPWarrantyLabel('90 dias de garantia');
    setPInStock(true);
    setPImageFile(null);
    setPImagePreview('');
    setPRemoveImage(false);
    setPFormError(null);
    setProductModalOpen(true);
  };

  const openEditModal = (product: StoreProduct) => {
    setEditingProduct(product);
    setPName(product.name);
    setPCategory(product.category);
    setPDescription(product.description || product.specs || '');
    setPCondition(product.condition);
    setPBatteryHealth(product.batteryHealth ? String(product.batteryHealth) : '95');
    setPPrice(String(product.price));
    setPStockQuantity(String(product.stockQuantity ?? (product.inStock ? 1 : 0)));
    setPWarrantyLabel(product.warrantyLabel || '90 dias de garantia');
    setPInStock(product.inStock && (product.stockQuantity ?? 1) > 0);
    setPImageFile(null);
    setPImagePreview(product.imageUrl || '');
    setPRemoveImage(false);
    setPFormError(null);
    setProductModalOpen(true);
  };

  const handleImagePick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      setPFormError('Envie uma foto nos formatos PNG, JPG ou WebP.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setPFormError('A foto do produto deve ter no máximo 5 MB.');
      return;
    }
    if (pImagePreview && pImagePreview.startsWith('blob:')) {
      URL.revokeObjectURL(pImagePreview);
    }
    setPFormError(null);
    setPImageFile(file);
    setPRemoveImage(false);
    setPImagePreview(URL.createObjectURL(file));
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    setPFormError(null);

    const trimmedName = pName.trim();
    if (trimmedName.length < 2) {
      setPFormError('Informe o nome do produto (mínimo 2 caracteres).');
      return;
    }

    const parsedPrice = Number(pPrice.replace(',', '.'));
    if (!Number.isFinite(parsedPrice) || parsedPrice <= 0) {
      setPFormError('Informe um preço válido maior que zero.');
      return;
    }

    const parsedStock = Number(pStockQuantity);
    if (!Number.isFinite(parsedStock) || !Number.isInteger(parsedStock) || parsedStock < 0) {
      setPFormError('Informe uma quantidade de estoque válida (0 ou mais).');
      return;
    }

    let parsedBattery: number | null = null;
    if (pCondition === 'Seminovo' && pBatteryHealth.trim()) {
      const bh = Number(pBatteryHealth);
      if (!Number.isFinite(bh) || !Number.isInteger(bh) || bh < 50 || bh > 100) {
        setPFormError('A saúde da bateria deve estar entre 50% e 100%.');
        return;
      }
      parsedBattery = bh;
    }

    const trimmedDesc = pDescription.trim();
    const payload = {
      storeId: store.id,
      name: trimmedName,
      category: pCategory.trim() || 'Acessório',
      description: trimmedDesc,
      specs: trimmedDesc.slice(0, 120) || pCategory,
      condition: pCondition,
      price: Number(parsedPrice.toFixed(2)),
      warrantyLabel: pWarrantyLabel.trim() || '90 dias de garantia',
      batteryHealth: parsedBattery,
      stockQuantity: parsedStock,
      inStock: parsedStock > 0 ? pInStock : false,
      imageFile: pImageFile,
      removeImage: pRemoveImage,
    };

    setPSaving(true);
    try {
      const res = editingProduct
        ? await updateStoreProduct(editingProduct.id, payload)
        : await createStoreProduct(payload);

      if (!res.ok) {
        setPFormError(res.error || 'Não foi possível salvar o produto.');
        return;
      }

      if (res.product) {
        setPriceDrafts((prev) => ({ ...prev, [res.product!.id]: String(res.product!.price) }));
      }
      setProductModalOpen(false);
      onFeedback(
        editingProduct
          ? 'Produto atualizado e sincronizado com a vitrine!'
          : 'Produto cadastrado e publicado na vitrine!'
      );
    } finally {
      setPSaving(false);
    }
  };

  const handleDeleteProduct = async (product: StoreProduct) => {
    setSavingRowId(product.id);
    try {
      const res = await deleteStoreProduct(product.id, store.id);
      if (!res.ok) {
        onFeedback(res.error || 'Não foi possível excluir o produto.');
        return;
      }
      setConfirmDeleteProductId(null);
      if (editingProduct?.id === product.id) {
        setProductModalOpen(false);
      }
      onFeedback(`"${product.name}" removido da loja.`);
    } finally {
      setSavingRowId(null);
    }
  };

  const handleQuickPriceSave = async (product: StoreProduct) => {
    const raw = (priceDrafts[product.id] ?? String(product.price)).replace(',', '.');
    const parsed = Number(raw);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      onFeedback('Informe um preço válido maior que R$ 0.');
      return;
    }
    setSavingRowId(product.id);
    try {
      const res = await patchStoreProduct(product.id, {
        storeId: store.id,
        price: Number(parsed.toFixed(2)),
      });
      if (!res.ok) {
        onFeedback(res.error || 'Erro ao atualizar preço.');
        return;
      }
      setPriceDrafts((prev) => ({ ...prev, [product.id]: String(Number(parsed.toFixed(2))) }));
      onFeedback(`Preço de "${product.name}" atualizado na vitrine.`);
    } finally {
      setSavingRowId(null);
    }
  };

  const handleStockStep = async (product: StoreProduct, delta: number) => {
    const currentQty = product.stockQuantity ?? (product.inStock ? 1 : 0);
    const nextQty = Math.max(0, currentQty + delta);
    setSavingRowId(product.id);
    try {
      const res = await patchStoreProduct(product.id, {
        storeId: store.id,
        stockQuantity: nextQty,
        inStock: nextQty > 0,
      });
      if (!res.ok) {
        onFeedback(res.error || 'Erro ao atualizar estoque.');
        return;
      }
      onFeedback(
        nextQty === 0
          ? `"${product.name}" marcado como esgotado.`
          : `Estoque de "${product.name}": ${nextQty} un.`
      );
    } finally {
      setSavingRowId(null);
    }
  };

  const handleToggleAvailability = async (product: StoreProduct) => {
    const currentlyAvailable = product.inStock && (product.stockQuantity ?? 1) > 0;
    const nextInStock = !currentlyAvailable;
    const nextQty = nextInStock
      ? Math.max(1, product.stockQuantity ?? 1)
      : product.stockQuantity ?? 0;

    setSavingRowId(product.id);
    try {
      const res = await patchStoreProduct(product.id, {
        storeId: store.id,
        inStock: nextInStock,
        stockQuantity: nextQty,
      });
      if (!res.ok) {
        onFeedback(res.error || 'Erro ao atualizar disponibilidade.');
        return;
      }
      onFeedback(
        nextInStock
          ? `"${product.name}" disponível na vitrine.`
          : `"${product.name}" pausado na vitrine.`
      );
    } finally {
      setSavingRowId(null);
    }
  };

  const handleAddCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newCategoryName.trim();
    if (trimmed.length < 2) {
      onFeedback('Digite um nome com pelo menos 2 caracteres.');
      return;
    }
    setSavingCategory(true);
    try {
      const res = await addStoreCategory(store.id, trimmed);
      if (!res.ok) {
        onFeedback(res.error || 'Não foi possível criar a categoria.');
        return;
      }
      setNewCategoryName('');
      onFeedback(`Categoria "${trimmed}" adicionada!`);
    } finally {
      setSavingCategory(false);
    }
  };

  const handleDeleteCategory = async (categoryId: string, name: string) => {
    setSavingCategory(true);
    try {
      const res = await deleteStoreCategory(categoryId, store.id);
      if (!res.ok) {
        onFeedback(res.error || 'Não foi possível excluir a categoria.');
        return;
      }
      setConfirmDeleteCategoryId(null);
      if (activeCategoryFilter === name) {
        setActiveCategoryFilter('Todas');
      }
      onFeedback(`Categoria "${name}" removida. Produtos movidos para Acessório.`);
    } finally {
      setSavingCategory(false);
    }
  };

  const renderProductCard = (prod: StoreProduct) => {
    const stockQty = prod.stockQuantity ?? (prod.inStock ? 1 : 0);
    const available = prod.inStock && stockQty > 0;
    const isDeleting = confirmDeleteProductId === prod.id;
    const isBusy = savingRowId === prod.id;

    return (
      <div
        key={prod.id}
        className={`bg-white rounded-[16px] p-3.5 border border-[#E3E4E8] transition-opacity ${
 available ? '' : 'opacity-75'
 }`}
      >
        <div className="flex items-start gap-3">
          {/* Thumbnail */}
          <div className="w-[62px] h-[62px] rounded-[12px] bg-[#F7F8FA] border border-[#ECEDF0] shrink-0 overflow-hidden flex items-center justify-center text-[#5F6368]">
            {prod.imageUrl ? (
              <img
                src={prod.imageUrl}
                alt={prod.name}
                className="w-full h-full object-contain p-1 mix-blend-multiply"
              />
            ) : (
              getCategoryIcon(prod.category, 24)
            )}
          </div>

          <div className="flex-1 min-w-0">
            <div className="flex items-start justify-between gap-2">
              <div className="text-[15px] font-semibold text-[#16181D] leading-snug">
                {prod.name}
              </div>
              <span
                className={`text-[13px] font-semibold px-2 py-0.5 rounded-full shrink-0 ${
 available
 ? 'bg-[#EAF8EE] text-[#17692F]'
 : 'bg-[#F2F3F5] text-[#5F6368]'
 }`}
              >
                {available ? `${stockQty} un.` : 'Indisponível'}
              </span>
            </div>

            <div className="flex items-center flex-wrap gap-1.5 mt-1">
              <span className="text-[13px] font-semibold px-2 py-0.5 rounded-md bg-[#F2F3F5] text-[#5F6368]">
                {prod.category}
              </span>
              <span className="text-[13px] font-semibold px-2 py-0.5 rounded-md bg-[#F2F3F5] text-[#16181D]">
                {prod.condition}
              </span>
              {prod.condition === 'Seminovo' && prod.batteryHealth && (
                <span className="inline-flex items-center gap-0.5 text-[13px] font-semibold text-[#17692F]">
                  <BatteryCharging size={12} /> {prod.batteryHealth}%
                </span>
              )}
            </div>

            {(prod.description || prod.specs) && (
              <p className="text-[13px] text-[#5F6368] mt-1 line-clamp-2 leading-snug">
                {prod.description || prod.specs}
              </p>
            )}

            <div className="mt-2 flex items-center justify-between gap-2">
              <div>
                <span className="text-[16px] font-semibold text-[#16181D] tabular-nums">
                  {formatBRL(prod.price)}
                </span>
                <span className="text-[13px] text-[#5F6368] ml-1.5">
                  · {prod.shortWarranty || prod.warrantyLabel}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Action Bar */}
        <div className="mt-3 pt-2.5 border-t border-[#F0F1F4] flex items-center justify-between gap-2">
          {isDeleting ? (
            <div className="w-full flex items-center justify-between gap-2">
              <span className="text-[13px] font-semibold text-[#A8203A]">
                Excluir este produto?
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => setConfirmDeleteProductId(null)}
                  className="h-[32px] px-3 rounded-[9px] border border-[#E3E4E8] text-[14px] font-medium text-[#5F6368]"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => void handleDeleteProduct(prod)}
                  className="h-[32px] px-3 rounded-[9px] bg-[#A8203A] text-white text-[14px] font-medium disabled:opacity-60"
                >
                  {isBusy ? 'Excluindo...' : 'Confirmar'}
                </button>
              </div>
            </div>
          ) : (
            <>
              <button
                type="button"
                disabled={isBusy}
                onClick={() => void handleToggleAvailability(prod)}
                className={`h-[32px] px-3 rounded-[9px] text-[14px] font-medium border transition-colors ${
 available
 ? 'border-[#C6EBD0] bg-[#EAF8EE] text-[#17692F]'
 : 'border-[#E3E4E8] bg-[#F7F8FA] text-[#5F6368]'
 }`}
              >
                {available ? 'Na vitrine' : 'Pausado'}
              </button>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => openEditModal(prod)}
                  className="h-[32px] px-3 rounded-[9px] border border-[#E3E4E8] bg-white text-[#16181D] text-[14px] font-medium inline-flex items-center gap-1"
                >
                  <Pencil size={13} /> Editar
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDeleteProductId(prod.id)}
                  aria-label={`Excluir ${prod.name}`}
                  className="h-[32px] w-[32px] rounded-[9px] border border-[#F5CBD1] bg-white text-[#A8203A] flex items-center justify-center"
                >
                  <Trash2 size={14} />
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col overflow-hidden bg-[#F7F8FA] relative">
      {/* Header */}
      <div className="bg-white px-4 zunet-header-safe-top pb-3 border-b border-[#ECEDF0] shrink-0">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="text-[13px] text-[#5F6368] font-medium truncate">
              {store.name} · Vitrine sincronizada
            </div>
            <h1 className="text-[22px] font-bold tracking-[-0.02em] text-[#16181D]">
              Loja
            </h1>
          </div>
          <button
            type="button"
            onClick={() => openCreateModal()}
            className="h-[38px] px-3.5 rounded-[11px] bg-[var(--brand)] text-white text-[14px] font-medium inline-flex items-center gap-1.5 shrink-0"
          >
            <Plus size={16} /> Produto
          </button>
        </div>

        {/* Compact KPI Strip */}
        <div className="grid grid-cols-4 gap-2 mt-3">
          <div className="rounded-[12px] bg-[#F7F8FA] border border-[#ECEDF0] px-2.5 py-2">
            <div className="text-[13px] text-[#5F6368] font-semibold">Produtos</div>
            <div className="text-[16px] font-semibold text-[#16181D] tabular-nums">
              {stats.total}
            </div>
          </div>
          <div className="rounded-[12px] bg-[#F7F8FA] border border-[#ECEDF0] px-2.5 py-2">
            <div className="text-[13px] text-[#5F6368] font-semibold">Ativos</div>
            <div className="text-[16px] font-semibold text-[#17692F] tabular-nums">
              {stats.available}
            </div>
          </div>
          <div className="rounded-[12px] bg-[#F7F8FA] border border-[#ECEDF0] px-2.5 py-2">
            <div className="text-[13px] text-[#5F6368] font-semibold">Esgotados</div>
            <div className="text-[16px] font-semibold text-[#A8203A] tabular-nums">
              {stats.outOfStock}
            </div>
          </div>
          <div className="rounded-[12px] bg-[#F7F8FA] border border-[#ECEDF0] px-2.5 py-2">
            <div className="text-[13px] text-[#5F6368] font-semibold">Pedidos</div>
            <div className="text-[16px] font-semibold text-[#16181D] tabular-nums">
              {stats.activeOrders}
            </div>
          </div>
        </div>

        {/* 7-Section Sub-Navigation */}
        <div className="flex gap-2 overflow-x-auto no-scrollbar mt-3 pb-0.5">
          {LOJA_SECTIONS.map((item) => {
            const active = section === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setSection(item.id)}
                className={`h-[36px] px-3 rounded-full text-[14px] font-medium whitespace-nowrap inline-flex items-center gap-1.5 border transition-colors ${
 active
 ? 'bg-[#16181D] text-white border-[#16181D]'
 : 'bg-white text-[#16181D] border-[#E3E4E8]'
 }`}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Content */}
      <div className="flex-1 overflow-y-auto px-4 py-3.5 space-y-3 pb-6">
        {/* ==================== 0. ATUALIZAÇÃO DA LOJA, CUPONS E SELOS ==================== */}
        {section === 'atualizacao' && (
          <StoreManagementCouponsSection
            store={store}
            authToken={authToken}
            onFeedback={onFeedback}
          />
        )}

        {/* ==================== 1. PRODUTOS ==================== */}
        {section === 'produtos' && (
          <>
            <div className="relative">
              <Search
                size={16}
                className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#5F6368]"
              />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Buscar produto, categoria ou especificação..."
                className="w-full h-[42px] pl-10 pr-9 rounded-[12px] bg-white border border-[#E3E4E8] text-[14px] text-[#16181D] placeholder:text-[#8E939E]"
              />
              {searchTerm && (
                <button
                  type="button"
                  onClick={() => setSearchTerm('')}
                  aria-label="Limpar busca"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#5F6368] p-1"
                >
                  <X size={15} />
                </button>
              )}
            </div>

            {activeCategoryFilter !== 'Todas' && (
              <div className="flex items-center justify-between bg-white border border-[#E3E4E8] rounded-[12px] px-3 py-2 text-[13px]">
                <span>
                  Filtrando categoria: <strong>{activeCategoryFilter}</strong>
                </span>
                <button
                  type="button"
                  onClick={() => setActiveCategoryFilter('Todas')}
                  className="text-[var(--brand)] font-medium"
                >
                  Limpar
                </button>
              </div>
            )}

            {filteredAllProducts.length === 0 ? (
              <EmptyState
                icon={<Package size={22} />}
                title="Nenhum produto encontrado"
                description="Cadastre celulares, fones, carregadores e acessórios para aparecerem na vitrine pública da ZUNET."
                action={
                  <button
                    type="button"
                    onClick={() => openCreateModal()}
                    className="w-full h-[44px] rounded-[12px] bg-[var(--brand)] text-white text-[14px] font-medium"
                  >
                    Cadastrar primeiro produto
                  </button>
                }
              />
            ) : (
              <div className="space-y-2.5">
                {filteredAllProducts.map((prod) => renderProductCard(prod))}
              </div>
            )}
          </>
        )}

        {/* ==================== 2. CELULARES ==================== */}
        {section === 'celulares' && (
          <>
            <div className="flex items-center justify-between bg-white border border-[#E3E4E8] rounded-[14px] px-3.5 py-2.5">
              <div>
                <div className="text-[14px] font-semibold text-[#16181D]">
                  Aparelhos e Celulares ({celularProducts.length})
                </div>
                <div className="text-[13px] text-[#5F6368]">
                  Novos, lacrados e seminovos com saúde de bateria
                </div>
              </div>
              <button
                type="button"
                onClick={() => openCreateModal('Celular')}
                className="h-[34px] px-3 rounded-[10px] bg-[var(--brand)] text-white text-[14px] font-medium inline-flex items-center gap-1 shrink-0"
              >
                <Plus size={14} /> Celular
              </button>
            </div>

            {celularProducts.length === 0 ? (
              <EmptyState
                icon={<Smartphone size={22} />}
                title="Nenhum celular cadastrado"
                description="Adicione iPhones, Samsung, Xiaomi ou outros aparelhos para venda na sua vitrine."
                action={
                  <button
                    type="button"
                    onClick={() => openCreateModal('Celular')}
                    className="w-full h-[44px] rounded-[12px] bg-[var(--brand)] text-white text-[14px] font-medium"
                  >
                    Cadastrar celular
                  </button>
                }
              />
            ) : (
              <div className="space-y-2.5">
                {celularProducts.map((prod) => renderProductCard(prod))}
              </div>
            )}
          </>
        )}

        {/* ==================== 3. ACESSÓRIOS ==================== */}
        {section === 'acessorios' && (
          <>
            <div className="flex items-center justify-between bg-white border border-[#E3E4E8] rounded-[14px] px-3.5 py-2.5">
              <div>
                <div className="text-[14px] font-semibold text-[#16181D]">
                  Acessórios e Periféricos ({accessoryProducts.length})
                </div>
                <div className="text-[13px] text-[#5F6368]">
                  Fones, carregadores, capas, películas e cabos
                </div>
              </div>
              <button
                type="button"
                onClick={() => openCreateModal('Acessório')}
                className="h-[34px] px-3 rounded-[10px] bg-[var(--brand)] text-white text-[14px] font-medium inline-flex items-center gap-1 shrink-0"
              >
                <Plus size={14} /> Acessório
              </button>
            </div>

            {accessoryProducts.length === 0 ? (
              <EmptyState
                icon={<Headphones size={22} />}
                title="Nenhum acessório cadastrado"
                description="Cadastre fones Bluetooth, fontes turbo, cabos e películas para aumentar seu ticket."
                action={
                  <button
                    type="button"
                    onClick={() => openCreateModal('Acessório')}
                    className="w-full h-[44px] rounded-[12px] bg-[var(--brand)] text-white text-[14px] font-medium"
                  >
                    Cadastrar acessório
                  </button>
                }
              />
            ) : (
              <div className="space-y-2.5">
                {accessoryProducts.map((prod) => renderProductCard(prod))}
              </div>
            )}
          </>
        )}

        {/* ==================== 4. CATEGORIAS ==================== */}
        {section === 'categorias' && (
          <>
            <form
              onSubmit={(e) => void handleAddCategory(e)}
              className="bg-white rounded-[16px] p-3.5 border border-[#E3E4E8] space-y-2.5"
            >
              <div className="text-[14px] font-semibold text-[#16181D]">
                Nova categoria da loja
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={newCategoryName}
                  onChange={(e) => setNewCategoryName(e.target.value)}
                  maxLength={40}
                  placeholder="Ex.: Películas, Smartwatches, Cabos..."
                  className="flex-1 h-[42px] px-3 rounded-[11px] border border-[#D5D8DF] text-[14px]"
                />
                <button
                  type="submit"
                  disabled={savingCategory}
                  className="h-[42px] px-4 rounded-[11px] bg-[var(--brand)] text-white text-[14px] font-medium disabled:opacity-60 shrink-0"
                >
                  {savingCategory ? 'Salvando...' : 'Adicionar'}
                </button>
              </div>
            </form>

            <div className="space-y-2">
              {allCategoryNames.map((catName) => {
                const count = allStoreProducts.filter(
                  (p) => p.category.toLowerCase() === catName.toLowerCase()
                ).length;
                const isDefault = DEFAULT_STORE_PRODUCT_CATEGORIES.some(
                  (d) => d.toLowerCase() === catName.toLowerCase()
                );
                const customRecord = customCategories.find(
                  (c) => c.name.toLowerCase() === catName.toLowerCase()
                );
                const isConfirming = customRecord && confirmDeleteCategoryId === customRecord.id;

                return (
                  <div
                    key={catName}
                    className="bg-white rounded-[14px] p-3.5 border border-[#E3E4E8] space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-[38px] h-[38px] rounded-[10px] bg-[#F7F8FA] border border-[#ECEDF0] flex items-center justify-center text-[#16181D] shrink-0">
                          {getCategoryIcon(catName, 18)}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="text-[14px] font-semibold text-[#16181D] truncate">
                              {catName}
                            </span>
                            {isDefault && (
                              <span className="text-[13px] font-semibold px-1.5 py-0.5 rounded bg-[#F2F3F5] text-[#5F6368]">
                                Padrão
                              </span>
                            )}
                          </div>
                          <div className="text-[13px] text-[#5F6368]">
                            {count} {count === 1 ? 'produto cadastrado' : 'produtos cadastrados'}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setActiveCategoryFilter(catName);
                            setSection('produtos');
                          }}
                          className="h-[32px] px-2.5 rounded-[9px] border border-[#E3E4E8] text-[14px] font-medium text-[#16181D]"
                        >
                          Ver itens
                        </button>
                        {customRecord && (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteCategoryId(customRecord.id)}
                            aria-label={`Remover categoria ${catName}`}
                            className="h-[32px] w-[32px] rounded-[9px] border border-[#F5CBD1] text-[#A8203A] flex items-center justify-center"
                          >
                            <Trash2 size={14} />
                          </button>
                        )}
                      </div>
                    </div>

                    {isConfirming && customRecord && (
                      <div className="pt-2 border-t border-[#F0F1F4] flex items-center justify-between gap-2">
                        <span className="text-[13px] text-[#A8203A] font-medium">
                          Excluir? Itens irão para Acessório.
                        </span>
                        <div className="flex gap-1.5">
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteCategoryId(null)}
                            className="h-[30px] px-2.5 rounded-[8px] border border-[#E3E4E8] text-[14px] font-medium"
                          >
                            Cancelar
                          </button>
                          <button
                            type="button"
                            disabled={savingCategory}
                            onClick={() => void handleDeleteCategory(customRecord.id, customRecord.name)}
                            className="h-[30px] px-2.5 rounded-[8px] bg-[#A8203A] text-white text-[14px] font-medium"
                          >
                            Excluir
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </>
        )}

        {/* ==================== 5. PREÇOS ==================== */}
        {section === 'precos' && (
          <>
            <div className="bg-white border border-[#E3E4E8] rounded-[14px] px-3.5 py-2.5">
              <div className="text-[14px] font-semibold text-[#16181D]">
                Tabela rápida de preços
              </div>
              <div className="text-[13px] text-[#5F6368]">
                Alterações são salvas no banco e refletem imediatamente na vitrine pública.
              </div>
            </div>

            {allStoreProducts.length === 0 ? (
              <EmptyState
                icon={<DollarSign size={22} />}
                title="Sem produtos para precificar"
                description="Cadastre produtos na loja para gerenciar seus preços aqui."
              />
            ) : (
              <div className="space-y-2.5">
                {allStoreProducts.map((prod) => {
                  const draft = priceDrafts[prod.id] ?? String(prod.price);
                  const numericDraft = Number(draft.replace(',', '.'));
                  const isDirty =
                    Number.isFinite(numericDraft) &&
                    Math.abs(numericDraft - prod.price) >= 0.01;
                  const isBusy = savingRowId === prod.id;

                  return (
                    <div
                      key={prod.id}
                      className="bg-white rounded-[14px] p-3.5 border border-[#E3E4E8] space-y-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-[14px] font-semibold text-[#16181D] truncate">
                            {prod.name}
                          </div>
                          <div className="text-[13px] text-[#5F6368]">
                            {prod.category} · {prod.condition} ·{' '}
                            {Number.isFinite(numericDraft) && numericDraft > 0
                              ? formatInstallmentShort(numericDraft)
                              : formatInstallmentShort(prod.price)}
                          </div>
                        </div>
                        <span className="text-[13px] font-semibold text-[#5F6368] tabular-nums shrink-0">
                          Atual: {formatBRL(prod.price)}
                        </span>
                      </div>

                      <div className="flex items-center gap-2">
                        <div className="relative flex-1">
                          <span className="absolute left-3 top-1/2 -translate-y-1/2 text-[13px] font-semibold text-[#5F6368]">
                            R$
                          </span>
                          <input
                            type="number"
                            step="0.01"
                            min="1"
                            value={draft}
                            onChange={(e) =>
                              setPriceDrafts((prev) => ({
                                ...prev,
                                [prod.id]: e.target.value,
                              }))
                            }
                            aria-label={`Preço de ${prod.name}`}
                            className="w-full h-[40px] pl-9 pr-3 rounded-[10px] border border-[#D5D8DF] text-[14px] font-semibold tabular-nums text-[#16181D]"
                          />
                        </div>
                        <button
                          type="button"
                          disabled={isBusy || !isDirty}
                          onClick={() => void handleQuickPriceSave(prod)}
                          className={`h-[40px] px-4 rounded-[10px] text-[14px] font-medium inline-flex items-center gap-1 shrink-0 transition-colors ${
 isDirty
 ? 'bg-[var(--brand)] text-white'
 : 'bg-[#F2F3F5] text-[#8E939E]'
 }`}
                        >
                          <Check size={14} />
                          {isBusy ? 'Salvando' : 'Salvar'}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </>
        )}

        {/* ==================== 6. ESTOQUE ==================== */}
        {section === 'estoque' && (
          <>
            <div className="bg-white border border-[#E3E4E8] rounded-[14px] px-3.5 py-2.5">
              <div className="text-[14px] font-semibold text-[#16181D]">
                Controle de estoque e disponibilidade
              </div>
              <div className="text-[13px] text-[#5F6368]">
                Produtos zerados ou pausados saem automaticamente da vitrine do cliente.
              </div>
            </div>

            {allStoreProducts.length === 0 ? (
              <EmptyState
                icon={<Boxes size={22} />}
                title="Sem itens no estoque"
                description="Cadastre produtos para controlar quantidades e disponibilidade."
              />
            ) : (
              <div className="space-y-2.5">
                {allStoreProducts.map((prod) => {
                  const qty = prod.stockQuantity ?? (prod.inStock ? 1 : 0);
                  const available = prod.inStock && qty > 0;
                  const lowStock = available && qty <= 2;
                  const isBusy = savingRowId === prod.id;

                  return (
                    <div
                      key={prod.id}
                      className="bg-white rounded-[14px] p-3.5 border border-[#E3E4E8] flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="text-[14px] font-semibold text-[#16181D] truncate">
                          {prod.name}
                        </div>
                        <div className="flex items-center gap-1.5 mt-1">
                          <span
                            className={`text-[13px] font-semibold px-2 py-0.5 rounded-full ${
 !available
 ? 'bg-[#FDECEF] text-[#A8203A]'
 : lowStock
 ? 'bg-[#FFF5E5] text-[#8A5300]'
 : 'bg-[#EAF8EE] text-[#17692F]'
 }`}
                          >
                            {!available
                              ? 'Esgotado / Pausado'
                              : lowStock
                              ? 'Estoque baixo'
                              : 'Disponível'}
                          </span>
                          <span className="text-[13px] text-[#5F6368]">{prod.category}</span>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <div className="flex items-center border border-[#D5D8DF] rounded-[10px] overflow-hidden bg-[#F7F8FA]">
                          <button
                            type="button"
                            disabled={isBusy || qty <= 0}
                            onClick={() => void handleStockStep(prod, -1)}
                            aria-label={`Diminuir estoque de ${prod.name}`}
                            className="w-[34px] h-[34px] flex items-center justify-center text-[#16181D] disabled:opacity-40"
                          >
                            <Minus size={14} />
                          </button>
                          <span className="w-[34px] text-center text-[14px] font-semibold tabular-nums text-[#16181D] bg-white h-[34px] flex items-center justify-center border-x border-[#D5D8DF]">
                            {qty}
                          </span>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleStockStep(prod, 1)}
                            aria-label={`Aumentar estoque de ${prod.name}`}
                            className="w-[34px] h-[34px] flex items-center justify-center text-[#16181D] disabled:opacity-40"
                          >
                            <Plus size={14} />
                          </button>
                        </div>

                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleToggleAvailability(prod)}
                          className={`h-[34px] px-2.5 rounded-[10px] text-[14px] font-medium border ${
 available
 ? 'border-[#C6EBD0] bg-[#EAF8EE] text-[#17692F]'
 : 'border-[#E3E4E8] bg-[#F2F3F5] text-[#5F6368]'
 }`}
                        >
                          {available ? 'Ativo' : 'Ativar'}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </>
        )}

        {/* ==================== 7. PEDIDOS (INTEGRADO AO SISTEMA EXISTENTE) ==================== */}
        {section === 'pedidos' && (
          <>
            <div className="flex gap-1.5 overflow-x-auto no-scrollbar">
              {(
                [
                  {
                    id: 'ativos',
                    label: `Ativos (${stats.activeOrders})`,
                  },
                  {
                    id: 'recebido',
                    label: `Recebidos (${storeOrders.filter((o) => o.status === 'recebido').length})`,
                  },
                  {
                    id: 'em_andamento',
                    label: `Em preparo (${
                      storeOrders.filter(
                        (o) => o.status === 'diagnostico' || o.status === 'em_reparo'
                      ).length
                    })`,
                  },
                  {
                    id: 'pronto',
                    label: `Prontos (${storeOrders.filter((o) => o.status === 'pronto').length})`,
                  },
                  {
                    id: 'historico',
                    label: `Histórico (${
                      storeOrders.filter(
                        (o) => o.status === 'entregue' || o.status === 'cancelado'
                      ).length
                    })`,
                  },
                ] as const
              ).map((chip) => {
                const active = orderFilter === chip.id;
                return (
                  <button
                    key={chip.id}
                    type="button"
                    onClick={() => setOrderFilter(chip.id)}
                    className={`h-[34px] px-3 rounded-full text-[14px] font-medium whitespace-nowrap border ${
 active
 ? 'bg-[#16181D] text-white border-[#16181D]'
 : 'bg-white text-[#16181D] border-[#E3E4E8]'
 }`}
                  >
                    {chip.label}
                  </button>
                );
              })}
            </div>

            {filteredLojaOrders.length === 0 ? (
              <EmptyState
                icon={orderFilter === 'historico' ? <History size={22} /> : <Receipt size={22} />}
                title={
                  orderFilter === 'historico'
                    ? 'Nenhum pedido no histórico'
                    : 'Nenhum pedido nesta etapa'
                }
                description="Os pedidos realizados na vitrine e serviços da sua loja aparecem aqui em tempo real."
              />
            ) : (
              <div className="space-y-2.5">
                {filteredLojaOrders.map((ord) => {
                  const st = getOrderStatusStyle(ord.status);
                  const nextAction = NEXT_ORDER_STATUS[ord.status];
                  const lastEvent = ord.statusHistory[ord.statusHistory.length - 1];

                  return (
                    <div
                      key={ord.id}
                      className="bg-white rounded-[16px] p-3.5 border border-[#E3E4E8] space-y-2.5"
                    >
                      <button
                        type="button"
                        onClick={() => onSelectOrder(ord.id)}
                        className="w-full text-left"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="text-[13px] text-[#5F6368] font-medium">
                              #{ord.code} · {ord.clientName}
                            </div>
                            <div className="text-[15px] font-semibold text-[#16181D] truncate">
                              {ord.serviceName}
                            </div>
                            <div className="text-[13px] text-[#5F6368] truncate">
                              {ord.deviceModel}
                            </div>
                          </div>
                          <span
                            className="text-[13px] font-semibold px-2.5 py-1 rounded-full shrink-0"
                            style={{ backgroundColor: st.bg, color: st.text }}
                          >
                            {ORDER_STATUS_LABEL[ord.status]}
                          </span>
                        </div>

                        <div className="mt-2 pt-2 border-t border-[#F0F1F4] flex items-center justify-between text-[13px]">
                          <span className="text-[#5F6368] inline-flex items-center gap-1">
                            <Clock size={13} />
                            {lastEvent?.timestamp || ord.estimatedDeliveryLabel}
                          </span>
                          <span className="font-semibold text-[#16181D] tabular-nums">
                            {ord.total > 0 ? formatBRL(ord.total) : 'Sob orçamento'}
                          </span>
                        </div>
                      </button>

                      {/* History preview for delivered/cancelled orders */}
                      {orderFilter === 'historico' && ord.statusHistory.length > 0 && (
                        <div className="rounded-[10px] bg-[#F7F8FA] p-2.5 space-y-1">
                          <div className="text-[13px] font-semibold text-[#5F6368] uppercase tracking-[0.04em]">
                            Histórico do pedido
                          </div>
                          {ord.statusHistory.map((ev, idx) => (
                            <div
                              key={`${ord.id}-ev-${idx}`}
                              className="flex items-center justify-between text-[13px] text-[#16181D]"
                            >
                              <span className="font-semibold">
                                {ORDER_STATUS_LABEL[ev.status]}
                              </span>
                              <span className="text-[#5F6368] tabular-nums">{ev.timestamp}</span>
                            </div>
                          ))}
                        </div>
                      )}

                      {/* Quick Actions */}
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => onSelectOrder(ord.id)}
                          className="h-[36px] px-3 rounded-[10px] border border-[#E3E4E8] text-[14px] font-medium text-[#16181D]"
                        >
                          Ver detalhes
                        </button>

                        {ord.total === 0 && ord.status !== 'cancelado' && (
                          <button
                            type="button"
                            onClick={() => onOpenQuoteModal(ord)}
                            className="flex-1 h-[36px] px-3 rounded-[10px] bg-[#16181D] text-white text-[14px] font-medium"
                          >
                            Enviar valor
                          </button>
                        )}

                        {nextAction && (
                          <button
                            type="button"
                            onClick={() => onAdvanceStatus(ord, nextAction.next)}
                            className="flex-1 h-[36px] px-3 rounded-[10px] bg-[var(--brand)] text-white text-[14px] font-medium truncate"
                          >
                            {nextAction.label}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </>
        )}
      </div>

      {/* ==================== MODAL CADASTRAR / EDITAR PRODUTO ==================== */}
      {productModalOpen && (
        <div className="absolute inset-0 bg-black/45 z-50 flex items-end">
          <form
            onSubmit={(e) => void handleSaveProduct(e)}
            className="w-full max-h-[92%] overflow-y-auto bg-white rounded-t-[20px] p-4 pb-6 space-y-3"
          >
            <div className="flex items-center justify-between">
              <div className="text-[18px] font-semibold text-[#16181D]">
                {editingProduct ? 'Editar produto' : 'Novo produto da loja'}
              </div>
              <button
                type="button"
                onClick={() => setProductModalOpen(false)}
                aria-label="Fechar"
                className="w-[34px] h-[34px] rounded-full bg-[#F2F3F5] flex items-center justify-center text-[#16181D]"
              >
                <X size={18} />
              </button>
            </div>

            {pFormError && (
              <div className="rounded-[12px] bg-[#FDECEF] border border-[#F5CBD1] px-3 py-2 text-[13px] font-semibold text-[#A8203A]">
                {pFormError}
              </div>
            )}

            {/* Photo Upload */}
            <div className="rounded-[14px] bg-[#F7F8FA] border border-[#E3E4E8] p-3 flex items-center gap-3">
              <div className="w-[68px] h-[68px] rounded-[12px] bg-white border border-[#E3E4E8] overflow-hidden flex items-center justify-center shrink-0 text-[#5F6368]">
                {pImagePreview && !pRemoveImage ? (
                  <img
                    src={pImagePreview}
                    alt="Prévia do produto"
                    className="w-full h-full object-contain p-1"
                  />
                ) : (
                  <Camera size={24} />
                )}
              </div>
              <div className="flex-1 min-w-0 space-y-1.5">
                <div className="text-[13px] font-semibold text-[#16181D]">Foto do produto</div>
                <div className="text-[13px] text-[#5F6368]">
                  PNG, JPG ou WebP até 5 MB
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => imageInputRef.current?.click()}
                    className="h-[32px] px-3 rounded-[9px] bg-[#16181D] text-white text-[14px] font-medium"
                  >
                    {pImagePreview && !pRemoveImage ? 'Trocar foto' : 'Adicionar foto'}
                  </button>
                  {pImagePreview && !pRemoveImage && (
                    <button
                      type="button"
                      onClick={() => {
                        setPImageFile(null);
                        setPImagePreview('');
                        setPRemoveImage(true);
                      }}
                      className="h-[32px] px-2.5 rounded-[9px] border border-[#E3E4E8] bg-white text-[14px] font-medium text-[#A8203A]"
                    >
                      Remover
                    </button>
                  )}
                </div>
                <input
                  ref={imageInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={handleImagePick}
                  className="hidden"
                />
              </div>
            </div>

            <label className="block">
              <span className="text-[13px] font-semibold text-[#16181D]">Nome do produto *</span>
              <input
                type="text"
                required
                maxLength={120}
                value={pName}
                onChange={(e) => setPName(e.target.value)}
                placeholder="Ex.: iPhone 14 128GB ou Cabo USB-C Turbo"
                className="w-full h-[44px] mt-1 px-3.5 rounded-[12px] border border-[#D5D8DF] text-[15px]"
              />
            </label>

            <div className="grid grid-cols-2 gap-2.5">
              <label className="block">
                <span className="text-[13px] font-semibold text-[#16181D]">Categoria</span>
                <select
                  value={pCategory}
                  onChange={(e) => setPCategory(e.target.value)}
                  className="w-full h-[44px] mt-1 px-3 rounded-[12px] border border-[#D5D8DF] bg-white text-[14px]"
                >
                  {allCategoryNames.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block">
                <span className="text-[13px] font-semibold text-[#16181D]">Condição</span>
                <select
                  value={pCondition}
                  onChange={(e) =>
                    setPCondition(e.target.value as 'Novo' | 'Lacrado' | 'Seminovo')
                  }
                  className="w-full h-[44px] mt-1 px-3 rounded-[12px] border border-[#D5D8DF] bg-white text-[14px]"
                >
                  <option value="Novo">Novo</option>
                  <option value="Lacrado">Lacrado</option>
                  <option value="Seminovo">Seminovo</option>
                </select>
              </label>
            </div>

            {pCondition === 'Seminovo' && (
              <label className="block">
                <span className="text-[13px] font-semibold text-[#16181D]">
                  Saúde da bateria (%)
                </span>
                <input
                  type="number"
                  min="50"
                  max="100"
                  value={pBatteryHealth}
                  onChange={(e) => setPBatteryHealth(e.target.value)}
                  placeholder="Ex.: 95"
                  className="w-full h-[44px] mt-1 px-3.5 rounded-[12px] border border-[#D5D8DF] text-[15px] tabular-nums"
                />
              </label>
            )}

            <label className="block">
              <span className="text-[13px] font-semibold text-[#16181D]">
                Descrição / Especificações
              </span>
              <textarea
                rows={2}
                maxLength={500}
                value={pDescription}
                onChange={(e) => setPDescription(e.target.value)}
                placeholder="Ex.: 256GB · 8GB RAM · Cor Preto · Acompanha caixa e cabo original"
                className="w-full mt-1 px-3.5 py-2.5 rounded-[12px] border border-[#D5D8DF] text-[14px] resize-none"
              />
            </label>

            <div className="grid grid-cols-2 gap-2.5">
              <label className="block">
                <span className="text-[13px] font-semibold text-[#16181D]">Preço (R$) *</span>
                <input
                  type="number"
                  step="0.01"
                  min="1"
                  required
                  value={pPrice}
                  onChange={(e) => setPPrice(e.target.value)}
                  placeholder="0,00"
                  className="w-full h-[44px] mt-1 px-3.5 rounded-[12px] border border-[#D5D8DF] text-[15px] font-semibold tabular-nums"
                />
              </label>

              <label className="block">
                <span className="text-[13px] font-semibold text-[#16181D]">Estoque (un.)</span>
                <input
                  type="number"
                  min="0"
                  max="99999"
                  required
                  value={pStockQuantity}
                  onChange={(e) => {
                    setPStockQuantity(e.target.value);
                    if (Number(e.target.value) === 0) setPInStock(false);
                    else if (Number(e.target.value) > 0 && !pInStock) setPInStock(true);
                  }}
                  className="w-full h-[44px] mt-1 px-3.5 rounded-[12px] border border-[#D5D8DF] text-[15px] font-semibold tabular-nums"
                />
              </label>
            </div>

            <label className="block">
              <span className="text-[13px] font-semibold text-[#16181D]">Garantia</span>
              <input
                type="text"
                maxLength={80}
                value={pWarrantyLabel}
                onChange={(e) => setPWarrantyLabel(e.target.value)}
                placeholder="Ex.: 90 dias de garantia"
                className="w-full h-[44px] mt-1 px-3.5 rounded-[12px] border border-[#D5D8DF] text-[14px]"
              />
            </label>

            <label className="flex items-center justify-between rounded-[12px] bg-[#F7F8FA] border border-[#E3E4E8] px-3.5 py-2.5 cursor-pointer">
              <div>
                <div className="text-[14px] font-semibold text-[#16181D]">
                  Disponível na vitrine
                </div>
                <div className="text-[13px] text-[#5F6368]">
                  Exibir este produto publicamente na ZUNET
                </div>
              </div>
              <input
                type="checkbox"
                checked={pInStock && Number(pStockQuantity) > 0}
                disabled={Number(pStockQuantity) <= 0}
                onChange={(e) => setPInStock(e.target.checked)}
                className="w-[18px] h-[18px] accent-[var(--brand)]"
              />
            </label>

            <div className="flex gap-2 pt-1">
              <button
                type="button"
                onClick={() => setProductModalOpen(false)}
                className="flex-1 h-[46px] rounded-[12px] border border-[#E3E4E8] text-[14px] font-medium text-[#16181D]"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={pSaving}
                className="flex-1 h-[46px] rounded-[12px] bg-[var(--brand)] text-white text-[14px] font-medium disabled:opacity-60"
              >
                {pSaving
                  ? 'Salvando...'
                  : editingProduct
                  ? 'Salvar alterações'
                  : 'Cadastrar produto'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
