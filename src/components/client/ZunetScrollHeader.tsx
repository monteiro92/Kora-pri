import React, { useCallback, useEffect, useRef, useState } from 'react';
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
import { ZunetHeaderTheme } from '../ZunetStatusBarTheme';
import { useZunetTheme } from '../../context/ThemeContext';

interface ZunetScrollHeaderProps {
  searchQuery: string;
  onSearchChange: (val: string) => void;
  cityName?: string;
  bagCount?: number;
  unreadNotificationsCount?: number;
  headerTheme?: ZunetHeaderTheme;
  onOpenMenu?: () => void;
  onLogoClick?: () => void;
  onOpenNotifications?: () => void;
  onOpenBag?: () => void;
  onOpenQr?: () => void;
  onOpenCityPicker?: () => void;
  tickerNode?: React.ReactNode;
  scrollContainerRef?: React.RefObject<HTMLElement | null>;
}

export function ZunetScrollHeader({
  searchQuery,
  onSearchChange,
  cityName = 'Balsas',
  bagCount = 0,
  unreadNotificationsCount = 0,
  headerTheme,
  onOpenMenu,
  onLogoClick,
  onOpenNotifications,
  onOpenBag,
  onOpenQr,
  onOpenCityPicker,
  tickerNode,
  scrollContainerRef,
}: ZunetScrollHeaderProps) {
  const { theme: globalTheme } = useZunetTheme();
  const activeTheme = headerTheme ?? globalTheme;
  const [collapsed, setCollapsed] = useState(false);
  const [transitioning, setTransitioning] = useState(false);
  const collapsedRef = useRef(false);
  const lastScrollYRef = useRef(0);
  const blockCollapseUntilRef = useRef(0);
  const rafIdRef = useRef<number | null>(null);
  const settleTimerRef = useRef<number | null>(null);
  const innerRef = useRef<HTMLDivElement | null>(null);

  const settleFinalState = useCallback((isCollapsed: boolean) => {
    if (settleTimerRef.current !== null) {
      window.clearTimeout(settleTimerRef.current);
      settleTimerRef.current = null;
    }
    setTransitioning(false);
    const node = innerRef.current;
    if (!node) return;
    if (isCollapsed) {
      node.style.opacity = '0';
      node.style.visibility = 'hidden';
      node.style.overflow = 'hidden';
    } else {
      node.style.opacity = '1';
      node.style.transform = 'none';
      node.style.visibility = 'visible';
      node.style.overflow = 'visible';
    }
  }, []);

  const applyCollapsedState = useCallback(
    (nextCollapsed: boolean) => {
      if (collapsedRef.current === nextCollapsed) return;
      collapsedRef.current = nextCollapsed;

      const node = innerRef.current;
      if (node) {
        // Limpa estilos forçados antes da transição para o CSS conduzir o estado binário
        node.style.opacity = '';
        node.style.transform = '';
        node.style.visibility = nextCollapsed ? '' : 'visible';
        node.style.overflow = '';
      }

      const prefersReducedMotion = window.matchMedia(
        '(prefers-reduced-motion: reduce)'
      ).matches;

      setCollapsed(nextCollapsed);

      if (prefersReducedMotion) {
        settleFinalState(nextCollapsed);
        return;
      }

      setTransitioning(true);
      if (settleTimerRef.current !== null) {
        window.clearTimeout(settleTimerRef.current);
      }
      // Garantia caso o browser não dispare transitionend
      settleTimerRef.current = window.setTimeout(() => {
        settleFinalState(collapsedRef.current);
      }, 260);
    },
    [settleFinalState]
  );

  useEffect(() => {
    const scrollTarget: HTMLElement | Window = scrollContainerRef?.current ?? window;

    const readMetrics = () => {
      const el = scrollContainerRef?.current;
      if (el) {
        return {
          y: el.scrollTop,
          maxScroll: el.scrollHeight - el.clientHeight,
        };
      }
      return {
        y: window.scrollY || document.documentElement.scrollTop || 0,
        maxScroll: document.documentElement.scrollHeight - window.innerHeight,
      };
    };

    const initial = readMetrics();
    lastScrollYRef.current = initial.y;

    const processScroll = () => {
      rafIdRef.current = null;
      const { y, maxScroll } = readMetrics();
      const prevY = lastScrollYRef.current;
      const delta = y - prevY;
      lastScrollYRef.current = y;

      // Reabre de imediato no topo ou ao rolar para cima, sem aguardar o fim do momentum do iOS
      if (y <= 8 || delta < -6) {
        if (collapsedRef.current) {
          blockCollapseUntilRef.current = performance.now() + 250;
          applyCollapsedState(false);
        }
        return;
      }

      // Recolhe apenas ao descer além de 36px e fora da janela de estabilização após reabrir
      if (
        !collapsedRef.current &&
        delta > 0 &&
        y > 36 &&
        maxScroll > 96 &&
        performance.now() >= blockCollapseUntilRef.current
      ) {
        applyCollapsedState(true);
      }
    };

    const onScroll = () => {
      if (rafIdRef.current !== null) return;
      rafIdRef.current = window.requestAnimationFrame(processScroll);
    };

    scrollTarget.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      scrollTarget.removeEventListener('scroll', onScroll);
      if (rafIdRef.current !== null) {
        window.cancelAnimationFrame(rafIdRef.current);
        rafIdRef.current = null;
      }
      if (settleTimerRef.current !== null) {
        window.clearTimeout(settleTimerRef.current);
        settleTimerRef.current = null;
      }
    };
  }, [scrollContainerRef, applyCollapsedState]);

  const handleTransitionEnd = (e: React.TransitionEvent<HTMLDivElement>) => {
    if (
      e.propertyName === 'grid-template-rows' ||
      e.propertyName === 'opacity'
    ) {
      settleFinalState(collapsedRef.current);
    }
  };

  const isLight = activeTheme === 'claro';
  const isDark = activeTheme === 'escuro';

  const headerBgClass = isLight
    ? 'bg-[#FFFFFF]'
    : isDark
    ? 'bg-[#09090B]'
    : 'bg-[#B01E23]';
  const headerTextClass = isLight ? 'text-[#0F172A]' : 'text-[#FFFFFF]';
  const iconColor = isLight ? '#0F172A' : '#FFFFFF';
  const iconBtnHoverClass = isLight
    ? 'hover:bg-[#F1F5F9] active:bg-[#E2E8F0] text-[#0F172A]'
    : isDark
    ? 'hover:bg-[#27272A] active:bg-[#3F3F46] text-[#FFFFFF]'
    : 'hover:bg-[#96181D] active:bg-[#8E1519] text-[#FFFFFF]';
  const notifRingClass = isLight
    ? 'ring-[#FFFFFF]'
    : isDark
    ? 'ring-[#09090B]'
    : 'ring-[#B01E23]';
  const bagBadgeClass = isLight
    ? 'bg-[#B01E23] text-[#FFFFFF]'
    : isDark
    ? 'bg-[#D92D36] text-[#FFFFFF]'
    : 'bg-[#FFFFFF] text-[#B01E23]';
  const searchShellClass = isLight
    ? 'bg-[#F1F5F9] border border-[#E2E8F0] focus-within:bg-[#FFFFFF] focus-within:border-[#B01E23] focus-within:ring-2 focus-within:ring-[#B01E23]/15'
    : isDark
    ? 'bg-[#18181E] border border-[#2E2E3A] focus-within:border-[#D92D36] focus-within:ring-2 focus-within:ring-[#D92D36]/25'
    : 'bg-[#FFFFFF] focus-within:ring-2 focus-within:ring-[#FFFFFF]';
  const searchIconColor = isDark ? 'text-[#A1A1AA]' : 'text-[#555555]';
  const searchInputText = isDark
    ? 'text-[#F4F4F5] placeholder:text-[#8E8E99]'
    : 'text-[#111111] placeholder:text-[#555555]';
  const qrBtnClass = isDark
    ? 'text-[#F87171] hover:bg-[#2B1318] active:bg-[#3B1820]'
    : 'text-[#B01E23] hover:bg-[#FBEDED] active:bg-[#F5D0D0]';
  const locationStripClass = isLight
    ? 'bg-[#F8FAFC] border-t border-b border-[#E2E8F0]'
    : isDark
    ? 'bg-[#141418] border-t border-b border-[#27272F]'
    : 'bg-[#F5D9DD] border-b border-[#E8BDC4]';
  const locationTextClass = isDark
    ? 'text-[#F4F4F5]'
    : isLight
    ? 'text-[#111111]'
    : 'text-[#2B090D]';
  const locationChevronClass = isDark
    ? 'text-[#A1A1AA]'
    : isLight
    ? 'text-[#555555]'
    : 'text-[#6E323A]';
  const pinColorClass = isDark ? 'text-[#F87171]' : 'text-[#B01E23]';

  return (
    <>
      {/* Camada fixa opaca sob a barra de estado do iPhone */}
      <div
        data-theme-static="true"
        aria-hidden="true"
        className={`fixed top-0 left-0 right-0 h-[env(safe-area-inset-top)] ${headerBgClass} z-50 pointer-events-none transition-colors duration-200`}
      />

      <header
        data-theme-static="true"
        data-collapsed={collapsed ? 'true' : 'false'}
        data-transitioning={transitioning ? 'true' : 'false'}
        className={`shrink-0 sticky top-0 z-30 ${headerBgClass} ${headerTextClass} transition-colors duration-200`}
        style={{ fontFamily: "'Inter', sans-serif" }}
      >
        <div className={`${headerBgClass} zunet-header-safe-top px-4 transition-colors duration-200`}>
          {/* (a) Linha superior binária: grid 1fr (aberto, 100% nítido) -> 0fr (recolhido) */}
          <div
            className="zunet-header-collapse"
            onTransitionEnd={handleTransitionEnd}
          >
            <div
              ref={innerRef}
              aria-hidden={collapsed}
              inert={collapsed}
              className="zunet-header-collapse-inner"
            >
              <div className="grid grid-cols-[1fr_auto_1fr] items-center min-h-[60px] py-2">
                <div className="flex items-center justify-start">
                  <button
                    type="button"
                    onClick={onOpenMenu}
                    aria-label="Abrir menu"
                    className={`w-[44px] h-[44px] -ml-2 rounded-full transition-colors flex items-center justify-center shrink-0 ${iconBtnHoverClass}`}
                  >
                    <Menu className="w-[22px] h-[22px]" color={iconColor} strokeWidth={1.9} />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    applyCollapsedState(false);
                    onLogoClick?.();
                  }}
                  aria-label="Início ZUNET"
                  className="justify-self-center flex items-center justify-center shrink-0 select-none"
                >
                  <ZunetLogo size="xl" dark={!isLight} showWordmark={false} shimmer />
                </button>

                <div className="flex items-center justify-end -mr-2 shrink-0">
                  <button
                    type="button"
                    onClick={onOpenNotifications}
                    aria-label="Notificações"
                    className={`relative w-[44px] h-[44px] rounded-full transition-colors flex items-center justify-center shrink-0 ${iconBtnHoverClass}`}
                  >
                    <Bell className="w-[22px] h-[22px]" color={iconColor} strokeWidth={1.9} />
                    {unreadNotificationsCount > 0 ? (
                      <span
                        className={`absolute top-[4px] right-[4px] min-w-[18px] h-[18px] px-1 rounded-full bg-[#EF4444] text-[#FFFFFF] text-[10px] font-extrabold tabular-nums flex items-center justify-center ring-[1.5px] ${notifRingClass}`}
                      >
                        {unreadNotificationsCount > 9 ? '9+' : unreadNotificationsCount}
                      </span>
                    ) : (
                      <span
                        aria-hidden="true"
                        className={`absolute top-[8px] right-[8px] w-2.5 h-2.5 rounded-full bg-[#EF4444] ring-2 ${notifRingClass}`}
                      />
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={onOpenBag}
                    aria-label={`Sacola, ${bagCount} ${bagCount === 1 ? 'item' : 'itens'}`}
                    className={`relative w-[44px] h-[44px] rounded-full transition-colors flex items-center justify-center shrink-0 ${iconBtnHoverClass}`}
                  >
                    <ShoppingBag className="w-[22px] h-[22px]" color={iconColor} strokeWidth={1.9} />
                    <span
                      className={`absolute top-[4px] right-[4px] min-w-[18px] h-[18px] px-1 rounded-full text-[10.5px] font-extrabold tabular-nums flex items-center justify-center ${bagBadgeClass}`}
                    >
                      {bagCount > 99 ? '99+' : bagCount}
                    </span>
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* (b) Barra de pesquisa sempre visível (sobe sem salto de layout) */}
          <div className="pt-1 pb-3.5">
            <div
              className={`rounded-full h-[48px] pl-4 pr-2 flex items-center gap-2.5 transition-all ${searchShellClass}`}
            >
              <Search className={`w-5 h-5 shrink-0 ${searchIconColor}`} strokeWidth={1.9} />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder="Buscar loja, produto ou serviço"
                aria-label="Buscar loja, produto ou serviço"
                className={`w-full min-w-0 text-[15px] focus:outline-none bg-transparent ${searchInputText}`}
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => onSearchChange('')}
                  aria-label="Limpar busca"
                  className={`w-[34px] h-[34px] rounded-full flex items-center justify-center shrink-0 ${
                    isDark
                      ? 'text-[#A1A1AA] hover:bg-[#272731]'
                      : 'text-[#555555] hover:bg-[#F3F4F6]'
                  }`}
                >
                  <X className="w-4 h-4" />
                </button>
              )}
              <button
                type="button"
                onClick={onOpenQr}
                aria-label="Ler código QR"
                className={`w-[38px] h-[38px] rounded-full flex items-center justify-center transition-colors shrink-0 ${qrBtnClass}`}
              >
                <QrCode className="w-[18px] h-[18px]" strokeWidth={2} />
              </button>
            </div>
          </div>
        </div>

        {/* (c) Faixa de localização sempre visível (cidade + loop de frases mantido) */}
        <div
          className={`px-4 py-1.5 flex items-center justify-between gap-2 transition-colors duration-200 ${locationStripClass}`}
        >
          <button
            type="button"
            onClick={onOpenCityPicker}
            className={`h-[44px] inline-flex items-center gap-1.5 min-w-0 text-[16px] font-semibold group p-0 ${locationTextClass}`}
          >
            <MapPin className={`w-5 h-5 shrink-0 ${pinColorClass}`} strokeWidth={1.9} />
            <span className="truncate">{cityName}</span>
            <ChevronDown
              className={`w-4 h-4 shrink-0 transition-transform group-hover:translate-y-0.5 ${locationChevronClass}`}
            />
          </button>

          {tickerNode}
        </div>
      </header>
    </>
  );
}
