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
      className="isolate absolute left-0 right-0 bottom-0 z-30 bg-white border-t border-gray-200 shadow-[0_-4px_20px_rgba(0,0,0,0.05)] pt-2 px-2 pb-[env(safe-area-inset-bottom,0px)]"
    >
      <div className="max-w-md mx-auto grid grid-cols-5 items-end">
        {/* Aba 1: Início */}
        <button
          type="button"
          onClick={() => onTabChange('inicio')}
          className={`flex flex-col items-center justify-end gap-1 min-h-[54px] pt-1 pb-2 transition-colors ${
            activeTab === 'inicio'
              ? 'text-[#991B1B] font-semibold'
              : 'text-gray-500 hover:text-gray-800 font-medium'
          }`}
        >
          <Home className="w-[24px] h-[24px]" strokeWidth={activeTab === 'inicio' ? 2.3 : 2} />
          <span className="text-[11.5px] leading-none">Início</span>
        </button>

        {/* Aba 2: Busca */}
        <button
          type="button"
          onClick={() => onTabChange('busca')}
          className={`flex flex-col items-center justify-end gap-1 min-h-[54px] pt-1 pb-2 transition-colors ${
            activeTab === 'busca'
              ? 'text-[#991B1B] font-semibold'
              : 'text-gray-500 hover:text-gray-800 font-medium'
          }`}
        >
          <Search className="w-[24px] h-[24px]" strokeWidth={activeTab === 'busca' ? 2.3 : 2} />
          <span className="text-[11.5px] leading-none">Busca</span>
        </button>

        {/* Centro: Botão Circular Elevado (+) */}
        <div className="flex items-end justify-center min-h-[54px] pb-1">
          <button
            type="button"
            onClick={onQuickAction}
            aria-label="Pedir orçamento"
            className="-mt-8 w-[60px] h-[60px] rounded-full bg-[#991B1B] hover:bg-[#7F1D1D] text-white flex items-center justify-center border-[5px] border-white shadow-[0_10px_22px_rgba(143,38,32,0.35)] active:scale-95 transition-all"
          >
            <Plus className="w-7 h-7" strokeWidth={2.6} />
          </button>
        </div>

        {/* Aba 3: Sacola */}
        <button
          type="button"
          onClick={() => onTabChange('sacola')}
          className={`relative flex flex-col items-center justify-end gap-1 min-h-[54px] pt-1 pb-2 transition-colors ${
            activeTab === 'sacola'
              ? 'text-[#991B1B] font-semibold'
              : 'text-gray-500 hover:text-gray-800 font-medium'
          }`}
        >
          <div className="relative">
            <ShoppingBag
              className="w-[24px] h-[24px]"
              strokeWidth={activeTab === 'sacola' ? 2.3 : 2}
            />
            {bagCount > 0 && (
              <span className="absolute -top-1.5 -right-2 min-w-[16px] h-[16px] px-1 rounded-full bg-[#991B1B] text-white text-[10px] font-bold flex items-center justify-center leading-none">
                {bagCount > 99 ? '99+' : bagCount}
              </span>
            )}
          </div>
          <span className="text-[11.5px] leading-none">Sacola</span>
        </button>

        {/* Aba 4: Perfil */}
        <button
          type="button"
          onClick={() => onTabChange('perfil')}
          className={`flex flex-col items-center justify-end gap-1 min-h-[54px] pt-1 pb-2 transition-colors ${
            activeTab === 'perfil'
              ? 'text-[#991B1B] font-semibold'
              : 'text-gray-500 hover:text-gray-800 font-medium'
          }`}
        >
          <User className="w-[24px] h-[24px]" strokeWidth={activeTab === 'perfil' ? 2.3 : 2} />
          <span className="text-[11.5px] leading-none">Perfil</span>
        </button>
      </div>
    </nav>
  );
}
