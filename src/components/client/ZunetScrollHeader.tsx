import React from 'react';
import {
  Bell,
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
  searchQuery?: string;
  onSearchChange?: (val: string) => void;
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
  profileAvatarUrl?: string;
  profileName?: string;
  onOpenQr?: () => void;
  onOpenCityPicker?: () => void;
  tickerNode?: React.ReactNode;
  scrollContainerRef?: React.RefObject<HTMLElement | null>;
}

export function ZunetScrollHeader({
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
  profileAvatarUrl,
  profileName,
  onOpenCityPicker,
}: ZunetScrollHeaderProps) {
  const { theme: globalTheme } = useZunetTheme();
  const activeTheme = headerTheme ?? globalTheme;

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
        className={`shrink-0 sticky top-0 z-30 ${headerBgClass} ${headerTextClass} transition-colors duration-200`}
      >
        <div className={`${headerSurfaceClass} zunet-header-safe-top px-4 pb-1.5 transition-colors duration-200`}>
          <div className="flex items-center justify-between min-h-[52px] py-1 gap-2">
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
                onClick={() => onLogoClick?.()}
                aria-label="Início ZUNET"
                className="flex items-center shrink-0 select-none py-1"
              >
                <ZunetLogo size="md" dark={!isLight} showWordmark={false} shimmer />
              </button>
            </div>

            <div className="flex items-center justify-end gap-0.5 -mr-1.5 shrink-0">
              <button
                type="button"
                onClick={onOpenCityPicker}
                aria-label={regionLabel}
                title={regionLabel}
                className={`w-[42px] h-[42px] rounded-full transition-colors flex items-center justify-center shrink-0 ${iconBtnHoverClass}`}
              >
                <MapPin className="w-[22px] h-[22px]" color={iconColor} strokeWidth={1.9} />
              </button>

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
                {profileAvatarUrl ? (
                  <img
                    src={profileAvatarUrl}
                    alt={profileName ? `Foto de ${profileName}` : 'Foto de perfil'}
                    referrerPolicy="no-referrer"
                    className={`w-[30px] h-[30px] rounded-full object-cover ring-[1.5px] ${
                      isLight ? 'ring-[#0F172A]/20' : 'ring-[#FFFFFF]/85'
                    }`}
                  />
                ) : (
                  <CircleUserRound className="w-[24px] h-[24px]" color={iconColor} strokeWidth={1.9} />
                )}
              </button>
            </div>
          </div>
        </div>
      </header>
    </>
  );
}

interface ZunetSearchBarProps {
  searchQuery: string;
  onSearchChange: (val: string) => void;
  onOpenQr?: () => void;
  headerTheme?: ZunetHeaderTheme;
}

export function ZunetSearchBar({
  searchQuery,
  onSearchChange,
  onOpenQr,
  headerTheme,
}: ZunetSearchBarProps) {
  const { theme: globalTheme } = useZunetTheme();
  const activeTheme = headerTheme ?? globalTheme;
  const isDark = activeTheme === 'escuro';

  const searchShellClass = isDark
    ? 'bg-[#15151A] border border-[#2B2B36] focus-within:border-[#D92D36] focus-within:ring-2 focus-within:ring-[#D92D36]/30'
    : 'bg-[#FFFFFF] border border-[#E2E8F0] shadow-[0_2px_8px_rgba(15,23,42,0.04)] focus-within:border-[#B01E23] focus-within:ring-2 focus-within:ring-[#B01E23]/15';
  const searchInputText = isDark
    ? 'text-[#F4F4F5] placeholder:text-[#9393A0]'
    : 'text-[#111111] placeholder:text-[#71717A]';
  const searchRightIconClass = isDark ? 'text-[#F87171]' : 'text-[#B01E23]';
  const qrBtnClass = isDark
    ? 'text-[#A1A1AA] hover:text-[#F87171] hover:bg-[#2B1318] active:bg-[#3F1A22]'
    : 'text-[#71717A] hover:text-[#B01E23] hover:bg-[#FBEDED] active:bg-[#F5D0D0]';
  const clearBtnClass = isDark
    ? 'text-[#A1A1AA] hover:bg-[#27272A]'
    : 'text-[#555555] hover:bg-[#F3F4F6]';

  return (
    <div
      data-theme-static="true"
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
          className={`w-[34px] h-[34px] rounded-full flex items-center justify-center shrink-0 transition-colors ${clearBtnClass}`}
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
  );
}
