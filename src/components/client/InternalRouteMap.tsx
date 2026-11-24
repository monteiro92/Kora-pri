import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AdvancedMarker,
  APILoadingStatus,
  APIProvider,
  Map as GoogleMap,
  useApiLoadingStatus,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Bike,
  Car,
  ChevronDown,
  ChevronUp,
  Clock,
  Compass,
  CornerUpLeft,
  CornerUpRight,
  Footprints,
  LocateFixed,
  MapPin,
  Navigation,
  RefreshCw,
  RotateCw,
  Route as RouteIcon,
  Search,
  Square,
  X,
} from 'lucide-react';

interface RouteDestination {
  name: string;
  address: string;
  query: string;
}

type SupportedTravelMode = 'DRIVING' | 'TWO_WHEELER' | 'WALKING';

interface RouteStepItem {
  id: string;
  instruction: string;
  maneuver: string;
  distanceText: string;
  durationText: string;
}

interface ComputedRouteSummary {
  distanceText: string;
  durationText: string;
  steps: RouteStepItem[];
  originCoords: google.maps.LatLngLiteral | null;
  destinationCoords: google.maps.LatLngLiteral | null;
}

type GeolocationState =
  | 'idle'
  | 'requesting'
  | 'granted'
  | 'denied'
  | 'unavailable';

function isQuotaError(err: unknown): boolean {
  const raw =
    err instanceof Error
      ? `${err.name} ${err.message}`
      : typeof err === 'object' && err !== null
      ? JSON.stringify(err)
      : String(err);
  return (
    raw.includes('OVER_QUERY_LIMIT') ||
    raw.includes('RESOURCE_EXHAUSTED') ||
    raw.includes('QuotaExceededError') ||
    raw.includes('OverQuotaMapError') ||
    raw.includes('429')
  );
}

function extractLatLngLiteral(
  loc:
    | google.maps.LatLng
    | google.maps.LatLngLiteral
    | google.maps.LatLngAltitude
    | null
    | undefined
): google.maps.LatLngLiteral | null {
  if (!loc) return null;
  const latVal = typeof loc.lat === 'function' ? loc.lat() : loc.lat;
  const lngVal = typeof loc.lng === 'function' ? loc.lng() : loc.lng;
  if (typeof latVal === 'number' && typeof lngVal === 'number' && Number.isFinite(latVal) && Number.isFinite(lngVal)) {
    return { lat: latVal, lng: lngVal };
  }
  return null;
}

function formatDistanceMeters(meters: number | null | undefined): string {
  if (!meters || !Number.isFinite(meters) || meters <= 0) return '—';
  if (meters < 1000) return `${Math.round(meters)} m`;
  return `${(meters / 1000).toFixed(1).replace('.', ',')} km`;
}

function formatDurationMillis(millis: number | null | undefined): string {
  if (!millis || !Number.isFinite(millis) || millis <= 0) return '—';
  const totalMinutes = Math.max(1, Math.round(millis / 60000));
  if (totalMinutes < 60) return `${totalMinutes} min`;
  const hours = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  return mins > 0 ? `${hours}h ${mins}min` : `${hours}h`;
}

function renderManeuverIcon(maneuver: string, isPrimary = false) {
  const cls = isPrimary ? 'text-[#FFFFFF] shrink-0' : 'text-[#A62632] shrink-0';
  const size = isPrimary ? 18 : 15;
  const m = (maneuver || '').toUpperCase();

  if (m.includes('ROUNDABOUT')) {
    return <RotateCw size={size} strokeWidth={2.2} className={cls} />;
  }
  if (m.includes('UTURN_LEFT') || m.includes('SHARP_LEFT')) {
    return <CornerUpLeft size={size} strokeWidth={2.2} className={cls} />;
  }
  if (m.includes('UTURN_RIGHT') || m.includes('SHARP_RIGHT')) {
    return <CornerUpRight size={size} strokeWidth={2.2} className={cls} />;
  }
  if (m.includes('LEFT')) {
    return <ArrowLeft size={size} strokeWidth={2.2} className={cls} />;
  }
  if (m.includes('RIGHT')) {
    return <ArrowRight size={size} strokeWidth={2.2} className={cls} />;
  }
  if (m.includes('DEPART') || m.includes('ARRIVE')) {
    return <MapPin size={size} strokeWidth={2.2} className={cls} />;
  }
  return <ArrowUp size={size} strokeWidth={2.2} className={cls} />;
}

interface RouteMapControllerProps {
  origin: google.maps.LatLngLiteral | string | null;
  destination: RouteDestination;
  travelMode: SupportedTravelMode;
  recenterSignal: number;
  onDestinationResolved: (coords: google.maps.LatLngLiteral) => void;
  onRouteComputed: (summary: ComputedRouteSummary | null) => void;
  onRouteLoadingChange: (loading: boolean) => void;
  onRouteError: (message: string | null) => void;
}

function RouteMapController({
  origin,
  destination,
  travelMode,
  recenterSignal,
  onDestinationResolved,
  onRouteComputed,
  onRouteLoadingChange,
  onRouteError,
}: RouteMapControllerProps) {
  const map = useMap();
  const routesLib = useMapsLibrary('routes');
  const placesLib = useMapsLibrary('places');

  const polylinesRef = useRef<google.maps.Polyline[]>([]);
  const viewportRef = useRef<google.maps.LatLngBounds | null>(null);
  const destinationCoordsRef = useRef<google.maps.LatLngLiteral | null>(null);
  const resolvedDestQueryRef = useRef<string | null>(null);

  // Resolve store destination coordinates via Places API (New) SearchByText
  useEffect(() => {
    if (!placesLib || !map || resolvedDestQueryRef.current === destination.query) return;
    let cancelled = false;

    const resolveDestination = async () => {
      try {
        const { places } = await placesLib.Place.searchByText({
          textQuery: destination.query,
          fields: ['location', 'displayName', 'formattedAddress'],
          language: 'pt-BR',
          region: 'BR',
          maxResultCount: 1,
        });
        if (cancelled) return;
        const firstPlace = places?.[0];
        const coords = extractLatLngLiteral(firstPlace?.location);
        if (coords) {
          resolvedDestQueryRef.current = destination.query;
          destinationCoordsRef.current = coords;
          onDestinationResolved(coords);
          if (!viewportRef.current) {
            map.setCenter(coords);
            map.setZoom(16);
          }
        }
      } catch (err) {
        if (isQuotaError(err)) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
      }
    };

    void resolveDestination();

    return () => {
      cancelled = true;
    };
  }, [placesLib, map, destination.query, onDestinationResolved]);

  // Compute and render the route via modern Maps JS SDK Route.computeRoutes()
  useEffect(() => {
    if (!routesLib || !map) return;

    // Cleanup previous polylines
    polylinesRef.current.forEach((p) => p.setMap(null));
    polylinesRef.current = [];
    viewportRef.current = null;

    if (!origin) {
      onRouteComputed(null);
      onRouteError(null);
      onRouteLoadingChange(false);
      if (destinationCoordsRef.current) {
        map.panTo(destinationCoordsRef.current);
        map.setZoom(16);
      }
      return;
    }

    let cancelled = false;
    onRouteLoadingChange(true);
    onRouteError(null);

    const request: google.maps.routes.ComputeRoutesRequest = {
      origin,
      destination: destination.query,
      travelMode: travelMode as google.maps.TravelModeString,
      language: 'pt-BR',
      region: 'BR',
      units: google.maps.UnitSystem.METRIC,
      fields: [
        'path',
        'distanceMeters',
        'durationMillis',
        'viewport',
        'legs',
        'localizedValues',
      ],
    };

    routesLib.Route.computeRoutes(request)
      .then((response) => {
        if (cancelled) return;
        onRouteLoadingChange(false);

        const primaryRoute = response.routes?.[0];
        if (!primaryRoute) {
          onRouteComputed(null);
          onRouteError(
            `Não foi possível encontrar um trajeto entre a origem informada e ${destination.name}.`
          );
          return;
        }

        // Draw route polylines using the native Route.createPolylines() method
        const newPolylines = primaryRoute.createPolylines();
        newPolylines.forEach((polyline) => {
          polyline.setOptions({
            strokeColor: '#A62632',
            strokeOpacity: 0.95,
            strokeWeight: 5,
          });
          polyline.setMap(map);
        });
        polylinesRef.current = newPolylines;

        if (primaryRoute.viewport) {
          viewportRef.current = primaryRoute.viewport;
          map.fitBounds(primaryRoute.viewport, 44);
        }

        const firstLeg = primaryRoute.legs?.[0];
        const originCoords =
          typeof origin === 'string'
            ? extractLatLngLiteral(firstLeg?.startLocation)
            : origin;
        const destCoords =
          extractLatLngLiteral(firstLeg?.endLocation) ??
          destinationCoordsRef.current;

        if (destCoords) {
          destinationCoordsRef.current = destCoords;
          onDestinationResolved(destCoords);
        }

        const rawSteps = firstLeg?.steps ?? [];
        const steps: RouteStepItem[] = rawSteps
          .filter((s) => Boolean(s.instructions || s.maneuver || s.distanceMeters))
          .map((s, idx) => ({
            id: `step-${idx}`,
            instruction:
              s.instructions?.trim() ||
              (idx === rawSteps.length - 1
                ? `Chegada em ${destination.name}`
                : 'Siga em frente pelo trajeto indicado'),
            maneuver: s.maneuver ?? 'STRAIGHT',
            distanceText:
              s.localizedValues?.distance ||
              formatDistanceMeters(s.distanceMeters),
            durationText:
              s.localizedValues?.staticDuration ||
              formatDurationMillis(s.staticDurationMillis),
          }));

        onRouteComputed({
          distanceText:
            primaryRoute.localizedValues?.distance ||
            formatDistanceMeters(primaryRoute.distanceMeters),
          durationText:
            primaryRoute.localizedValues?.duration ||
            formatDurationMillis(primaryRoute.durationMillis),
          steps,
          originCoords,
          destinationCoords: destCoords,
        });
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        onRouteLoadingChange(false);
        onRouteComputed(null);
        if (isQuotaError(err)) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
        onRouteError(
          'Não foi possível calcular o trajeto no momento. Verifique sua conexão ou tente outro ponto de origem.'
        );
      });

    return () => {
      cancelled = true;
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
    };
  }, [
    routesLib,
    map,
    origin,
    destination.name,
    destination.query,
    travelMode,
    onDestinationResolved,
    onRouteComputed,
    onRouteLoadingChange,
    onRouteError,
  ]);

  // Recenter camera when user taps recenter button
  useEffect(() => {
    if (!map || recenterSignal === 0) return;
    if (viewportRef.current) {
      map.fitBounds(viewportRef.current, 44);
    } else if (destinationCoordsRef.current) {
      map.panTo(destinationCoordsRef.current);
      map.setZoom(16);
    }
  }, [map, recenterSignal]);

  return null;
}

function MapsLoadingOverlay() {
  const status = useApiLoadingStatus();
  if (status === APILoadingStatus.LOADED) return null;

  if (
    status === APILoadingStatus.FAILED ||
    status === APILoadingStatus.AUTH_FAILURE
  ) {
    return (
      <div className="absolute inset-0 z-10 bg-[#F8F8F9]/95 flex flex-col items-center justify-center p-4 text-center">
        <AlertCircle size={22} className="text-[#A62632] mb-1.5" />
        <p className="text-[12.5px] font-bold text-[#09090B]">
          Não foi possível carregar o mapa interno
        </p>
        <p className="text-[11.5px] text-[#52525B] mt-0.5 max-w-[260px]">
          Verifique a conexão ou recarregue o aplicativo para tentar novamente.
        </p>
      </div>
    );
  }

  return (
    <div className="absolute inset-0 z-10 bg-[#F8F8F9]/90 flex items-center justify-center gap-2 text-[12.5px] font-semibold text-[#52525B]">
      <RefreshCw size={15} className="animate-spin text-[#A62632]" />
      <span>Carregando mapa interno da ZUNET...</span>
    </div>
  );
}

export function InternalRouteMap({
  onClose,
  destinationName = 'Loja selecionada',
  destinationAddress = 'Balsas - MA',
  destinationCity = 'Balsas - MA',
}: {
  onClose: () => void;
  destinationName?: string;
  destinationAddress?: string;
  destinationCity?: string;
}) {
  const destination: RouteDestination = {
    name: destinationName.trim() || 'Loja selecionada',
    address: destinationAddress.trim() || destinationCity.trim() || 'Balsas - MA',
    query: `${destinationAddress.trim() ? `${destinationAddress.trim()}, ` : ''}${destinationCity.trim() || 'Balsas - MA'}, Brasil`,
  };
  const [mapsApiKey, setMapsApiKey] = useState<string>(
    () => (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined)?.trim() ?? ''
  );
  const [keyLoading, setKeyLoading] = useState<boolean>(() => !mapsApiKey);

  const [geoState, setGeoState] = useState<GeolocationState>('idle');
  const [geoError, setGeoError] = useState<string | null>(null);
  const [userCoords, setUserCoords] = useState<google.maps.LatLngLiteral | null>(null);
  const [manualOriginInput, setManualOriginInput] = useState('');
  const [manualOriginQuery, setManualOriginQuery] = useState<string | null>(null);
  const [showManualOrigin, setShowManualOrigin] = useState(false);

  const [travelMode, setTravelMode] = useState<SupportedTravelMode>('DRIVING');
  const [liveTracking, setLiveTracking] = useState(false);
  const watchIdRef = useRef<number | null>(null);

  const [destinationCoords, setDestinationCoords] =
    useState<google.maps.LatLngLiteral | null>(null);
  const [routeSummary, setRouteSummary] = useState<ComputedRouteSummary | null>(null);
  const [routeLoading, setRouteLoading] = useState(false);
  const [routeError, setRouteError] = useState<string | null>(null);
  const [stepsExpanded, setStepsExpanded] = useState(true);
  const [activeStepIndex, setActiveStepIndex] = useState(0);
  const [recenterSignal, setRecenterSignal] = useState(0);

  // Runtime fallback for Cloud Run deployments where env key is injected at startup
  useEffect(() => {
    if (mapsApiKey) {
      setKeyLoading(false);
      return;
    }
    let cancelled = false;
    fetch('/api/config/maps', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { apiKey?: string } | null) => {
        if (cancelled) return;
        const resolved = typeof data?.apiKey === 'string' ? data.apiKey.trim() : '';
        if (resolved) setMapsApiKey(resolved);
      })
      .catch(() => {
        // silent fallback
      })
      .finally(() => {
        if (!cancelled) setKeyLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [mapsApiKey]);

  const stopLiveTracking = useCallback(() => {
    if (watchIdRef.current !== null && typeof navigator !== 'undefined' && navigator.geolocation) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
    setLiveTracking(false);
  }, []);

  const requestCurrentLocation = useCallback(() => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGeoState('unavailable');
      setGeoError(
        'Seu navegador não suporta geolocalização. Informe seu endereço de partida abaixo.'
      );
      setShowManualOrigin(true);
      return;
    }

    setGeoState('requesting');
    setGeoError(null);
    setManualOriginQuery(null);

    navigator.geolocation.getCurrentPosition(
      (position) => {
        setUserCoords({
          lat: position.coords.latitude,
          lng: position.coords.longitude,
        });
        setGeoState('granted');
        setGeoError(null);
        setShowManualOrigin(false);
        setActiveStepIndex(0);
      },
      (err) => {
        if (err.code === err.PERMISSION_DENIED) {
          setGeoState('denied');
          setGeoError(
            'Autorize o acesso à sua localização para traçar a rota a partir de onde você está, ou digite seu endereço de partida.'
          );
        } else {
          setGeoState('unavailable');
          setGeoError(
            'Não foi possível obter sua localização atual. Tente novamente ou informe seu ponto de partida.'
          );
        }
        setShowManualOrigin(true);
      },
      {
        enableHighAccuracy: true,
        timeout: 12000,
        maximumAge: 15000,
      }
    );
  }, []);

  // Automatically request user's current position upon opening Traçar rota
  useEffect(() => {
    requestCurrentLocation();
    return () => {
      if (watchIdRef.current !== null && typeof navigator !== 'undefined' && navigator.geolocation) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
    };
  }, [requestCurrentLocation]);

  const toggleLiveNavigation = () => {
    if (liveTracking) {
      stopLiveTracking();
      return;
    }
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGeoError('Navegação em tempo real indisponível neste dispositivo.');
      return;
    }
    setManualOriginQuery(null);
    setGeoError(null);
    setLiveTracking(true);

    watchIdRef.current = navigator.geolocation.watchPosition(
      (position) => {
        setUserCoords({
          lat: position.coords.latitude,
          lng: position.coords.longitude,
        });
        setGeoState('granted');
      },
      (err) => {
        stopLiveTracking();
        setGeoState(err.code === err.PERMISSION_DENIED ? 'denied' : 'unavailable');
        setGeoError(
          'A permissão de localização foi revogada ou perdida. Autorize novamente para retomar a navegação.'
        );
      },
      {
        enableHighAccuracy: true,
        maximumAge: 5000,
        timeout: 15000,
      }
    );
  };

  const handleManualOriginSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = manualOriginInput.trim();
    if (!trimmed) return;
    stopLiveTracking();
    const withCity = trimmed.toLowerCase().includes('balsas')
      ? trimmed
      : `${trimmed}, Balsas - MA, Brasil`;
    setManualOriginQuery(withCity);
    setGeoError(null);
    setActiveStepIndex(0);
  };

  const handleDestinationResolved = useCallback((coords: google.maps.LatLngLiteral) => {
    setDestinationCoords(coords);
  }, []);

  const handleRouteComputed = useCallback((summary: ComputedRouteSummary | null) => {
    setRouteSummary(summary);
    setActiveStepIndex(0);
  }, []);

  const activeOrigin: google.maps.LatLngLiteral | string | null =
    manualOriginQuery ?? userCoords;

  const originMarkerCoords = routeSummary?.originCoords ?? userCoords;
  const destMarkerCoords = routeSummary?.destinationCoords ?? destinationCoords;
  const currentStep = routeSummary?.steps[activeStepIndex] ?? null;

  return (
    <div
      id="zunet-internal-route-map"
      className="mt-3 rounded-2xl border border-[#E4E4E7] bg-[#FFFFFF] overflow-hidden shadow-[0_2px_10px_rgba(9,9,11,0.05)]"
    >
      {/* Header do mapa interno */}
      <div className="px-3.5 py-3 border-b border-[#F4F4F5] flex items-start justify-between gap-2 bg-[#FFFFFF]">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <span className="w-6 h-6 rounded-lg bg-[#FDF2F3] text-[#A62632] flex items-center justify-center shrink-0">
              <Navigation size={13.5} strokeWidth={2.2} />
            </span>
            <h3 className="text-[13.5px] font-extrabold text-[#09090B] tracking-[-0.15px] truncate">
              Navegação interna ZUNET
            </h3>
            {liveTracking && (
              <span className="px-2 py-0.5 rounded-full bg-[#ECFDF5] border border-[#A7F3D0] text-[#065F46] text-[10.5px] font-bold shrink-0">
                Ao vivo
              </span>
            )}
          </div>
          <p className="text-[11.5px] text-[#52525B] mt-1 leading-snug">
            Destino:{' '}
            <strong className="text-[#09090B] font-semibold">
              {destination.name}
            </strong>{' '}
            — {destination.address}
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            stopLiveTracking();
            onClose();
          }}
          aria-label="Fechar mapa de rota"
          className="w-8 h-8 rounded-lg hover:bg-[#F4F4F5] text-[#52525B] hover:text-[#09090B] flex items-center justify-center shrink-0 transition-colors"
        >
          <X size={16} strokeWidth={2.1} />
        </button>
      </div>

      {/* Modos de deslocamento + controles de origem */}
      <div className="px-3.5 py-2.5 bg-[#F8F8F9] border-b border-[#E4E4E7] flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex items-center gap-1 bg-[#FFFFFF] p-1 rounded-xl border border-[#E4E4E7]">
          {(
            [
              { id: 'DRIVING', label: 'Carro', Icon: Car },
              { id: 'TWO_WHEELER', label: 'Moto', Icon: Bike },
              { id: 'WALKING', label: 'A pé', Icon: Footprints },
            ] as const
          ).map((mode) => {
            const active = travelMode === mode.id;
            const ModeIcon = mode.Icon;
            return (
              <button
                key={mode.id}
                type="button"
                onClick={() => setTravelMode(mode.id)}
                className={`h-[30px] px-2.5 rounded-lg text-[11.5px] font-semibold inline-flex items-center gap-1 transition-colors ${
                  active
                    ? 'bg-[#09090B] text-[#FFFFFF]'
                    : 'text-[#52525B] hover:text-[#09090B] hover:bg-[#F4F4F5]'
                }`}
              >
                <ModeIcon size={13} strokeWidth={2.1} />
                <span>{mode.label}</span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={requestCurrentLocation}
            disabled={geoState === 'requesting'}
            className="h-[32px] px-2.5 rounded-xl border border-[#E4E4E7] bg-[#FFFFFF] hover:bg-[#F4F4F5] text-[#09090B] text-[11.5px] font-semibold inline-flex items-center gap-1.5 transition-colors disabled:opacity-60"
          >
            <LocateFixed
              size={13.5}
              strokeWidth={2.1}
              className={
                geoState === 'requesting'
                  ? 'animate-pulse text-[#A62632]'
                  : 'text-[#A62632]'
              }
            />
            <span>
              {geoState === 'requesting'
                ? 'Localizando...'
                : 'Minha localização'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setShowManualOrigin((prev) => !prev)}
            className="h-[32px] px-2.5 rounded-xl border border-[#E4E4E7] bg-[#FFFFFF] hover:bg-[#F4F4F5] text-[#52525B] hover:text-[#09090B] text-[11.5px] font-semibold inline-flex items-center gap-1 transition-colors"
          >
            <Search size={12.5} strokeWidth={2.1} />
            <span>Origem</span>
          </button>
        </div>
      </div>

      {/* Input opcional de origem manual (útil se o cliente recusar GPS ou quiser simular ponto de partida) */}
      {showManualOrigin && (
        <form
          onSubmit={handleManualOriginSubmit}
          className="px-3.5 py-2.5 bg-[#FFFFFF] border-b border-[#E4E4E7] flex items-center gap-2"
        >
          <input
            type="text"
            value={manualOriginInput}
            onChange={(e) => setManualOriginInput(e.target.value)}
            placeholder="Digite seu endereço ou bairro em Balsas - MA"
            aria-label="Endereço de origem"
            className="flex-1 min-w-0 h-[36px] px-3 rounded-xl border border-[#E4E4E7] bg-[#F8F8F9] focus:bg-[#FFFFFF] focus:border-[#A62632] text-[12.5px] text-[#09090B] placeholder:text-[#71717A] outline-none transition-colors"
          />
          <button
            type="submit"
            className="h-[36px] px-3 rounded-xl bg-[#A62632] hover:bg-[#851D27] text-[#FFFFFF] text-[12px] font-bold shrink-0 transition-colors"
          >
            Traçar
          </button>
        </form>
      )}

      {/* Aviso de permissão de localização */}
      {geoError && !manualOriginQuery && (
        <div className="px-3.5 py-2.5 bg-[#FEF2F2] border-b border-[#FECACA] flex items-start justify-between gap-2 text-[11.5px] text-[#7F1D1D]">
          <div className="flex items-start gap-2 min-w-0">
            <AlertCircle size={14} className="text-[#A62632] shrink-0 mt-0.5" />
            <span className="leading-snug">{geoError}</span>
          </div>
          <button
            type="button"
            onClick={requestCurrentLocation}
            className="px-2.5 py-1 rounded-lg bg-[#A62632] text-[#FFFFFF] text-[11px] font-bold shrink-0 hover:bg-[#851D27] transition-colors"
          >
            Permitir
          </button>
        </div>
      )}

      {/* Área do Mapa Interno (altura explícita para nunca colapsar — CF2) */}
      <div className="relative w-full h-[270px] sm:h-[310px] bg-[#F4F4F5]">
        {keyLoading ? (
          <div className="w-full h-full flex items-center justify-center gap-2 text-[12.5px] font-semibold text-[#52525B]">
            <RefreshCw size={15} className="animate-spin text-[#A62632]" />
            <span>Preparando mapa interno...</span>
          </div>
        ) : !mapsApiKey ? (
          <div className="w-full h-full flex flex-col items-center justify-center p-5 text-center">
            <AlertCircle size={22} className="text-[#A62632] mb-1.5" />
            <p className="text-[13px] font-bold text-[#09090B]">
              Serviço de mapas indisponível no momento
            </p>
            <p className="text-[11.5px] text-[#52525B] mt-1 max-w-[280px]">
              Destino: {destination.name} — {destination.address}.
            </p>
          </div>
        ) : (
          <APIProvider
            apiKey={mapsApiKey}
            language="pt-BR"
            region="BR"
            libraries={['routes', 'places', 'marker']}
          >
            <MapsLoadingOverlay />
            <GoogleMap
              className="w-full h-full"
              mapId="DEMO_MAP_ID"
              defaultCenter={destMarkerCoords ?? { lat: 0, lng: 0 }}
              defaultZoom={destMarkerCoords ? 15 : 4}
              gestureHandling="greedy"
              disableDefaultUI
              zoomControl
              internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
            >
              <RouteMapController
                origin={activeOrigin}
                destination={destination}
                travelMode={travelMode}
                recenterSignal={recenterSignal}
                onDestinationResolved={handleDestinationResolved}
                onRouteComputed={handleRouteComputed}
                onRouteLoadingChange={setRouteLoading}
                onRouteError={setRouteError}
              />

              {/* Marcador da origem (cliente) */}
              {originMarkerCoords && (
                <AdvancedMarker
                  position={originMarkerCoords}
                  title="Sua localização"
                >
                  <div className="flex flex-col items-center">
                    <span className="px-2 py-0.5 rounded-full bg-[#09090B] text-[#FFFFFF] text-[10px] font-bold shadow-sm mb-1 whitespace-nowrap">
                      {manualOriginQuery ? 'Partida' : 'Você'}
                    </span>
                    <div className="w-4 h-4 rounded-full bg-[#2563EB] border-[2.5px] border-[#FFFFFF] shadow-[0_0_0_4px_rgba(37,99,235,0.25)]" />
                  </div>
                </AdvancedMarker>
              )}

              {/* Marcador do destino da loja */}
              {destMarkerCoords && (
                <AdvancedMarker
                  position={destMarkerCoords}
                  title={`${destination.name} — ${destination.address}`}
                >
                  <div className="flex flex-col items-center">
                    <span className="px-2 py-0.5 rounded-full bg-[#A62632] text-[#FFFFFF] text-[10px] font-bold shadow-sm mb-1 whitespace-nowrap">
                      {destination.name}
                    </span>
                    <div className="w-7 h-7 rounded-full bg-[#A62632] border-2 border-[#FFFFFF] shadow-md flex items-center justify-center text-[#FFFFFF]">
                      <MapPin size={14} strokeWidth={2.4} />
                    </div>
                  </div>
                </AdvancedMarker>
              )}
            </GoogleMap>

            {/* Botão flutuante para centralizar o percurso no mapa interno */}
            <button
              type="button"
              onClick={() => setRecenterSignal((n) => n + 1)}
              aria-label="Centralizar trajeto no mapa"
              title="Centralizar trajeto"
              className="absolute bottom-3 left-3 z-10 h-9 px-3 rounded-xl bg-[#FFFFFF]/95 hover:bg-[#FFFFFF] border border-[#E4E4E7] shadow-sm text-[#09090B] text-[11.5px] font-semibold inline-flex items-center gap-1.5 transition-colors"
            >
              <Compass size={14} className="text-[#A62632]" />
              <span>Centralizar</span>
            </button>

            {routeLoading && (
              <div className="absolute top-3 left-1/2 -translate-x-1/2 z-10 px-3 py-1.5 rounded-full bg-[#09090B]/90 text-[#FFFFFF] text-[11.5px] font-semibold flex items-center gap-1.5 shadow-md whitespace-nowrap">
                <RefreshCw size={12.5} className="animate-spin" />
                <span>Calculando melhor rota...</span>
              </div>
            )}
          </APIProvider>
        )}
      </div>

      {/* Erro de cálculo de rota */}
      {routeError && (
        <div className="px-3.5 py-2.5 bg-[#FEF2F2] border-t border-[#FECACA] text-[12px] text-[#7F1D1D] flex items-center gap-2">
          <AlertCircle size={14} className="text-[#A62632] shrink-0" />
          <span>{routeError}</span>
        </div>
      )}

      {/* Resumo da rota: Distância, Tempo estimado e Botão Navegação ao vivo */}
      {routeSummary && (
        <div className="p-3.5 border-t border-[#E4E4E7] bg-[#FFFFFF] space-y-3">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2.5 flex-wrap">
              <div className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-[#FDF2F3] border border-[#FECACA] text-[#A62632]">
                <RouteIcon size={14} strokeWidth={2.2} />
                <span className="text-[13px] font-extrabold tabular-nums">
                  {routeSummary.distanceText}
                </span>
              </div>
              <div className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-[#F4F4F5] text-[#09090B]">
                <Clock size={14} strokeWidth={2.2} className="text-[#52525B]" />
                <span className="text-[13px] font-extrabold tabular-nums">
                  {routeSummary.durationText}
                </span>
              </div>
            </div>

            {!manualOriginQuery && (
              <button
                type="button"
                onClick={toggleLiveNavigation}
                className={`h-[34px] px-3 rounded-xl text-[12px] font-bold inline-flex items-center gap-1.5 transition-colors ${
                  liveTracking
                    ? 'bg-[#09090B] hover:bg-[#27272A] text-[#FFFFFF]'
                    : 'bg-[#A62632] hover:bg-[#851D27] text-[#FFFFFF]'
                }`}
              >
                {liveTracking ? (
                  <>
                    <Square size={12} fill="currentColor" />
                    <span>Parar navegação</span>
                  </>
                ) : (
                  <>
                    <Navigation size={13} strokeWidth={2.2} />
                    <span>Iniciar navegação</span>
                  </>
                )}
              </button>
            )}
          </div>

          {/* Destaque da próxima orientação de navegação */}
          {currentStep && (
            <div className="rounded-xl bg-[#09090B] text-[#FFFFFF] p-3 flex items-start gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-[#A62632] flex items-center justify-center shrink-0 mt-0.5">
                {renderManeuverIcon(currentStep.maneuver, true)}
              </div>
              <div className="flex-1 min-w-0">
                <div className="text-[10.5px] font-bold uppercase tracking-wider text-[#A1A1AA]">
                  Orientação {activeStepIndex + 1} de {routeSummary.steps.length}
                </div>
                <p className="text-[12.5px] font-semibold text-[#FFFFFF] leading-snug mt-0.5">
                  {currentStep.instruction}
                </p>
                <div className="text-[11px] text-[#D4D4D8] mt-1 tabular-nums">
                  {currentStep.distanceText}
                  {currentStep.durationText !== '—'
                    ? ` · ${currentStep.durationText}`
                    : ''}
                </div>
              </div>
            </div>
          )}

          {/* Lista passo a passo das orientações */}
          {routeSummary.steps.length > 0 && (
            <div className="rounded-xl border border-[#E4E4E7] bg-[#F8F8F9] overflow-hidden">
              <button
                type="button"
                onClick={() => setStepsExpanded((prev) => !prev)}
                className="w-full px-3 py-2.5 flex items-center justify-between text-left text-[12px] font-bold text-[#09090B] hover:bg-[#F4F4F5] transition-colors"
              >
                <span>
                  Orientações passo a passo ({routeSummary.steps.length})
                </span>
                {stepsExpanded ? (
                  <ChevronUp size={15} className="text-[#52525B]" />
                ) : (
                  <ChevronDown size={15} className="text-[#52525B]" />
                )}
              </button>

              {stepsExpanded && (
                <ol className="max-h-[210px] overflow-y-auto divide-y divide-[#E4E4E7] bg-[#FFFFFF]">
                  {routeSummary.steps.map((step, index) => {
                    const isCurrent = index === activeStepIndex;
                    return (
                      <li key={step.id}>
                        <button
                          type="button"
                          onClick={() => setActiveStepIndex(index)}
                          className={`w-full px-3 py-2.5 flex items-start gap-2.5 text-left transition-colors ${
                            isCurrent
                              ? 'bg-[#FDF2F3]/70'
                              : 'hover:bg-[#F8F8F9]'
                          }`}
                        >
                          <span
                            className={`w-6 h-6 rounded-lg flex items-center justify-center shrink-0 mt-0.5 ${
                              isCurrent
                                ? 'bg-[#A62632] text-[#FFFFFF]'
                                : 'bg-[#F4F4F5] text-[#A62632]'
                            }`}
                          >
                            {renderManeuverIcon(step.maneuver, isCurrent)}
                          </span>
                          <div className="flex-1 min-w-0">
                            <p
                              className={`text-[12px] leading-snug ${
                                isCurrent
                                  ? 'font-bold text-[#09090B]'
                                  : 'font-medium text-[#27272A]'
                              }`}
                            >
                              {step.instruction}
                            </p>
                            <div className="text-[11px] text-[#52525B] mt-0.5 tabular-nums">
                              {step.distanceText}
                              {step.durationText !== '—'
                                ? ` · ${step.durationText}`
                                : ''}
                            </div>
                          </div>
                        </button>
                      </li>
                    );
                  })}
                </ol>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
