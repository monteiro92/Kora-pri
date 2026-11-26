import { useEffect } from 'react';

interface StatusBarThemeProps {
  isCrimsonHeader: boolean;
}

export function ZunetStatusBarTheme({ isCrimsonHeader }: StatusBarThemeProps) {
  useEffect(() => {
    const color = isCrimsonHeader ? '#B91C1C' : '#FFFFFF';
    const barStyle = isCrimsonHeader ? 'black-translucent' : 'default';

    if (isCrimsonHeader) {
      document.documentElement.style.background = '';
      document.body.style.background = '';
      document.documentElement.style.backgroundColor = '#B91C1C';
      document.body.style.backgroundColor = '#B91C1C';
    } else {
      document.documentElement.style.background = '';
      document.body.style.background = '';
      document.documentElement.style.backgroundColor = '#FFFFFF';
      document.body.style.backgroundColor = '#FFFFFF';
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
