import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Bell,
  ChevronDown,
  CircleUserRound,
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
  cityUf?: string;
  bagCount?: number;
  unreadNotificationsCount?: number;
  headerTheme?: ZunetHeaderTheme;
  onOpenMenu?: () => void;
  onLogoClick?: () => void;
  onOpenNotifications?: () => void;
  onOpenBag?: () => void;
  onOpenProfile?: () => void;
  onOpenQr?: () => void;
  onOpenCityPicker?: () => void;
  tickerNode?: React.ReactNode;
  scrollContainerRef?: React.RefObject<HTMLElement | null>;
}

export function ZunetScrollHeader({
  searchQuery,
  onSearchChange,
  cityName = 'Balsas',
  cityUf = 'MA',
  bagCount = 0,
  unreadNotificationsCount = 0,
  headerTheme,
  onOpenMenu,
  onLogoClick,
  onOpenNotifications,
  onOpenBag,
  onOpenProfile,
  onOpenQr,
  onOpenCityPicker,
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

      if (y <= 8 || delta < -6) {
        if (collapsedRef.current) {
          blockCollapseUntilRef.current = performance.now() + 250;
          applyCollapsedState(false);
        }
        return;
      }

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
    ? 'bg-[#FFFFFF] border-b border-[#E2E8F0]'
    : isDark
    ? 'bg-[#09090B] border-b border-[#27272F]'
    : 'bg-[#B01E23]';
  const headerSurfaceClass = isLight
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
    ? 'bg-[#FFFFFF] border border-[#2E2E3A] focus-within:ring-2 focus-within:ring-[#D92D36]/40'
    : 'bg-[#FFFFFF] focus-within:ring-2 focus-within:ring-[#FFFFFF]';
  const searchInputText = 'text-[#111111] placeholder:text-[#71717A]';
  const searchRightIconClass = 'text-[#B01E23]';
  const qrBtnClass = 'text-[#71717A] hover:text-[#B01E23] hover:bg-[#FBEDED] active:bg-[#F5D0D0]';
  const locationHoverClass = isLight
    ? 'hover:bg-[#F8FAFC] active:bg-[#F1F5F9]'
    : isDark
    ? 'hover:bg-[#18181B] active:bg-[#27272A]'
    : 'hover:bg-[#9E1A1F] active:bg-[#8E1519]';
  const locationChevronClass = isLight ? 'text-[#52525B]' : 'text-[#FFFFFF]/90';
  const pinColorClass = isLight ? 'text-[#B01E23]' : 'text-[#FFFFFF]';
  const regionLabel = cityUf ? `Região de ${cityName}/${cityUf}` : `Região de ${cityName}`;

  return (
    <>
      {/* Camada fixa opaca sob a barra de estado do iPhone */}
      <div
        data-theme-static="true"
        aria-hidden="true"
        className={`fixed top-0 left-0 right-0 h-[env(safe-area-inset-top)] ${headerSurfaceClass} z-50 pointer-events-none transition-colors duration-200`}
      />

      <header
        data-theme-static="true"
        data-collapsed={collapsed ? 'true' : 'false'}
        data-transitioning={transitioning ? 'true' : 'false'}
        className={`shrink-0 sticky top-0 z-30 ${headerBgClass} ${headerTextClass} transition-colors duration-200`}
      >
        <div className={`${headerSurfaceClass} zunet-header-safe-top px-4 transition-colors duration-200`}>
          {/* (a) Linha superior estilo vitrine: Menu + Marca à esquerda, 3 ações à direita */}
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
              <div className="flex items-center justify-between min-h-[56px] py-1.5 gap-2">
                <div className="flex items-center gap-1.5 min-w-0">
                  <button
                    type="button"
                    onClick={onOpenMenu}
                    aria-label="Abrir menu"
                    className={`w-[42px] h-[42px] -ml-2 rounded-full transition-colors flex items-center justify-center shrink-0 ${iconBtnHoverClass}`}
                  >
                    <Menu className="w-[24px] h-[24px]" color={iconColor} strokeWidth={2} />
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      applyCollapsedState(false);
                      onLogoClick?.();
                    }}
                    aria-label="Início ZUNET"
                    className="flex items-center shrink-0 select-none py-1"
                  >
                    <ZunetLogo size="md" dark={!isLight} showWordmark={false} shimmer />
                  </button>
                </div>

                <div className="flex items-center justify-end gap-0.5 -mr-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={onOpenNotifications}
                    aria-label="Notificações"
                    className={`relative w-[42px] h-[42px] rounded-full transition-colors flex items-center justify-center shrink-0 ${iconBtnHoverClass}`}
                  >
                    <Bell className="w-[23px] h-[23px]" color={iconColor} strokeWidth={1.9} />
                    {unreadNotificationsCount > 0 && (
                      <span
                        className={`absolute top-[4px] right-[4px] min-w-[18px] h-[18px] px-1 rounded-full bg-[#EF4444] text-[#FFFFFF] text-[12px] font-semibold tabular-nums flex items-center justify-center ring-[1.5px] ${notifRingClass}`}
                      >
                        {unreadNotificationsCount > 9 ? '9+' : unreadNotificationsCount}
                      </span>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={onOpenBag}
                    aria-label={`Sacola, ${bagCount} ${bagCount === 1 ? 'item' : 'itens'}`}
                    className={`relative w-[42px] h-[42px] rounded-full transition-colors flex items-center justify-center shrink-0 ${iconBtnHoverClass}`}
                  >
                    <ShoppingBag className="w-[23px] h-[23px]" color={iconColor} strokeWidth={1.9} />
                    <span
                      className={`absolute top-[3px] right-[3px] min-w-[19px] h-[19px] px-1 rounded-full text-[12px] font-semibold tabular-nums flex items-center justify-center shadow-xs ${bagBadgeClass}`}
                    >
                      {bagCount > 99 ? '99+' : bagCount}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={onOpenProfile}
                    aria-label="Minha conta"
                    className={`w-[42px] h-[42px] rounded-full transition-colors flex items-center justify-center shrink-0 ${iconBtnHoverClass}`}
                  >
                    <CircleUserRound className="w-[24px] h-[24px]" color={iconColor} strokeWidth={1.9} />
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* (b) Barra de pesquisa arredondada com lupa destacada à direita */}
          <div className="pt-1 pb-2">
            <div
              className={`rounded-[14px] h-[48px] pl-4 pr-2 flex items-center gap-1.5 transition-all ${searchShellClass}`}
            >
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder="Buscar na ZUNET"
                aria-label="Buscar na ZUNET"
                className={`w-full min-w-0 text-[15px] font-normal focus:outline-none bg-transparent ${searchInputText}`}
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => onSearchChange('')}
                  aria-label="Limpar busca"
                  className="w-[34px] h-[34px] rounded-full flex items-center justify-center shrink-0 text-[#555555] hover:bg-[#F3F4F6]"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
              {onOpenQr && (
                <button
                  type="button"
                  onClick={onOpenQr}
                  aria-label="Ler código QR"
                  className={`w-[36px] h-[36px] rounded-full flex items-center justify-center transition-colors shrink-0 ${qrBtnClass}`}
                >
                  <QrCode className="w-[18px] h-[18px]" strokeWidth={2} />
                </button>
              )}
              <span
                aria-hidden="true"
                className={`w-[36px] h-[36px] flex items-center justify-center shrink-0 ${searchRightIconClass}`}
              >
                <Search className="w-[21px] h-[21px]" strokeWidth={2.2} />
              </span>
            </div>
          </div>

          {/* (c) Linha de localização integrada na mesma cor do topo */}
          <div className="pb-2">
            <button
              type="button"
              onClick={onOpenCityPicker}
              className={`w-full h-[38px] -mx-1 px-1 rounded-lg flex items-center justify-between gap-2 text-[14px] font-normal transition-colors ${headerTextClass} ${locationHoverClass}`}
            >
              <span className="inline-flex items-center gap-2 min-w-0">
                <MapPin className={`w-[19px] h-[19px] shrink-0 ${pinColorClass}`} strokeWidth={2} />
                <span className="truncate">{regionLabel}</span>
              </span>
              <ChevronDown
                className={`w-[19px] h-[19px] shrink-0 ${locationChevronClass}`}
                strokeWidth={2}
              />
            </button>
          </div>
        </div>
      </header>
    </>
  );
}

