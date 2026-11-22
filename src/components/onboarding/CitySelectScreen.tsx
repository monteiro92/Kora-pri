import React, { useMemo, useState } from 'react';
import {
  Check,
  ChevronLeft,
  Crosshair,
  Loader2,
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

function haversineKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

export function CitySelectScreen({
  onContinue,
  onOpenClientApp,
  onBack,
}: CitySelectScreenProps) {
  const { state, currentUser, selectCity, enterGuestMode } = useKora();

  const [pickedCityId, setPickedCityId] = useState<string | null>(
    state.selectedCityId
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [locating, setLocating] = useState(false);
  const [comingSoonCityLabel, setComingSoonCityLabel] = useState<string | null>(null);
  const [locationFeedback, setLocationFeedback] = useState<{
    type: 'success' | 'info';
    text: string;
  } | null>(null);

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

  const openClientWithCity = (city: City) => {
    setPickedCityId(city.id);
    setSearchQuery('');
    setLocating(false);
    selectCity(city.id);
    if (!currentUser) {
      enterGuestMode();
    }
    if (onOpenClientApp) {
      onOpenClientApp();
    } else {
      onContinue();
    }
  };

  const handleUseLocation = () => {
    setLocationFeedback(null);
    const availableCities = state.cities.filter((c) => c.available);

    if (availableCities.length === 0) {
      setLocationFeedback({
        type: 'info',
        text: 'Nenhuma cidade atendida disponível no momento.',
      });
      return;
    }

    if (!navigator.geolocation) {
      openClientWithCity(availableCities[0]);
      return;
    }

    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const { latitude, longitude } = position.coords;
        let nearest = availableCities[0];
        let minDistance = haversineKm(
          latitude,
          longitude,
          nearest.lat,
          nearest.lng
        );

        for (let i = 1; i < availableCities.length; i += 1) {
          const dist = haversineKm(
            latitude,
            longitude,
            availableCities[i].lat,
            availableCities[i].lng
          );
          if (dist < minDistance) {
            minDistance = dist;
            nearest = availableCities[i];
          }
        }

        openClientWithCity(nearest);
      },
      () => {
        openClientWithCity(availableCities[0]);
      },
      { enableHighAccuracy: false, timeout: 4000, maximumAge: 60000 }
    );
  };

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
            Qual é a sua cidade?
          </h1>
          <p className="text-[14px] text-[#52525B] mt-1 leading-relaxed">
            Mostramos as lojas e assistências perto de você.
          </p>

          <button
            type="button"
            onClick={handleUseLocation}
            disabled={locating}
            className="mt-4 w-full h-[46px] px-4 rounded-xl border border-[#E4E4E7] bg-[#FFFFFF] hover:bg-[#F8F8F9] text-[14px] font-bold text-[#09090B] flex items-center justify-center gap-2 transition-colors disabled:opacity-65"
          >
            {locating ? (
              <Loader2
                size={18}
                strokeWidth={2}
                className="text-[#A62632] animate-spin"
              />
            ) : (
              <Crosshair
                size={18}
                strokeWidth={2}
                className="text-[#A62632]"
              />
            )}
            <span>
              {locating ? 'Localizando...' : 'Usar minha localização'}
            </span>
          </button>

          {locationFeedback && (
            <div
              className={`mt-2.5 rounded-xl px-3.5 py-2.5 text-[13px] font-medium border ${
                locationFeedback.type === 'success'
                  ? 'bg-[#FDF2F3] border-[#A62632]/25 text-[#A62632]'
                  : 'bg-[#F4F4F5] border-[#E4E4E7] text-[#52525B]'
              }`}
            >
              {locationFeedback.text}
            </div>
          )}

          {/* Campo Buscar cidade */}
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
              const isBalsas =
                city.id === 'city-balsas-ma' ||
                (city.name
                  .normalize('NFD')
                  .replace(/[\u0300-\u036f]/g, '')
                  .trim()
                  .toLowerCase() === 'balsas' &&
                  city.uf.toUpperCase() === 'MA');
              const isComingSoon = !isBalsas || !city.available;
              const selected = !isComingSoon && pickedCity?.id === city.id;
              return (
                <button
                  key={city.id}
                  type="button"
                  onClick={() => {
                    if (isComingSoon) {
                      setComingSoonCityLabel(`${city.name} - ${city.uf}`);
                      return;
                    }
                    setPickedCityId(city.id);
                    setLocationFeedback(null);
                  }}
                  className={`w-full min-h-[62px] px-4 py-3 rounded-2xl border flex items-center justify-between gap-3 text-left transition-colors ${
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
                        {city.name} - {city.uf}
                      </div>
                      <div className="mt-0.5">
                        {!isComingSoon ? (
                          <span className="inline-block text-[12px] font-semibold text-[#A62632]">
                            Disponível
                          </span>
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
            const balsas = state.cities.find((c) => c.id === 'city-balsas-ma');
            if (balsas) {
              setPickedCityId(balsas.id);
              selectCity(balsas.id);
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
                const balsas = state.cities.find((c) => c.id === 'city-balsas-ma');
                if (balsas) {
                  setPickedCityId(balsas.id);
                  selectCity(balsas.id);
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
