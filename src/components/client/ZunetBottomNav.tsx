import React from 'react';
import { Home, Search, Plus, ShoppingBag, User } from 'lucide-react';
import { useZunetTheme } from '../../context/ThemeContext';

interface BottomNavProps {
  activeTab: 'inicio' | 'busca' | 'sacola' | 'perfil';
  onTabChange: (tab: 'inicio' | 'busca' | 'sacola' | 'perfil') => void;
  onQuickAction: () => void;
  bagCount?: number;
}

export function ZunetBottomNav({
  activeTab,
  onTabChange,
  onQuickAction,
  bagCount = 0,
}: BottomNavProps) {
  const { theme } = useZunetTheme();
  const isDark = theme === 'escuro';
  const isRed = theme === 'vermelho';

  const navSurfaceClass = isDark
    ? 'bg-[#111115] border-t border-[#27272F]'
    : isRed
    ? 'bg-[#FFF3F4] border-t border-[#EBC3C9]'
    : 'bg-[#FFFFFF] border-t border-[#E4E4E7]';

  const activeColorClass = isDark
    ? 'text-[#F87171] font-semibold'
    : 'text-[#B01E23] font-semibold';

  const inactiveColorClass = isDark
    ? 'text-[#A1A1AA] hover:text-[#F4F4F5] font-medium'
    : isRed
    ? 'text-[#6E323A] hover:text-[#2B090D] font-medium'
    : 'text-[#555555] hover:text-[#111111] font-medium';

  const fabBorderClass = isDark
    ? 'border-[#111115] bg-[#D92D36] hover:bg-[#B91C1C]'
    : isRed
    ? 'border-[#FFF3F4] bg-[#B01E23] hover:bg-[#8E1519]'
    : 'border-[#FFFFFF] bg-[#B01E23] hover:bg-[#96181D]';

  const fabLabelClass = isDark ? 'text-[#F87171]' : 'text-[#B01E23]';

  return (
    <nav
      data-theme-static="true"
      aria-label="Navegação principal"
      style={{ fontFamily: "'Inter', sans-serif" }}
      className={`relative shrink-0 z-40 w-full pb-[max(12px,env(safe-area-inset-bottom))] transition-colors duration-200 ${navSurfaceClass}`}
    >
      <div className="mx-auto grid h-[72px] max-w-md grid-cols-5 items-start pt-2.5">
        {/* Aba 1: Início */}
        <button
          type="button"
          onClick={() => onTabChange('inicio')}
          className={`flex flex-col items-center justify-center gap-[3px] transition-colors ${
            activeTab === 'inicio' ? activeColorClass : inactiveColorClass
          }`}
        >
          <Home className="w-6 h-6" strokeWidth={1.9} />
          <span className="text-[11px] leading-none">Início</span>
        </button>

        {/* Aba 2: Busca */}
        <button
          type="button"
          onClick={() => onTabChange('busca')}
          className={`flex flex-col items-center justify-center gap-[3px] transition-colors ${
            activeTab === 'busca' ? activeColorClass : inactiveColorClass
          }`}
        >
          <Search className="w-6 h-6" strokeWidth={1.9} />
          <span className="text-[11px] leading-none">Busca</span>
        </button>

        {/* Centro: Botão Circular Elevado (+) + rótulo Orçamento */}
        <div className="flex flex-col items-center justify-center gap-[3px] -mt-[30px]">
          <button
            type="button"
            onClick={onQuickAction}
            aria-label="Pedir orçamento"
            className={`w-14 h-14 rounded-full border-4 text-[#FFFFFF] flex items-center justify-center transition-transform duration-150 active:scale-95 shadow-sm ${fabBorderClass}`}
          >
            <Plus className="w-[26px] h-[26px]" strokeWidth={1.9} />
          </button>
          <span className={`text-[11px] font-semibold leading-none ${fabLabelClass}`}>
            Orçamento
          </span>
        </div>

        {/* Aba 3: Sacola */}
        <button
          type="button"
          onClick={() => onTabChange('sacola')}
          className={`relative flex flex-col items-center justify-center gap-[3px] transition-colors ${
            activeTab === 'sacola' ? activeColorClass : inactiveColorClass
          }`}
        >
          <div className="relative">
            <ShoppingBag className="w-6 h-6" strokeWidth={1.9} />
            {bagCount > 0 && (
              <span className="absolute -top-1.5 -right-2 min-w-[16px] h-[16px] px-1 rounded-full bg-[#B01E23] text-[#FFFFFF] text-[10px] font-bold flex items-center justify-center leading-none">
                {bagCount > 99 ? '99+' : bagCount}
              </span>
            )}
          </div>
          <span className="text-[11px] leading-none">Sacola</span>
        </button>

        {/* Aba 4: Perfil */}
        <button
          type="button"
          onClick={() => onTabChange('perfil')}
          className={`flex flex-col items-center justify-center gap-[3px] transition-colors ${
            activeTab === 'perfil' ? activeColorClass : inactiveColorClass
          }`}
        >
          <User className="w-6 h-6" strokeWidth={1.9} />
          <span className="text-[11px] leading-none">Perfil</span>
        </button>
      </div>
    </nav>
  );
}
