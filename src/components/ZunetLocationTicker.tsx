import React, { useState, useEffect } from 'react';
import {
  Zap,
  ShieldCheck,
  Rocket,
  Store,
  CircleDot,
  Gift,
  Plus,
  Pencil,
  Trash2,
  ArrowUp,
  ArrowDown,
  Check,
  X,
  MapPin,
  ChevronDown,
} from 'lucide-react';

export type PhraseAction = 'quote' | 'register_store' | 'none';
export type PhraseIconKey = 'zap' | 'shield' | 'rocket' | 'store' | 'dot' | 'gift';

export interface TickerPhrase {
  id: string;
  text: string;
  icon: PhraseIconKey;
  action: PhraseAction;
  active: boolean;
}

export const INITIAL_TICKER_PHRASES: TickerPhrase[] = [
  { id: '1', text: 'Orçamento grátis', icon: 'zap', action: 'quote', active: true },
  { id: '2', text: 'Garantia 90d', icon: 'shield', action: 'none', active: true },
  { id: '3', text: 'Reparo rápido hoje', icon: 'rocket', action: 'quote', active: true },
  { id: '4', text: 'Seja parceiro ZUNET', icon: 'store', action: 'register_store', active: true },
];

const ICON_MAP: Record<PhraseIconKey, React.ComponentType<{ className?: string }>> = {
  zap: Zap,
  shield: ShieldCheck,
  rocket: Rocket,
  store: Store,
  dot: CircleDot,
  gift: Gift,
};

const ICON_OPTIONS: { key: PhraseIconKey; label: string }[] = [
  { key: 'zap', label: 'Raio' },
  { key: 'shield', label: 'Garantia' },
  { key: 'rocket', label: 'Rápido' },
  { key: 'store', label: 'Loja' },
  { key: 'dot', label: 'Destaque' },
  { key: 'gift', label: 'Benefício' },
];

const ACTION_LABELS: Record<PhraseAction, string> = {
  quote: 'Abrir Orçamento',
  register_store: 'Cadastrar Loja',
  none: 'Apenas informativo',
};

const INTERVAL_OPTIONS: { label: string; ms: number }[] = [
  { label: '2s', ms: 2000 },
  { label: '3,5s', ms: 3500 },
  { label: '5s', ms: 5000 },
  { label: '8s', ms: 8000 },
];

/* ============================================================================
 * 1. COMPONENTE DO LOOP NA BARRA DE LOCALIZAÇÃO (APP DO CLIENTE)
 * ============================================================================ */
interface LocationTickerProps {
  phrases: TickerPhrase[];
  enabled: boolean;
  intervalMs: number;
  onAction: (action: PhraseAction) => void;
}

export function ZunetLocationTicker({
  phrases,
  enabled,
  intervalMs,
  onAction,
}: LocationTickerProps) {
  const activePhrases = phrases.filter((p) => p.active);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [animating, setAnimating] = useState(false);

  useEffect(() => {
    setCurrentIndex(0);
    setAnimating(false);
  }, [activePhrases.length]);

  useEffect(() => {
    if (!enabled || activePhrases.length <= 1) return;

    let timeoutId: ReturnType<typeof setTimeout> | null = null;
    const timer = setInterval(() => {
      setAnimating(true);
      timeoutId = setTimeout(() => {
        setCurrentIndex((prev) => (prev + 1) % activePhrases.length);
        setAnimating(false);
      }, 220);
    }, intervalMs);

    return () => {
      clearInterval(timer);
      if (timeoutId) clearTimeout(timeoutId);
    };
  }, [enabled, activePhrases.length, intervalMs]);

  if (!enabled || activePhrases.length === 0) return null;

  const current = activePhrases[currentIndex % activePhrases.length];
  if (!current) return null;

  const IconComponent = ICON_MAP[current.icon] || Zap;
  const isClickable = current.action !== 'none';

  const content = (
    <span
      className={`inline-flex items-center gap-1.5 min-w-0 transition-all duration-200 ${
        animating ? 'opacity-0 -translate-y-1' : 'opacity-100 translate-y-0'
      }`}
    >
      <IconComponent className="w-3.5 h-3.5 text-[#991B1B] shrink-0" />
      <span className="text-[11px] font-semibold text-[#991B1B] truncate leading-none">
        {current.text}
      </span>
    </span>
  );

  if (isClickable) {
    return (
      <button
        type="button"
        onClick={() => onAction(current.action)}
        className="max-w-[205px] min-w-0 bg-white border border-red-100 rounded-full px-2.5 py-1 text-[11px] font-semibold text-[#991B1B] hover:bg-[#FFF5F5] active:scale-[0.98] transition-all inline-flex items-center justify-end overflow-hidden shrink-0 shadow-[0_1px_2px_rgba(153,27,27,0.06)]"
      >
        {content}
      </button>
    );
  }

  return (
    <div className="max-w-[205px] min-w-0 bg-white border border-red-100 rounded-full px-2.5 py-1 text-[11px] font-semibold text-[#991B1B] inline-flex items-center justify-end overflow-hidden shrink-0 shadow-[0_1px_2px_rgba(153,27,27,0.06)]">
      {content}
    </div>
  );
}

/* ============================================================================
 * 2. GERENCIADOR DO LOOP DE FRASES (PAINEL MASTER ADMIN)
 * ============================================================================ */
interface AdminTickerManagerProps {
  phrases: TickerPhrase[];
  enabled: boolean;
  intervalMs: number;
  onChangePhrases: (next: TickerPhrase[]) => void;
  onToggleEnabled: (enabled: boolean) => void;
  onChangeInterval: (ms: number) => void;
}

export function ZunetAdminTickerManager({
  phrases,
  enabled,
  intervalMs,
  onChangePhrases,
  onToggleEnabled,
  onChangeInterval,
}: AdminTickerManagerProps) {
  const [text, setText] = useState('');
  const [icon, setIcon] = useState<PhraseIconKey>('zap');
  const [action, setAction] = useState<PhraseAction>('quote');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [previewFeedback, setPreviewFeedback] = useState<string | null>(null);

  const activeCount = phrases.filter((p) => p.active).length;

  const resetForm = () => {
    setText('');
    setIcon('zap');
    setAction('quote');
    setEditingId(null);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = text.trim().slice(0, 32);
    if (!trimmed) return;

    if (editingId) {
      onChangePhrases(
        phrases.map((item) =>
          item.id === editingId
            ? { ...item, text: trimmed, icon, action }
            : item
        )
      );
      resetForm();
      return;
    }

    const newPhrase: TickerPhrase = {
      id: `phrase-${Date.now()}`,
      text: trimmed,
      icon,
      action,
      active: true,
    };
    onChangePhrases([...phrases, newPhrase]);
    resetForm();
  };

  const startEdit = (item: TickerPhrase) => {
    setEditingId(item.id);
    setText(item.text);
    setIcon(item.icon);
    setAction(item.action);
  };

  const toggleActive = (id: string) => {
    onChangePhrases(
      phrases.map((item) =>
        item.id === id ? { ...item, active: !item.active } : item
      )
    );
  };

  const removePhrase = (id: string) => {
    if (editingId === id) resetForm();
    onChangePhrases(phrases.filter((item) => item.id !== id));
  };

  const movePhrase = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= phrases.length) return;
    const next = [...phrases];
    const [moved] = next.splice(index, 1);
    next.splice(target, 0, moved);
    onChangePhrases(next);
  };

  return (
    <div className="bg-white border border-[#E3E4E8] rounded-[16px] p-5 space-y-5">
      {/* Cabeçalho + Switch Geral */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-[17px] font-extrabold text-[#16181D]">
              Loop de Frases (Topo)
            </h2>
            <span
              className={`px-2 py-0.5 rounded-md text-[11px] font-bold ${
                enabled && activeCount > 0
                  ? 'bg-[#EAF6EE] text-[#17692F]'
                  : 'bg-[#F3F4F6] text-[#5F6368]'
              }`}
            >
              {enabled ? `${activeCount} ativa${activeCount === 1 ? '' : 's'}` : 'Desativado'}
            </span>
          </div>
          <p className="text-[13px] text-[#5F6368] mt-0.5">
            Frases rotativas exibidas na barra de localização ao lado da cidade no app do cliente.
          </p>
        </div>

        <button
          type="button"
          role="switch"
          aria-checked={enabled}
          onClick={() => onToggleEnabled(!enabled)}
          className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors ${
            enabled ? 'bg-[#991B1B]' : 'bg-[#D1D5DB]'
          }`}
        >
          <span className="sr-only">Ativar ou desativar loop de frases</span>
          <span
            className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
              enabled ? 'translate-x-5.5' : 'translate-x-1'
            }`}
          />
        </button>
      </div>

      {/* Pré-visualização ao vivo */}
      <div className="space-y-1.5">
        <div className="text-[11px] font-bold uppercase tracking-wider text-[#5F6368]">
          Pré-visualização no topo do app
        </div>
        <div className="rounded-xl border border-[#F5D0D0] bg-[#FDF2F2] px-4 py-2.5 flex items-center justify-between gap-2 max-w-[420px]">
          <div className="flex items-center gap-1.5 min-w-0">
            <MapPin className="w-4 h-4 text-[#B91C1C] shrink-0" />
            <span className="text-[13px] font-bold text-[#111827] truncate">Balsas</span>
            <ChevronDown className="w-3.5 h-3.5 text-[#B91C1C] shrink-0" />
          </div>
          {enabled && activeCount > 0 ? (
            <ZunetLocationTicker
              phrases={phrases}
              enabled={enabled}
              intervalMs={intervalMs}
              onAction={(act) => {
                setPreviewFeedback(`Ação acionada: ${ACTION_LABELS[act]}`);
                setTimeout(() => setPreviewFeedback(null), 2200);
              }}
            />
          ) : (
            <span className="text-[11px] text-[#9CA3AF] italic">Loop oculto</span>
          )}
        </div>
        {previewFeedback && (
          <div className="text-[12px] font-semibold text-[#991B1B]">{previewFeedback}</div>
        )}
      </div>

      {/* Velocidade de rotação */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-1 border-t border-[#F1F2F5]">
        <div>
          <div className="text-[13px] font-bold text-[#16181D]">Intervalo de troca</div>
          <div className="text-[12px] text-[#5F6368]">
            Tempo que cada frase permanece visível antes de alternar
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          {INTERVAL_OPTIONS.map((opt) => {
            const selected = intervalMs === opt.ms;
            return (
              <button
                key={opt.ms}
                type="button"
                onClick={() => onChangeInterval(opt.ms)}
                className={`h-[34px] px-3 rounded-lg text-[12px] font-bold border transition-colors ${
                  selected
                    ? 'bg-[#991B1B] border-[#991B1B] text-white'
                    : 'bg-white border-[#D5D8DF] text-[#374151] hover:bg-[#FAFAFB]'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Formulário para adicionar / editar frase */}
      <form
        onSubmit={handleSubmit}
        className="rounded-xl border border-[#E3E4E8] bg-[#FAFAFB] p-4 space-y-3.5"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="text-[13px] font-bold text-[#16181D]">
            {editingId ? 'Editar frase selecionada' : 'Nova frase para o loop'}
          </div>
          <span className="text-[11px] font-semibold text-[#5F6368] tabular-nums">
            {text.length}/32
          </span>
        </div>

        <input
          type="text"
          value={text}
          onChange={(e) => setText(e.target.value.slice(0, 32))}
          maxLength={32}
          placeholder="Ex.: Orçamento grátis na hora"
          className="w-full h-[42px] px-3.5 rounded-[10px] border border-[#D5D8DF] bg-white text-[13.5px] font-medium text-[#16181D] focus:outline-none focus:border-[#991B1B]"
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {/* Seletor de ícone */}
          <div>
            <div className="text-[12px] font-semibold text-[#5F6368] mb-1.5">Ícone</div>
            <div className="grid grid-cols-6 gap-1.5">
              {ICON_OPTIONS.map((opt) => {
                const IconComp = ICON_MAP[opt.key];
                const selected = icon === opt.key;
                return (
                  <button
                    key={opt.key}
                    type="button"
                    title={opt.label}
                    aria-label={opt.label}
                    onClick={() => setIcon(opt.key)}
                    className={`h-[38px] rounded-[9px] border flex items-center justify-center transition-colors ${
                      selected
                        ? 'bg-[#FEF2F2] border-[#991B1B] text-[#991B1B]'
                        : 'bg-white border-[#D5D8DF] text-[#5F6368] hover:border-[#9CA3AF]'
                    }`}
                  >
                    <IconComp className="w-4 h-4" />
                  </button>
                );
              })}
            </div>
          </div>

          {/* Seletor de ação ao clicar */}
          <div>
            <label
              htmlFor="ticker-action-select"
              className="block text-[12px] font-semibold text-[#5F6368] mb-1.5"
            >
              Ação ao tocar
            </label>
            <select
              id="ticker-action-select"
              value={action}
              onChange={(e) => setAction(e.target.value as PhraseAction)}
              className="w-full h-[38px] px-3 rounded-[9px] border border-[#D5D8DF] bg-white text-[13px] font-semibold text-[#16181D] focus:outline-none focus:border-[#991B1B]"
            >
              <option value="quote">{ACTION_LABELS.quote}</option>
              <option value="register_store">{ACTION_LABELS.register_store}</option>
              <option value="none">{ACTION_LABELS.none}</option>
            </select>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 pt-1">
          {editingId && (
            <button
              type="button"
              onClick={resetForm}
              className="h-[38px] px-3.5 rounded-[10px] border border-[#D5D8DF] bg-white text-[#374151] text-[13px] font-semibold inline-flex items-center gap-1.5 hover:bg-[#F3F4F6]"
            >
              <X className="w-4 h-4" />
              Cancelar
            </button>
          )}
          <button
            type="submit"
            disabled={!text.trim()}
            className="h-[38px] px-4 rounded-[10px] bg-[#991B1B] hover:bg-[#7F1D1D] disabled:opacity-45 text-white text-[13px] font-bold inline-flex items-center gap-1.5 transition-colors"
          >
            {editingId ? <Check className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
            {editingId ? 'Salvar frase' : 'Adicionar frase'}
          </button>
        </div>
      </form>

      {/* Lista de frases cadastradas */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <div className="text-[13px] font-bold text-[#16181D]">
            Frases cadastradas ({phrases.length})
          </div>
          <div className="text-[12px] text-[#5F6368]">
            Use as setas para definir a ordem de exibição
          </div>
        </div>

        {phrases.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#D5D8DF] p-6 text-center text-[13px] text-[#5F6368]">
            Nenhuma frase cadastrada. Adicione uma frase acima para ativar o loop no topo do app.
          </div>
        ) : (
          <div className="space-y-2">
            {phrases.map((item, idx) => {
              const IconComp = ICON_MAP[item.icon] || Zap;
              const isEditing = editingId === item.id;
              return (
                <div
                  key={item.id}
                  className={`rounded-xl border p-3 flex flex-wrap items-center justify-between gap-3 transition-colors ${
                    isEditing
                      ? 'border-[#991B1B] bg-[#FEF2F2]/40'
                      : item.active
                        ? 'border-[#E3E4E8] bg-white'
                        : 'border-[#E5E7EB] bg-[#F9FAFB] opacity-75'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <div
                      className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                        item.active
                          ? 'bg-[#FEF2F2] text-[#991B1B]'
                          : 'bg-[#E5E7EB] text-[#6B7280]'
                      }`}
                    >
                      <IconComp className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-[13.5px] font-bold text-[#16181D] truncate">
                        {item.text}
                      </div>
                      <div className="flex items-center gap-2 mt-0.5 flex-wrap">
                        <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-[#F3F4F6] text-[#4B5563]">
                          {ACTION_LABELS[item.action]}
                        </span>
                        <span
                          className={`text-[11px] font-semibold ${
                            item.active ? 'text-[#17692F]' : 'text-[#6B7280]'
                          }`}
                        >
                          {item.active ? 'Ativa' : 'Pausada'}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => movePhrase(idx, -1)}
                      disabled={idx === 0}
                      title="Mover para cima"
                      aria-label="Mover para cima"
                      className="w-8 h-8 rounded-lg border border-[#E3E4E8] bg-white text-[#4B5563] hover:text-[#16181D] disabled:opacity-35 flex items-center justify-center"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => movePhrase(idx, 1)}
                      disabled={idx === phrases.length - 1}
                      title="Mover para baixo"
                      aria-label="Mover para baixo"
                      className="w-8 h-8 rounded-lg border border-[#E3E4E8] bg-white text-[#4B5563] hover:text-[#16181D] disabled:opacity-35 flex items-center justify-center"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleActive(item.id)}
                      className={`h-8 px-2.5 rounded-lg border text-[11.5px] font-bold transition-colors ${
                        item.active
                          ? 'border-[#D5D8DF] bg-white text-[#374151] hover:bg-[#F3F4F6]'
                          : 'border-[#17692F]/30 bg-[#EAF6EE] text-[#17692F] hover:bg-[#DCFCE7]'
                      }`}
                    >
                      {item.active ? 'Pausar' : 'Ativar'}
                    </button>
                    <button
                      type="button"
                      onClick={() => startEdit(item)}
                      title="Editar frase"
                      aria-label="Editar frase"
                      className="w-8 h-8 rounded-lg border border-[#E3E4E8] bg-white text-[#4B5563] hover:text-[#991B1B] flex items-center justify-center"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => removePhrase(item.id)}
                      title="Excluir frase"
                      aria-label="Excluir frase"
                      className="w-8 h-8 rounded-lg border border-[#E3E4E8] bg-white text-[#4B5563] hover:text-[#DC2626] flex items-center justify-center"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
