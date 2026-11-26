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
  scrollContainerRef?: React.RefObject<HTMLElement | null>;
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
  scrollContainerRef,
}: ZunetScrollHeaderProps) {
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

  return (
    <>
      {/* Camada fixa opaca sob a barra de estado do iPhone (sem degradê, sem rgba, sem backdrop-filter) */}
      <div
        aria-hidden="true"
        className="fixed top-0 left-0 right-0 h-[env(safe-area-inset-top)] bg-[#B91C1C] z-50 pointer-events-none"
      />

      <header
        data-collapsed={collapsed ? 'true' : 'false'}
        data-transitioning={transitioning ? 'true' : 'false'}
        className="shrink-0 sticky top-0 z-30 bg-[#B91C1C] text-[#FFFFFF]"
      >
        <div className="bg-[#B91C1C] zunet-header-safe-top px-4">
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
              <div className="grid grid-cols-[1fr_auto_1fr] items-center min-h-[64px] py-2">
                <div className="flex items-center justify-start">
                  <button
                    type="button"
                    onClick={onOpenMenu}
                    aria-label="Abrir menu"
                    className="w-[44px] h-[44px] my-1 -ml-1 rounded-full hover:bg-[#A61919] active:bg-[#991B1B] transition-colors flex items-center justify-center text-[#FFFFFF] shrink-0"
                  >
                    <Menu className="w-6 h-6" color="#FFFFFF" strokeWidth={2.1} />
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
                  <ZunetLogo size="xl" dark showWordmark={false} />
                </button>

                <div className="flex items-center justify-end -mr-1 shrink-0">
                  <button
                    type="button"
                    onClick={onOpenNotifications}
                    aria-label="Notificações"
                    className="relative w-[44px] h-[44px] m-1 rounded-full hover:bg-[#A61919] active:bg-[#991B1B] transition-colors flex items-center justify-center text-[#FFFFFF] shrink-0"
                  >
                    <Bell className="w-[22px] h-[22px]" color="#FFFFFF" strokeWidth={1.9} />
                    {unreadNotificationsCount > 0 ? (
                      <span className="absolute top-[2px] right-[2px] min-w-[18px] h-[18px] px-1 rounded-full bg-[#EF4444] text-[#FFFFFF] text-[10px] font-extrabold tabular-nums flex items-center justify-center ring-[1.5px] ring-[#B91C1C]">
                        {unreadNotificationsCount > 9 ? '9+' : unreadNotificationsCount}
                      </span>
                    ) : (
                      <span
                        aria-hidden="true"
                        className="absolute top-[6px] right-[6px] w-2.5 h-2.5 rounded-full bg-[#EF4444] ring-2 ring-[#B91C1C]"
                      />
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={onOpenBag}
                    aria-label={`Sacola (${bagCount})`}
                    className="relative w-[44px] h-[44px] m-1 rounded-full hover:bg-[#A61919] active:bg-[#991B1B] transition-colors flex items-center justify-center text-[#FFFFFF] shrink-0"
                  >
                    <ShoppingBag className="w-[22px] h-[22px]" color="#FFFFFF" strokeWidth={1.9} />
                    <span className="absolute top-[2px] right-[2px] min-w-[18px] h-[18px] px-1 rounded-full bg-[#FFFFFF] text-[#B91C1C] text-[10.5px] font-extrabold tabular-nums flex items-center justify-center">
                      {bagCount > 99 ? '99+' : bagCount}
                    </span>
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* (b) Barra de pesquisa sempre visível (sobe sem salto de layout) */}
          <div className="pt-1.5 pb-3">
            <div className="bg-[#FFFFFF] rounded-full h-[44px] pl-3.5 pr-1.5 flex items-center gap-2 focus-within:ring-2 focus-within:ring-[#FFFFFF] transition-shadow">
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
                className="w-[36px] h-[36px] rounded-full flex items-center justify-center text-[#B91C1C] hover:bg-[#FDF2F2] active:bg-[#FEE2E2] transition-colors shrink-0"
              >
                <QrCode className="w-[18px] h-[18px]" strokeWidth={2.1} />
              </button>
            </div>
          </div>
        </div>

        {/* (c) Faixa de localização sempre visível (cidade + loop de frases) */}
        <div className="bg-[#FDF2F2] px-4 py-2 flex items-center justify-between gap-2 border-b border-[#F5D0D0]">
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
      </header>
    </>
  );
}
