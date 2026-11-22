import React, { useCallback, useEffect, useState } from 'react';
import { AuthPortalHint, AuthScreen } from './components/AuthScreen';
import { ClientApp } from './components/client/ClientApp';
import { MasterAdminApp } from './components/master/MasterAdminApp';
import { CitySelectScreen } from './components/onboarding/CitySelectScreen';
import { SplashScreen } from './components/onboarding/SplashScreen';
import { StoreAdminApp } from './components/store/StoreAdminApp';
import { StoreRegistration } from './components/StoreRegistration';
import { KoraProvider, useKora } from './context/KoraContext';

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
        <div className="h-dvh w-full bg-[#FAFAFB] flex items-center justify-center p-6">
          <div className="w-full max-w-[360px] bg-white border border-[#E3E4E8] rounded-[16px] p-5 text-center space-y-3">
            <h1 className="text-[18px] font-extrabold text-[#16181D]">
              Algo saiu do esperado
            </h1>
            <p className="text-[13px] text-[#5F6368]">
              Recarregue os dados locais do Kora para continuar normalmente.
            </p>
            <button
              type="button"
              onClick={() => {
                try {
                  localStorage.removeItem('kora_balsas_state_v3');
                  localStorage.removeItem('kora_balsas_state_v2');
                } catch {
                  // ignore
                }
                window.location.href = '/';
              }}
              className="w-full h-[48px] rounded-[12px] bg-[#C42A44] text-white text-[14px] font-bold"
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

function shouldShowInitialSplash(path: string): boolean {
  return (
    path === '/' ||
    path === '/home' ||
    path === '/inicio' ||
    path === '/cliente' ||
    path === '/splash'
  );
}

function KoraRouter() {
  const { state, currentUser, selectedCity, logout } = useKora();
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
  }, []);

  const handleSplashFinish = useCallback(() => {
    setShowSplash(false);

    // Se já está logado -> vai direto para a área do perfil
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

    // Se já escolheu a cidade e estava em modo visitante -> vai para a Área do cliente
    if (selectedCity && state.guestMode) {
      navigate('/');
      return;
    }

    // Se já escolheu a cidade antes -> pula para Entrar ou criar conta
    if (selectedCity) {
      navigate('/login');
      return;
    }

    // Caso contrário -> Sua cidade
    navigate('/cidade');
  }, [currentUser, selectedCity, state.guestMode, navigate]);

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  // 1. Splash (dura ~2s no fluxo inicial ou em /splash)
  if (showSplash) {
    return <SplashScreen onFinish={handleSplashFinish} durationMs={2000} />;
  }

  // Cadastro da loja em 4 passos
  const isRegistration =
    routePath === '/cadastro' || routePath === '/cadastro-loja';

  if (isRegistration) {
    return (
      <StoreRegistration
        onBack={() => navigate(currentUser ? '/' : '/login')}
        onComplete={() => navigate('/loja')}
      />
    );
  }

  // 2. Sua cidade (rota /cidade ou troca de cidade a partir do app)
  if (routePath === '/cidade' || pickingCityFromApp) {
    const canGoBack = Boolean(selectedCity && (currentUser || state.guestMode || pickingCityFromApp));
    return (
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
    routePath === '/mestre' ||
    routePath === '/admin' ||
    routePath.startsWith('/mestre/') ||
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

  const activeRoleLabel =
    currentUser?.role === 'cliente'
      ? 'App do cliente'
      : currentUser?.role === 'lojista'
      ? 'Painel da loja'
      : currentUser?.role === 'admin'
      ? 'Admin mestre'
      : null;

  const activeRolePath =
    currentUser?.role === 'admin'
      ? '/mestre'
      : currentUser?.role === 'lojista'
      ? '/loja'
      : '/';

  // Rota /admin ou /mestre -> Admin mestre
  if (wantsMestre) {
    if (currentUser?.role === 'admin') {
      return <MasterAdminApp onLogout={handleLogout} />;
    }
    return (
      <AuthScreen
        key="portal-mestre"
        portalHint="mestre"
        activeOtherRoleLabel={activeRoleLabel}
        onBackToActiveRole={
          currentUser ? () => navigate(activeRolePath) : undefined
        }
        onStartStoreRegistration={() => navigate('/cadastro')}
        onNavigatePortal={navigate}
      />
    );
  }

  // Rota /loja ou /lojista -> Admin da loja
  if (wantsLoja) {
    if (currentUser?.role === 'lojista') {
      return <StoreAdminApp onLogout={handleLogout} />;
    }
    return (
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
    );
  }

  // 3. Rota /login -> Entrar ou criar conta
  if (wantsLogin) {
    return (
      <AuthScreen
        key="portal-login"
        portalHint="geral"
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
      return (
        <ClientApp
          onStartStoreRegistration={() => navigate('/cadastro')}
          onLogout={handleLogout}
          onOpenCitySelect={() => setPickingCityFromApp(true)}
          onRequireAuth={() => navigate('/login')}
        />
      );
    }

    // Se ainda não escolheu a cidade e não está logado -> Sua cidade
    if (!currentUser && !selectedCity) {
      return (
        <CitySelectScreen
          onContinue={() => navigate('/login')}
          onOpenClientApp={() => navigate('/')}
        />
      );
    }

    // Se já escolheu a cidade (ou logado em outro perfil) -> Entrar ou criar conta
    const homePortalHint: AuthPortalHint = currentUser ? 'cliente' : 'geral';
    return (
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
    return <MasterAdminApp onLogout={handleLogout} />;
  }
  if (currentUser?.role === 'lojista') {
    return <StoreAdminApp onLogout={handleLogout} />;
  }
  if (currentUser?.role === 'cliente' || state.guestMode) {
    return (
      <ClientApp
        onStartStoreRegistration={() => navigate('/cadastro')}
        onLogout={handleLogout}
        onOpenCitySelect={() => setPickingCityFromApp(true)}
        onRequireAuth={() => navigate('/login')}
      />
    );
  }

  if (!selectedCity) {
    return (
      <CitySelectScreen
        onContinue={() => navigate('/login')}
        onOpenClientApp={() => navigate('/')}
      />
    );
  }

  return (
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
  return (
    <KoraErrorBoundary>
      <KoraProvider>
        <KoraRouter />
      </KoraProvider>
    </KoraErrorBoundary>
  );
}
