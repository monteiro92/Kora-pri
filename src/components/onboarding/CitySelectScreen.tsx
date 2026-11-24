import React, { useMemo, useState } from 'react';
import {
  Check,
  ChevronLeft,
  MapPin,
  Search,
  X,
} from 'lucide-react';
import { useKora } from '../../context/KoraContext';
import { City } from '../../types';
import { EmptyState, KoraLogo, MobileShell } from '../BrandUI';

interface CitySelectScreenProps {
  onContinue: () => void;
  onOpenClientApp?: () => void;
  onBack?: () => void;
}

export function CitySelectScreen({
  onContinue,
  onBack,
}: CitySelectScreenProps) {
  const { state, selectCity } = useKora();

  const [pickedCityId, setPickedCityId] = useState<string | null>(
    state.selectedCityId ?? 'city-balsas-ma'
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [comingSoonCityLabel, setComingSoonCityLabel] = useState<string | null>(null);

  const filteredCities = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return state.cities;
    return state.cities.filter((city) => {
      const full = `${city.name} - ${city.uf}`.toLowerCase();
      return (
        city.name.toLowerCase().includes(q) ||
        city.uf.toLowerCase().includes(q) ||
        full.includes(q)
      );
    });
  }, [state.cities, searchQuery]);

  const pickedCity: City | null = useMemo(
    () =>
      state.cities.find((c) => c.id === pickedCityId && c.available) ?? null,
    [state.cities, pickedCityId]
  );

  const handleConfirm = () => {
    if (!pickedCity) return;
    selectCity(pickedCity.id);
    onContinue();
  };

  return (
    <MobileShell>
      <div className="flex-1 min-h-0 flex flex-col overflow-hidden bg-[#F8F8F9]">
        {/* Cabeçalho */}
        <div className="bg-[#FFFFFF] px-4 pt-[max(16px,env(safe-area-inset-top))] pb-4 border-b border-[#E4E4E7] shrink-0">
          <div className="flex items-center justify-between h-[44px]">
            <div className="flex items-center gap-1">
              {onBack && (
                <button
                  type="button"
                  onClick={onBack}
                  aria-label="Voltar"
                  className="w-[44px] h-[44px] -ml-2.5 flex items-center justify-center text-[#09090B]"
                >
                  <ChevronLeft size={22} strokeWidth={2} />
                </button>
              )}
              <KoraLogo size="sm" />
            </div>
            <span className="text-[11px] font-semibold text-[#52525B] bg-[#F4F4F5] px-2.5 py-1 rounded-full">
              zunet.com.br
            </span>
          </div>

          <h1 className="text-[22px] font-extrabold tracking-[-0.5px] text-[#09090B] mt-3 leading-tight">
            {state.cities.length === 1 ? 'Cidade ativa na ZUNET' : 'Qual é a sua cidade?'}
          </h1>
          <p className="text-[14px] text-[#52525B] mt-1 leading-relaxed">
            {state.cities.length === 1
              ? 'Operação ativa em Balsas - MA com cadastro automático de clientes, sem aprovação manual.'
              : 'Mostramos as lojas e assistências perto de você.'}
          </p>


          {/* Campo Buscar cidade (exibido quando houver mais de uma cidade) */}
          {state.cities.length > 1 && (
            <div className="flex items-center gap-2.5 h-[46px] mt-3 pl-4 pr-1.5 rounded-full bg-[#F4F4F5] border border-transparent focus-within:border-[#A62632] focus-within:bg-[#FFFFFF] transition-colors">
              <Search size={18} className="text-[#52525B] shrink-0" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Buscar cidade"
                aria-label="Buscar cidade"
                className="flex-1 min-w-0 bg-transparent border-0 text-[14.5px] text-[#09090B] placeholder:text-[#52525B] outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Limpar busca"
                  className="w-[44px] h-[44px] flex items-center justify-center text-[#52525B] shrink-0"
                >
                  <X size={18} />
                </button>
              )}
            </div>
          )}
        </div>

        {/* Lista de cidades */}
        <div className="flex-1 min-h-0 overflow-y-auto px-4 pt-3.5 pb-6 space-y-2.5">
          {filteredCities.length === 0 ? (
            <EmptyState
              icon={<MapPin size={22} />}
              title="Nenhuma cidade encontrada"
              description="Verifique a ortografia ou limpe a busca para ver as cidades disponíveis."
              action={
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="w-full h-[44px] rounded-xl bg-[#09090B] text-[#FFFFFF] text-[13px] font-bold"
                >
                  Mostrar todas
                </button>
              }
            />
          ) : (
            filteredCities.map((city) => {
              const isComingSoon = !city.available;
              const selected = !isComingSoon && pickedCity?.id === city.id;
              const cityFullLabel = `${city.name} - ${city.uf}`;
              const storesCount = state.stores.filter(
                (s) =>
                  s.status === 'ativa' &&
                  s.city.toLowerCase() === cityFullLabel.toLowerCase()
              ).length;
              return (
                <button
                  key={city.id}
                  type="button"
                  onClick={() => {
                    if (isComingSoon) {
                      setComingSoonCityLabel(cityFullLabel);
                      return;
                    }
                    setPickedCityId(city.id);
                  }}
                  className={`w-full min-h-[68px] px-4 py-3 rounded-2xl border flex items-center justify-between gap-3 text-left transition-colors ${
                    isComingSoon
                      ? 'bg-[#FFFFFF]/80 border-[#E4E4E7] hover:border-[#A62632]/40'
                      : selected
                      ? 'bg-[#FDF2F3] border-[#A62632]'
                      : 'bg-[#FFFFFF] border-[#E4E4E7] hover:border-[#09090B]/30'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                        selected
                          ? 'bg-[#A62632] text-[#FFFFFF]'
                          : !isComingSoon
                          ? 'bg-[#F4F4F5] text-[#09090B]'
                          : 'bg-[#F4F4F5] text-[#52525B]'
                      }`}
                    >
                      <MapPin size={18} strokeWidth={2} />
                    </div>
                    <div className="min-w-0">
                      <div className="text-[15px] font-bold text-[#09090B] truncate">
                        {cityFullLabel}
                      </div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        {!isComingSoon ? (
                          <>
                            <span className="inline-block text-[12px] font-semibold text-[#065F46]">
                              Cidade ativa
                            </span>
                            <span className="text-[12px] text-[#52525B]">
                              ·{' '}
                              {storesCount > 0
                                ? `${storesCount} ${storesCount === 1 ? 'loja disponível' : 'lojas disponíveis'}`
                                : 'Lojas disponíveis: Em breve'}
                            </span>
                          </>
                        ) : (
                          <span className="inline-block text-[12px] font-semibold text-[#52525B]">
                            Em breve
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {!isComingSoon && selected ? (
                    <span className="w-7 h-7 rounded-full bg-[#A62632] text-[#FFFFFF] flex items-center justify-center shrink-0">
                      <Check size={16} strokeWidth={2.5} />
                    </span>
                  ) : isComingSoon ? (
                    <span className="px-2.5 py-1 rounded-full bg-[#F4F4F5] text-[#52525B] text-[11px] font-semibold shrink-0">
                      Em breve
                    </span>
                  ) : null}
                </button>
              );
            })
          )}

          <div className="rounded-2xl bg-[#FFFFFF] border border-[#E4E4E7] p-3.5 text-[12.5px] text-[#52525B] leading-relaxed">
            <strong className="text-[#09090B]">Balsas - MA:</strong> cadastro automático de clientes, sem aprovação manual, mesmo com 0 lojas. Lojas disponíveis: <strong className="text-[#09090B]">Em breve</strong>.
          </div>
        </div>

        {/* Rodapé fixo */}
        <div className="shrink-0 w-full px-4 pt-3 pb-[calc(18px+env(safe-area-inset-bottom))] bg-[#FFFFFF] border-t border-[#E4E4E7]">
          <button
            type="button"
            disabled={!pickedCity}
            onClick={handleConfirm}
            className="w-full h-[50px] rounded-xl bg-[#A62632] hover:bg-[#851D27] text-[#FFFFFF] text-[15px] font-bold transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
          >
            Continuar
          </button>
        </div>
      </div>

      {comingSoonCityLabel && (
        <div
          onClick={() => {
            setComingSoonCityLabel(null);
            if (!pickedCity) {
              const fallback = state.cities.find((c) => c.available);
              if (fallback) {
                setPickedCityId(fallback.id);
                selectCity(fallback.id);
              }
            }
          }}
          className="fixed inset-0 sm:absolute sm:inset-0 bg-[#09090B]/55 z-50 flex items-center justify-center p-5"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-labelledby="city-select-coming-soon-title"
            className="w-full max-w-[330px] bg-[#FFFFFF] border border-[#E4E4E7] rounded-3xl p-6 text-center shadow-xl"
          >
            <div className="inline-flex items-center justify-center gap-1.5 px-3 py-1 rounded-full bg-[#FDF2F3] text-[#A62632] text-[13px] font-bold">
              <span aria-hidden="true">📍</span>
              <span>{comingSoonCityLabel}</span>
            </div>

            <h3
              id="city-select-coming-soon-title"
              className="mt-3 text-[20px] font-extrabold text-[#09090B] tracking-[-0.4px]"
            >
              Em breve!
            </h3>

            <p className="mt-2 text-[14px] text-[#52525B] leading-relaxed">
              Estamos preparando nossa chegada à sua cidade. Aguarde novidades!
            </p>

            <button
              type="button"
              onClick={() => {
                setComingSoonCityLabel(null);
                if (!pickedCity) {
                  const fallback = state.cities.find((c) => c.available);
                  if (fallback) {
                    setPickedCityId(fallback.id);
                    selectCity(fallback.id);
                  }
                }
              }}
              className="mt-5 w-full h-[46px] rounded-xl bg-[#A62632] hover:bg-[#851D27] text-[#FFFFFF] text-[14px] font-bold transition-colors"
            >
              Entendi
            </button>
          </div>
        </div>
      )}
    </MobileShell>
  );
}
