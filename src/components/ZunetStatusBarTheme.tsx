import { useEffect } from 'react';

interface StatusBarThemeProps {
  isCrimsonHeader: boolean;
}

export function ZunetStatusBarTheme({ isCrimsonHeader }: StatusBarThemeProps) {
  useEffect(() => {
    const color = isCrimsonHeader ? '#B91C1C' : '#FFFFFF';
    const barStyle = isCrimsonHeader ? 'black-translucent' : 'default';

    if (isCrimsonHeader) {
      // Metade superior vermelha (barra de status) + metade inferior branca (safe-area do fundo)
      document.documentElement.style.background =
        'linear-gradient(to bottom, #B91C1C 0%, #B91C1C 50%, #FFFFFF 50%, #FFFFFF 100%)';
      document.body.style.background =
        'linear-gradient(to bottom, #B91C1C 0%, #B91C1C 50%, #FFFFFF 50%, #FFFFFF 100%)';
    } else {
      document.documentElement.style.background = '#FFFFFF';
      document.body.style.background = '#FFFFFF';
    }

    // Atualiza a meta theme-color
    let themeMeta = document.querySelector('meta[name="theme-color"]');
    if (!themeMeta) {
      themeMeta = document.createElement('meta');
      themeMeta.setAttribute('name', 'theme-color');
      document.head.appendChild(themeMeta);
    }
    themeMeta.setAttribute('content', color);

    // Atualiza o estilo da barra de status no iOS
    let appleMeta = document.querySelector('meta[name="apple-mobile-web-app-status-bar-style"]');
    if (!appleMeta) {
      appleMeta = document.createElement('meta');
      appleMeta.setAttribute('name', 'apple-mobile-web-app-status-bar-style');
      document.head.appendChild(appleMeta);
    }
    appleMeta.setAttribute('content', barStyle);
  }, [isCrimsonHeader]);

  return null;
}
