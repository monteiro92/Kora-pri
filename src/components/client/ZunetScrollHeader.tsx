import React, { useEffect, useState } from 'react';
import {
  Bell,
  ChevronDown,
  MapPin,
  Menu,
  QrCode,
  Search,
  ShoppingBag,
  X,
} from 'lucide-react';
import { ZunetLogo } from '../BrandUI';

interface ZunetScrollHeaderProps {
  searchQuery: string;
  onSearchChange: (val: string) => void;
  cityName?: string;
  bagCount?: number;
  unreadNotificationsCount?: number;
  onOpenMenu?: () => void;
  onLogoClick?: () => void;
  onOpenNotifications?: () => void;
  onOpenBag?: () => void;
  onOpenQr?: () => void;
  onOpenCityPicker?: () => void;
  tickerNode?: React.ReactNode;
  compact?: boolean;
}

export function ZunetScrollHeader({
  searchQuery,
  onSearchChange,
  cityName = 'Balsas',
  bagCount = 0,
  unreadNotificationsCount = 0,
  onOpenMenu,
  onLogoClick,
  onOpenNotifications,
  onOpenBag,
  onOpenQr,
  onOpenCityPicker,
  tickerNode,
  compact: controlledCompact,
}: ZunetScrollHeaderProps) {
  const [internalCompact, setInternalCompact] = useState(false);

  useEffect(() => {
    if (controlledCompact !== undefined) return;
    const handleScroll = () => {
      const currentY = window.scrollY || document.documentElement.scrollTop || 0;
      setInternalCompact((prev) => {
        if (!prev && currentY > 36) return true;
        if (prev && currentY < 14) return false;
        return prev;
      });
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, [controlledCompact]);

  const compact = controlledCompact ?? internalCompact;

  return (
    <div className="shrink-0 sticky top-0 z-30">
      <header className="bg-gradient-to-b from-[#B91C1C] to-[#991B1B] text-white pt-[env(safe-area-inset-top)] px-4 transition-all duration-200">
        {/* Linha superior (Menu, Logo, Notificações, Sacola) que recolhe ao rolar para baixo */}
        <div
          className={`relative flex items-center justify-between transition-all duration-200 overflow-hidden ${
            compact
              ? 'max-h-0 opacity-0 mb-0 pt-0 pointer-events-none'
              : 'max-h-[68px] opacity-100 mb-2.5 pt-3'
          }`}
        >
          <button
            type="button"
            onClick={onOpenMenu}
            aria-label="Abrir menu"
            className="w-[44px] h-[44px] -ml-1.5 rounded-full hover:bg-white/10 active:bg-white/20 transition-colors flex items-center justify-center text-white shrink-0"
          >
            <Menu className="w-6 h-6 text-white" strokeWidth={2.1} />
          </button>

          <button
            type="button"
            onClick={onLogoClick}
            aria-label="Início ZUNET"
            className="absolute left-1/2 -translate-x-1/2 min-h-[48px] flex items-center justify-center shrink-0 select-none"
          >
            <ZunetLogo size="xl" dark showWordmark={false} />
          </button>

          <div className="flex items-center gap-1 -mr-1.5 shrink-0">
            <button
              type="button"
              onClick={onOpenNotifications}
              aria-label="Notificações"
              className="relative w-[44px] h-[44px] rounded-full hover:bg-white/10 active:bg-white/20 transition-colors flex items-center justify-center text-white shrink-0"
            >
              <Bell className="w-[23px] h-[23px] text-white" strokeWidth={1.9} />
              {unreadNotificationsCount > 0 ? (
                <span className="absolute top-1.5 right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#EF4444] text-white text-[10.5px] font-extrabold tabular-nums flex items-center justify-center ring-[1.5px] ring-[#991B1B]">
                  {unreadNotificationsCount > 9 ? '9+' : unreadNotificationsCount}
                </span>
              ) : (
                <span
                  aria-hidden="true"
                  className="absolute top-2.5 right-2.5 w-2.5 h-2.5 rounded-full bg-[#EF4444] ring-2 ring-[#991B1B]"
                />
              )}
            </button>

            <button
              type="button"
              onClick={onOpenBag}
              aria-label={`Sacola (${bagCount})`}
              className="relative w-[44px] h-[44px] rounded-full hover:bg-white/10 active:bg-white/20 transition-colors flex items-center justify-center text-white shrink-0"
            >
              <ShoppingBag className="w-[23px] h-[23px] text-white" strokeWidth={1.9} />
              <span className="absolute top-1.5 right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-white text-[#991B1B] text-[11px] font-extrabold tabular-nums flex items-center justify-center shadow">
                {bagCount > 99 ? '99+' : bagCount}
              </span>
            </button>
          </div>
        </div>

        {/* Barra de pesquisa sempre acessível */}
        <div className={`transition-all duration-200 ${compact ? 'py-2.5' : 'pb-3.5'}`}>
          <div className="bg-white rounded-full h-[44px] pl-3.5 pr-1.5 flex items-center gap-2 shadow-sm focus-within:ring-2 focus-within:ring-white/60 transition-all">
            <Search className="w-4 h-4 text-gray-400 shrink-0" strokeWidth={2.1} />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Buscar loja, produto ou serviço"
              aria-label="Buscar loja, produto ou serviço"
              className="w-full min-w-0 text-sm text-gray-800 placeholder:text-gray-400 focus:outline-none bg-transparent"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => onSearchChange('')}
                aria-label="Limpar busca"
                className="w-[32px] h-[32px] rounded-full flex items-center justify-center text-gray-500 hover:bg-gray-100 shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            )}
            <button
              type="button"
              onClick={onOpenQr}
              aria-label="Ler código QR"
              className="w-[36px] h-[36px] rounded-full flex items-center justify-center text-[#991B1B] hover:bg-[#FDF2F2] active:bg-[#FEE2E2] transition-colors shrink-0"
            >
              <QrCode className="w-[18px] h-[18px]" strokeWidth={2.1} />
            </button>
          </div>
        </div>
      </header>

      {/* Faixa de localização (cidade + loop de frases) */}
      <div className="bg-[#FDF2F2] px-4 py-2 flex items-center justify-between gap-2 border-b border-red-100/70">
        <button
          type="button"
          onClick={onOpenCityPicker}
          className="inline-flex items-center gap-1.5 min-w-0 text-sm font-semibold text-gray-900 group py-0.5"
        >
          <MapPin className="w-4 h-4 text-[#B91C1C] shrink-0" strokeWidth={2.2} />
          <span className="truncate">{cityName}</span>
          <ChevronDown className="w-4 h-4 text-gray-500 shrink-0 transition-transform group-hover:translate-y-0.5" />
        </button>

        {tickerNode}
      </div>
    </div>
  );
}
