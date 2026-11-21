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
      <div className="flex-1 min-h-0 flex flex-col overflow-hidden bg-[#FAFAFB]">
        {/* Cabeçalho */}
        <div className="bg-white px-4 pt-5 pb-4 border-b border-[#ECEDF0] shrink-0">
          <div className="flex items-center justify-between h-[44px]">
            <div className="flex items-center gap-1">
              {onBack && (
                <button
                  type="button"
                  onClick={onBack}
                  aria-label="Voltar"
                  className="w-[44px] h-[44px] -ml-2.5 flex items-center justify-center text-[#16181D]"
                >
                  <ChevronLeft size={22} strokeWidth={2} />
                </button>
              )}
              <KoraLogo size="sm" />
            </div>
            <span className="text-[11px] font-semibold text-[#5F6368] bg-[#F4F5F7] px-2.5 py-1 rounded-[8px]">
              Dados de exemplo
            </span>
          </div>

          <h1 className="text-[24px] font-extrabold tracking-[-0.6px] text-[#16181D] mt-3 leading-tight">
            Qual é a sua cidade?
          </h1>
          <p className="text-[14px] text-[#5F6368] mt-1 leading-relaxed">
            Mostramos as lojas e assistências perto de você.
          </p>

          <button
            type="button"
            onClick={handleUseLocation}
            disabled={locating}
            className="mt-4 w-full h-[48px] px-4 rounded-[14px] border border-[#E3E4E8] bg-white hover:bg-[#FAFAFB] text-[14px] font-bold text-[#16181D] flex items-center justify-center gap-2 transition-colors disabled:opacity-65"
          >
            {locating ? (
              <Loader2
                size={18}
                strokeWidth={2}
                className="text-[var(--brand)] animate-spin"
              />
            ) : (
              <Crosshair
                size={18}
                strokeWidth={2}
                className="text-[var(--brand)]"
              />
            )}
            <span>
              {locating ? 'Localizando...' : 'Usar minha localização'}
            </span>
          </button>

          {locationFeedback && (
            <div
              className={`mt-2.5 rounded-[12px] px-3.5 py-2.5 text-[13px] font-medium border ${
                locationFeedback.type === 'success'
                  ? 'bg-[#EAF6EE] border-[#BFE3CB] text-[#17692F]'
                  : 'bg-[#F4F5F7] border-[#E3E4E8] text-[#5F6368]'
              }`}
            >
              {locationFeedback.text}
            </div>
          )}

          {/* Campo Buscar cidade */}
          <div className="flex items-center gap-2.5 h-[48px] mt-3 pl-3.5 pr-1.5 rounded-[14px] bg-[#F4F5F7] border border-[#E3E4E8] focus-within:border-[var(--brand)] focus-within:bg-white transition-colors">
            <Search size={19} className="text-[#5F6368] shrink-0" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar cidade"
              aria-label="Buscar cidade"
              className="flex-1 min-w-0 bg-transparent border-0 text-[15px] text-[#16181D] placeholder:text-[#5F6368] outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Limpar busca"
                className="w-[44px] h-[44px] flex items-center justify-center text-[#5F6368] shrink-0"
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
                  className="w-full h-[44px] rounded-[12px] bg-[#16181D] text-white text-[13px] font-bold"
                >
                  Mostrar todas
                </button>
              }
            />
          ) : (
            filteredCities.map((city) => {
              const selected = pickedCity?.id === city.id;
              return (
                <button
                  key={city.id}
                  type="button"
                  disabled={!city.available}
                  onClick={() => {
                    if (!city.available) return;
                    setPickedCityId(city.id);
                    setLocationFeedback(null);
                  }}
                  className={`w-full min-h-[64px] px-4 py-3 rounded-[14px] border flex items-center justify-between gap-3 text-left transition-colors ${
                    !city.available
                      ? 'bg-white/75 border-[#ECEDF0] opacity-70 cursor-not-allowed'
                      : selected
                      ? 'bg-[var(--brand-soft)] border-[var(--brand)]'
                      : 'bg-white border-[#E3E4E8] hover:border-[#CFD2D9]'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`w-10 h-10 rounded-[12px] flex items-center justify-center shrink-0 ${
                        selected
                          ? 'bg-[var(--brand)] text-white'
                          : city.available
                          ? 'bg-[#F4F5F7] text-[#16181D]'
                          : 'bg-[#F4F5F7] text-[#5F6368]'
                      }`}
                    >
                      <MapPin size={18} strokeWidth={2} />
                    </div>
                    <div className="min-w-0">
                      <div className="text-[15px] font-bold text-[#16181D] truncate">
                        {city.name} - {city.uf}
                      </div>
                      <div className="mt-0.5">
                        {city.available ? (
                          <span className="inline-block text-[12px] font-semibold text-[#17692F]">
                            Disponível
                          </span>
                        ) : (
                          <span className="inline-block text-[12px] font-semibold text-[#5F6368]">
                            Em breve
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {city.available && selected ? (
                    <span className="w-7 h-7 rounded-full bg-[var(--brand)] text-white flex items-center justify-center shrink-0">
                      <Check size={16} strokeWidth={2.5} />
                    </span>
                  ) : !city.available ? (
                    <span className="px-2.5 py-1 rounded-[8px] bg-[#F4F5F7] text-[#5F6368] text-[11px] font-semibold shrink-0">
                      Em breve
                    </span>
                  ) : null}
                </button>
              );
            })
          )}
        </div>

        {/* Rodapé fixo */}
        <div className="shrink-0 w-full px-4 pt-3 pb-[max(1.25rem,env(safe-area-inset-bottom))] bg-white border-t border-[#ECEDF0]">
          <button
            type="button"
            disabled={!pickedCity}
            onClick={handleConfirm}
            className="w-full h-[52px] rounded-[14px] bg-[var(--brand)] hover:bg-[var(--brand-hover)] text-white text-[16px] font-bold transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
          >
            Continuar
          </button>
        </div>
      </div>
    </MobileShell>
  );
}
