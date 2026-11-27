import React, { useCallback, useEffect, useState } from 'react';
import { AuthPortalHint, AuthScreen } from './components/AuthScreen';
import { ClientApp } from './components/client/ClientApp';
import { PublicOrderTrackingScreen } from './components/client/PublicOrderTrackingScreen';
import { MasterAdminApp } from './components/master/MasterAdminApp';
import { OperationalAdminApp } from './components/admin/OperationalAdminApp';
import { CitySelectScreen } from './components/onboarding/CitySelectScreen';
import { SplashScreen } from './components/onboarding/SplashScreen';
import { PlansPage } from './components/PlansPage';
import { StoreAdminApp } from './components/store/StoreAdminApp';
import { StoreRegistration } from './components/StoreRegistration';
import { OfflineIndicator } from './components/PWAInstallButton';
import { ZunetStatusBarTheme } from './components/ZunetStatusBarTheme';
import { KoraProvider, useKora } from './context/KoraContext';
import { ThemeProvider } from './context/ThemeContext';

function normalizePath(raw: string): string {
  const cleaned = raw.trim().toLowerCase().replace(/\/+$/, '');
  return cleaned === '' ? '/' : cleaned;
}

function readRoutePath(): string {
  const hash = window.location.hash.replace(/^#/, '');
  if (hash.startsWith('/')) return normalizePath(hash);
  return normalizePath(window.location.pathname);
}

class KoraErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="h-dvh w-full bg-[#F8F8F9] flex items-center justify-center p-6">
          <div className="w-full max-w-[360px] bg-white border border-[#E4E4E7] rounded-2xl p-5 text-center space-y-3">
            <h1 className="text-[18px] font-extrabold text-[#09090B]">
              Algo saiu do esperado
            </h1>
            <p className="text-[13px] text-[#52525B]">
              Recarregue os dados locais da ZUNET para continuar normalmente.
            </p>
            <button
              type="button"
              onClick={() => {
                try {
                  localStorage.removeItem('zunet_app_state_v1');
                  localStorage.removeItem('kora_balsas_state_v3');
                  localStorage.removeItem('kora_balsas_state_v2');
                } catch {
                  // ignore
                }
                window.location.href = '/';
              }}
              className="w-full h-[48px] rounded-xl bg-[#A62632] hover:bg-[#851D27] text-white text-[14px] font-bold transition-colors"
            >
              Recarregar aplicativo
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

const INITIAL_SPLASH_SESSION_KEY = 'zunet_initial_splash_seen_v1';

function shouldShowInitialSplash(path: string): boolean {
  if (
    path.startsWith('/mestre') ||
    path.startsWith('/admin') ||
    path.startsWith('/loja') ||
    path.startsWith('/lojista') ||
    path.startsWith('/acompanhar/') ||
    path.startsWith('/pedido/') ||
    path === '/planos' ||
    path === '/assinaturas' ||
    path === '/cadastro' ||
    path === '/cadastro-loja' ||
    path === '/cadastro-cliente'
  ) {
    return false;
  }

  // A rota explícita permite rever a abertura mesmo após ela já ter sido exibida.
  if (path === '/splash') return true;

  try {
    return window.sessionStorage.getItem(INITIAL_SPLASH_SESSION_KEY) !== '1';
  } catch {
    // Se o armazenamento estiver bloqueado, mantém a experiência de abertura.
    return true;
  }
}

function KoraRouter() {
  const {
    state,
    currentUser,
    selectedCity,
    logout,
    masterAdminToken,
    masterSessionChecked,
    operationalAdmin,
    operationalAdminToken,
  } = useKora();
  const [routePath, setRoutePath] = useState<string>(() => readRoutePath());
  const [showSplash, setShowSplash] = useState<boolean>(() =>
    shouldShowInitialSplash(readRoutePath())
  );
  const [pickingCityFromApp, setPickingCityFromApp] = useState(false);

  useEffect(() => {
    const syncRoute = () => {
      const next = readRoutePath();
      setRoutePath(next);
      if (next === '/splash') {
        setShowSplash(true);
      }
    };
    window.addEventListener('popstate', syncRoute);
    window.addEventListener('hashchange', syncRoute);
    return () => {
      window.removeEventListener('popstate', syncRoute);
      window.removeEventListener('hashchange', syncRoute);
    };
  }, []);

  const navigate = useCallback((path: string) => {
    const normalized = normalizePath(path);
    try {
      window.history.pushState({}, '', normalized);
    } catch {
      window.location.hash = normalized;
    }
    setRoutePath(normalized);
    if (normalized === '/splash') {
      setShowSplash(true);
    }
  }, []);

  const handleSplashFinish = useCallback(() => {
    try {
      window.sessionStorage.setItem(INITIAL_SPLASH_SESSION_KEY, '1');
    } catch {
      // A splash continua funcionando mesmo se o armazenamento estiver indisponível.
    }
    setShowSplash(false);

    if (routePath === '/splash') {
      if (currentUser) {
        if (currentUser.role === 'admin') {
          navigate('/mestre');
        } else if (currentUser.role === 'lojista') {
          navigate('/loja');
        } else {
          navigate('/');
        }
        return;
      }

      if (selectedCity && state.guestMode) {
        navigate('/');
        return;
      }

      if (selectedCity) {
        navigate('/login');
        return;
      }

      navigate('/cidade');
    }
  }, [routePath, currentUser, selectedCity, state.guestMode, navigate]);

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const renderWithSplashOverlay = (screen: React.ReactNode, manageWhiteStatusBar = true) => (
    <>
      {manageWhiteStatusBar && !showSplash && <ZunetStatusBarTheme isCrimsonHeader={false} />}
      {screen}
      {showSplash && (
        <SplashScreen
          onFinish={handleSplashFinish}
          durationMs={4800}
          cityName={selectedCity?.name ?? 'Balsas'}
        />
      )}
    </>
  );

  // Rota explícita /splash
  if (routePath === '/splash' && showSplash) {
    return (
      <SplashScreen
        onFinish={handleSplashFinish}
        durationMs={4800}
        cityName={selectedCity?.name ?? 'Balsas'}
      />
    );
  }

  // Página completa de Planos e Assinaturas ZUNET
  if (routePath === '/planos' || routePath === '/assinaturas') {
    const backPath =
      currentUser?.role === 'admin'
        ? '/mestre'
        : currentUser?.role === 'lojista'
        ? '/loja'
        : '/';
    return (
      <>
        <ZunetStatusBarTheme isCrimsonHeader={false} />
        <PlansPage
          onBack={() => navigate(backPath)}
          onStartStoreRegistration={() => navigate('/cadastro')}
          currentStoreId={currentUser?.storeId}
        />
      </>
    );
  }

  // Cadastro da loja em 3 passos
  const isRegistration =
    routePath === '/cadastro' || routePath === '/cadastro-loja';

  if (isRegistration) {
    return (
      <>
        <ZunetStatusBarTheme isCrimsonHeader={false} />
        <StoreRegistration
          onBack={() => navigate(currentUser ? '/' : '/login')}
          onComplete={() => navigate('/loja')}
        />
      </>
    );
  }

  // 1.5. Tela pública de acompanhamento do pedido por link + PIN (sem exigir login)
  const trackingMatch = routePath.match(/^\/(?:acompanhar|pedido)\/([^/?#]+)$/);
  if (trackingMatch && trackingMatch[1]) {
    let decodedCode = trackingMatch[1];
    try {
      decodedCode = decodeURIComponent(trackingMatch[1]);
    } catch {
      // mantém valor bruto
    }
    return (
      <PublicOrderTrackingScreen
        orderCode={decodedCode}
        onGoHome={() => navigate('/')}
      />
    );
  }

  // 2. Sua cidade (rota /cidade ou troca de cidade a partir do app)
  if (routePath === '/cidade' || pickingCityFromApp) {
    const canGoBack = Boolean(selectedCity && (currentUser || state.guestMode || pickingCityFromApp));
    return renderWithSplashOverlay(
      <CitySelectScreen
        onBack={
          canGoBack
            ? () => {
                setPickingCityFromApp(false);
                navigate(currentUser || state.guestMode ? '/' : '/login');
              }
            : undefined
        }
        onOpenClientApp={() => {
          setPickingCityFromApp(false);
          navigate('/');
        }}
        onContinue={() => {
          const wasSwitching = pickingCityFromApp;
          setPickingCityFromApp(false);
          if (wasSwitching || currentUser || state.guestMode) {
            navigate('/');
          } else {
            navigate('/login');
          }
        }}
      />
    );
  }

  const wantsMestre =
    routePath === '/mestre' || routePath.startsWith('/mestre/');

  const wantsAdmin =
    routePath === '/admin' ||
    routePath === '/painel-admin' ||
    routePath.startsWith('/admin/');

  const wantsLoja =
    routePath === '/loja' ||
    routePath === '/lojista' ||
    routePath.startsWith('/loja/');

  const wantsHome =
    routePath === '/' ||
    routePath === '/home' ||
    routePath === '/inicio' ||
    routePath === '/cliente';

  const wantsLogin = routePath === '/login' || routePath === '/entrar';
  const wantsClientSignup = routePath === '/cadastro-cliente';

  const activeRoleLabel = operationalAdmin
    ? 'Painel ADMIN'
    : currentUser?.role === 'cliente'
    ? 'App do cliente'
    : currentUser?.role === 'lojista'
    ? 'Painel da loja'
    : currentUser?.role === 'admin'
    ? 'Admin mestre'
    : null;

  const activeRolePath = operationalAdmin
    ? '/admin'
    : currentUser?.role === 'admin'
    ? '/mestre'
    : currentUser?.role === 'lojista'
    ? '/loja'
    : '/';

  // Rota /mestre -> EXCLUSIVA do Admin mestre (ADMIN operacional e LOJA são bloqueados)
  if (wantsMestre) {
    if (currentUser?.role === 'admin' && masterAdminToken) {
      return (
        <>
          <ZunetStatusBarTheme isCrimsonHeader={false} />
          <MasterAdminApp
            onLogout={handleLogout}
            onOpenPlans={() => navigate('/planos')}
            onNavigatePortal={navigate}
          />
        </>
      );
    }
    if (currentUser?.role === 'admin' && !masterSessionChecked) {
      return (
        <div className="min-h-dvh w-full flex items-center justify-center bg-[#16181D] text-white text-[14px] font-semibold">
          Validando sessão MASTER ADMIN...
        </div>
      );
    }
    return (
      <>
        <ZunetStatusBarTheme isCrimsonHeader={false} />
        <AuthScreen
          key="portal-mestre"
          portalHint="mestre"
          activeOtherRoleLabel={
            currentUser?.role === 'admin' ? null : activeRoleLabel
          }
          onBackToActiveRole={
            (currentUser && currentUser.role !== 'admin') || operationalAdmin
              ? () => navigate(activeRolePath)
              : undefined
          }
          onStartStoreRegistration={() => navigate('/cadastro')}
          onNavigatePortal={navigate}
        />
      </>
    );
  }

  // Rota /admin ou /painel-admin -> Painel ADMIN operacional (ou MASTER)
  if (wantsAdmin) {
    if (operationalAdmin && operationalAdminToken) {
      return (
        <>
          <ZunetStatusBarTheme isCrimsonHeader={false} />
          <OperationalAdminApp onLogout={handleLogout} />
        </>
      );
    }
    if (currentUser?.role === 'admin' && masterAdminToken) {
      return (
        <>
          <ZunetStatusBarTheme isCrimsonHeader={false} />
          <MasterAdminApp
            onLogout={handleLogout}
            onOpenPlans={() => navigate('/planos')}
            onNavigatePortal={navigate}
          />
        </>
      );
    }
    return (
      <>
        <ZunetStatusBarTheme isCrimsonHeader={false} />
        <AuthScreen
          key="portal-admin"
          portalHint="admin"
          activeOtherRoleLabel={activeRoleLabel}
          onBackToActiveRole={
            currentUser || operationalAdmin
              ? () => navigate(activeRolePath)
              : undefined
          }
          onStartStoreRegistration={() => navigate('/cadastro')}
          onNavigatePortal={navigate}
        />
      </>
    );
  }

  // Rota /loja ou /lojista -> Admin da loja
  if (wantsLoja) {
    if (currentUser?.role === 'lojista') {
      return (
        <>
          <ZunetStatusBarTheme isCrimsonHeader={false} />
          <StoreAdminApp
            onLogout={handleLogout}
            onOpenPlans={() => navigate('/planos')}
          />
        </>
      );
    }
    return (
      <>
        <ZunetStatusBarTheme isCrimsonHeader={false} />
        <AuthScreen
          key="portal-loja"
          portalHint="loja"
          activeOtherRoleLabel={activeRoleLabel}
          onBackToActiveRole={
            currentUser ? () => navigate(activeRolePath) : undefined
          }
          onStartStoreRegistration={() => navigate('/cadastro')}
          onNavigatePortal={navigate}
        />
      </>
    );
  }

  // 3. Rota /login ou /cadastro-cliente -> Entrar ou criar conta
  if (wantsLogin || wantsClientSignup) {
    return renderWithSplashOverlay(
      <AuthScreen
        key={wantsClientSignup ? 'portal-client-signup' : 'portal-login'}
        portalHint="geral"
        initialView={wantsClientSignup ? 'signup' : 'login'}
        activeOtherRoleLabel={activeRoleLabel}
        onBackToActiveRole={
          currentUser ? () => navigate(activeRolePath) : undefined
        }
        onStartStoreRegistration={() => navigate('/cadastro')}
        onNavigatePortal={navigate}
        onChangeCity={() => navigate('/cidade')}
        onContinueAsGuest={() => navigate('/')}
      />
    );
  }

  // 4. Rota /, /home, /inicio, /cliente -> Área do cliente (ou fluxo de entrada)
  if (wantsHome) {
    // Se cliente logado ou modo visitante -> Área do cliente
    if (currentUser?.role === 'cliente' || (!currentUser && state.guestMode)) {
      return renderWithSplashOverlay(
        <ClientApp
          onStartStoreRegistration={() => navigate('/cadastro')}
          onStartClientSignup={() => navigate('/cadastro-cliente')}
          onLogout={handleLogout}
          onOpenCitySelect={() => setPickingCityFromApp(true)}
          onRequireAuth={() => navigate('/login')}
          suppressStatusBarTheme={showSplash}
        />,
        false
      );
    }

    // Se ainda não escolheu a cidade e não está logado -> Sua cidade
    if (!currentUser && !selectedCity) {
      return renderWithSplashOverlay(
        <CitySelectScreen
          onContinue={() => navigate('/login')}
          onOpenClientApp={() => navigate('/')}
        />
      );
    }

    // Se já escolheu a cidade (ou logado em outro perfil) -> Entrar ou criar conta
    const homePortalHint: AuthPortalHint = currentUser ? 'cliente' : 'geral';
    return renderWithSplashOverlay(
      <AuthScreen
        key={`portal-${homePortalHint}`}
        portalHint={homePortalHint}
        activeOtherRoleLabel={activeRoleLabel}
        onBackToActiveRole={
          currentUser ? () => navigate(activeRolePath) : undefined
        }
        onStartStoreRegistration={() => navigate('/cadastro')}
        onNavigatePortal={navigate}
        onChangeCity={() => navigate('/cidade')}
        onContinueAsGuest={() => navigate('/')}
      />
    );
  }

  // Qualquer outra rota desconhecida
  if (currentUser?.role === 'admin') {
    if (masterAdminToken) {
      return (
        <>
          <ZunetStatusBarTheme isCrimsonHeader={false} />
          <MasterAdminApp
            onLogout={handleLogout}
            onOpenPlans={() => navigate('/planos')}
            onNavigatePortal={navigate}
          />
        </>
      );
    }
    if (!masterSessionChecked) {
      return (
        <div className="min-h-dvh w-full flex items-center justify-center bg-[#16181D] text-white text-[14px] font-semibold">
          Validando sessão MASTER ADMIN...
        </div>
      );
    }
    return (
      <>
        <ZunetStatusBarTheme isCrimsonHeader={false} />
        <AuthScreen
          key="portal-mestre-fallback"
          portalHint="mestre"
          onStartStoreRegistration={() => navigate('/cadastro')}
          onNavigatePortal={navigate}
        />
      </>
    );
  }
  if (operationalAdmin && operationalAdminToken) {
    return (
      <>
        <ZunetStatusBarTheme isCrimsonHeader={false} />
        <OperationalAdminApp onLogout={handleLogout} />
      </>
    );
  }
  if (currentUser?.role === 'lojista') {
    return (
      <>
        <ZunetStatusBarTheme isCrimsonHeader={false} />
        <StoreAdminApp
          onLogout={handleLogout}
          onOpenPlans={() => navigate('/planos')}
        />
      </>
    );
  }
  if (currentUser?.role === 'cliente' || state.guestMode) {
    return renderWithSplashOverlay(
      <ClientApp
        onStartStoreRegistration={() => navigate('/cadastro')}
        onStartClientSignup={() => navigate('/cadastro-cliente')}
        onLogout={handleLogout}
        onOpenCitySelect={() => setPickingCityFromApp(true)}
        onRequireAuth={() => navigate('/login')}
        suppressStatusBarTheme={showSplash}
      />,
      false
    );
  }

  if (!selectedCity) {
    return renderWithSplashOverlay(
      <CitySelectScreen
        onContinue={() => navigate('/login')}
        onOpenClientApp={() => navigate('/')}
      />
    );
  }

  return renderWithSplashOverlay(
    <AuthScreen
      key="portal-fallback"
      portalHint="geral"
      onStartStoreRegistration={() => navigate('/cadastro')}
      onNavigatePortal={navigate}
      onChangeCity={() => navigate('/cidade')}
      onContinueAsGuest={() => navigate('/')}
    />
  );
}

export default function App() {
  const [mapsQuotaExceeded, setMapsQuotaExceeded] = useState(false);

  useEffect(() => {
    const handleQuotaExceeded = () => setMapsQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', handleQuotaExceeded);
    return () => {
      window.removeEventListener('gmp-quota-exceeded', handleQuotaExceeded);
    };
  }, []);

  useEffect(() => {
    const syncIosStandaloneHeight = () => {
      const isIOS =
        /iP(hone|ad|od)/.test(navigator.userAgent) ||
        (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
      const isStandalone =
        (window.navigator as Navigator & { standalone?: boolean }).standalone === true ||
        window.matchMedia('(display-mode: standalone)').matches;

      if (!isIOS || !isStandalone) {
        document.documentElement.style.removeProperty('--zunet-app-height');
        return;
      }

      const isLandscape = window.innerWidth > window.innerHeight;
      const expectedWidth = isLandscape
        ? Math.max(window.screen.width, window.screen.height)
        : Math.min(window.screen.width, window.screen.height);
      const physicalHeight = isLandscape
        ? Math.min(window.screen.width, window.screen.height)
        : Math.max(window.screen.width, window.screen.height);

      // Corrige o bug do WebKit em PWA standalone (black-translucent + viewport-fit=cover)
      // que encurta 100dvh/innerHeight em ~59-96px e deixa espaço branco abaixo da barra inferior.
      if (Math.abs(window.innerWidth - expectedWidth) <= 4 && physicalHeight > 0) {
        const diff = physicalHeight - window.innerHeight;
        if (diff >= 0 && diff <= 160) {
          document.documentElement.style.setProperty('--zunet-app-height', `${physicalHeight}px`);
          return;
        }
      }
      document.documentElement.style.removeProperty('--zunet-app-height');
    };

    let focusOutTimer: number | undefined;
    const handleFocusOut = () => {
      window.clearTimeout(focusOutTimer);
      focusOutTimer = window.setTimeout(() => {
        window.scrollTo(0, 0);
        syncIosStandaloneHeight();
      }, 60);
    };

    syncIosStandaloneHeight();
    window.addEventListener('resize', syncIosStandaloneHeight);
    window.addEventListener('orientationchange', syncIosStandaloneHeight);
    window.addEventListener('pageshow', syncIosStandaloneHeight);
    window.addEventListener('focusout', handleFocusOut);
    window.visualViewport?.addEventListener('resize', syncIosStandaloneHeight);

    return () => {
      window.clearTimeout(focusOutTimer);
      window.removeEventListener('resize', syncIosStandaloneHeight);
      window.removeEventListener('orientationchange', syncIosStandaloneHeight);
      window.removeEventListener('pageshow', syncIosStandaloneHeight);
      window.removeEventListener('focusout', handleFocusOut);
      window.visualViewport?.removeEventListener('resize', syncIosStandaloneHeight);
    };
  }, []);

  return (
    <ThemeProvider>
      <KoraErrorBoundary>
        {mapsQuotaExceeded && (
          <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
            <span>
              Google Maps Platform quota reached. If you are the app owner, visit{' '}
              <a
                href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
                target="_blank"
                rel="noopener noreferrer"
                className="underline font-semibold text-amber-950 hover:text-amber-800"
              >
                maps developer site
              </a>{' '}
              for instructions to update your account.
            </span>
          </div>
        )}
        <KoraProvider>
          <KoraRouter />
          <OfflineIndicator />
        </KoraProvider>
      </KoraErrorBoundary>
    </ThemeProvider>
  );
}

