import React from 'react';
import { Home, Search, Plus, ShoppingBag, User } from 'lucide-react';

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
  return (
    <nav
      aria-label="Navegação principal"
      className="relative shrink-0 z-40 w-full border-t border-gray-200 bg-white shadow-[0_-4px_20px_rgba(0,0,0,0.05)] pb-[max(0px,calc(env(safe-area-inset-bottom,0px)-10px))]"
    >
      <div className="mx-auto grid h-16 max-w-md grid-cols-5 items-end">
        {/* Aba 1: Início */}
        <button
          type="button"
          onClick={() => onTabChange('inicio')}
          className={`flex h-full flex-col items-center justify-center gap-1 transition-colors ${
            activeTab === 'inicio'
              ? 'text-[#991B1B] font-semibold'
              : 'text-gray-500 hover:text-gray-800 font-medium'
          }`}
        >
          <Home className="w-[22px] h-[22px]" strokeWidth={activeTab === 'inicio' ? 2.4 : 2} />
          <span className="text-[11px] leading-none">Início</span>
        </button>

        {/* Aba 2: Busca */}
        <button
          type="button"
          onClick={() => onTabChange('busca')}
          className={`flex h-full flex-col items-center justify-center gap-1 transition-colors ${
            activeTab === 'busca'
              ? 'text-[#991B1B] font-semibold'
              : 'text-gray-500 hover:text-gray-800 font-medium'
          }`}
        >
          <Search className="w-[22px] h-[22px]" strokeWidth={activeTab === 'busca' ? 2.4 : 2} />
          <span className="text-[11px] leading-none">Busca</span>
        </button>

        {/* Centro: Botão Circular Elevado (+) */}
        <div className="flex h-full items-center justify-center">
          <button
            type="button"
            onClick={onQuickAction}
            aria-label="Solicitar orçamento rápido"
            className="w-14 h-14 -mt-6 rounded-full bg-gradient-to-b from-[#B91C1C] to-[#991B1B] hover:from-[#DC2626] hover:to-[#991B1B] text-white ring-4 ring-white shadow-lg shadow-red-950/35 flex items-center justify-center transition-all duration-150 active:scale-90"
          >
            <Plus className="w-7 h-7 stroke-[2.5]" />
          </button>
        </div>

        {/* Aba 3: Sacola */}
        <button
          type="button"
          onClick={() => onTabChange('sacola')}
          className={`relative flex h-full flex-col items-center justify-center gap-1 transition-colors ${
            activeTab === 'sacola'
              ? 'text-[#991B1B] font-semibold'
              : 'text-gray-500 hover:text-gray-800 font-medium'
          }`}
        >
          <div className="relative">
            <ShoppingBag
              className="w-[22px] h-[22px]"
              strokeWidth={activeTab === 'sacola' ? 2.4 : 2}
            />
            {bagCount > 0 && (
              <span className="absolute -top-1.5 -right-2 min-w-[16px] h-[16px] px-1 rounded-full bg-[#991B1B] text-white text-[10px] font-bold flex items-center justify-center leading-none">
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
          className={`flex h-full flex-col items-center justify-center gap-1 transition-colors ${
            activeTab === 'perfil'
              ? 'text-[#991B1B] font-semibold'
              : 'text-gray-500 hover:text-gray-800 font-medium'
          }`}
        >
          <User className="w-[22px] h-[22px]" strokeWidth={activeTab === 'perfil' ? 2.4 : 2} />
          <span className="text-[11px] leading-none">Perfil</span>
        </button>
      </div>
    </nav>
  );
}
