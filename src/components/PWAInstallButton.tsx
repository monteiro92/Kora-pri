import React, { useState } from 'react';
import { Download, Share, PlusSquare, WifiOff, X } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC<{ onInstalled?: () => void }> = ({
  onInstalled,
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={async () => {
          const accepted = await install();
          if (accepted) onInstalled?.();
        }}
        className="w-full h-[46px] px-3 rounded-xl flex items-center gap-3 text-[14px] font-medium text-white bg-[#B91C1C] hover:bg-[#991B1B] transition-colors"
      >
        <Download size={18} />
        <span>Instalar aplicativo ZUNET</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className="w-full h-[46px] px-3 rounded-xl flex items-center gap-3 text-[14px] font-medium text-[#B91C1C] border border-[#FECACA] bg-[#FEF2F2] hover:bg-[#FEE2E2] transition-colors"
        >
          <Download size={18} />
          <span>Instalar no iPhone</span>
        </button>

        {showIOSGuide && (
          <div
            onClick={() => setShowIOSGuide(false)}
            className="fixed inset-0 z-[70] flex items-center justify-center bg-black/55 p-4"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-xl space-y-4"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-3">
                  <img
                    src="/apple-touch-icon.png?v=5"
                    alt="ZUNET"
                    className="w-11 h-11 rounded-xl border border-[#E4E4E7] shrink-0"
                  />
                  <div>
                    <h3 className="text-[16px] font-semibold text-[#111827]">
                      Instalar ZUNET no iPhone
                    </h3>
                    <p className="text-[13px] text-[#52525B]">
                      Adicione à Tela de Início para abrir como app
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label="Fechar"
                  className="w-8 h-8 flex items-center justify-center text-[#52525B]"
                >
                  <X size={18} />
                </button>
              </div>

              <div className="space-y-2.5 text-[13px] text-[#374151]">
                <div className="flex items-center gap-2.5 p-2.5 rounded-xl bg-[#F9FAFB] border border-[#F3F4F6]">
                  <Share size={17} className="text-[#B91C1C] shrink-0" />
                  <span>
                    1. Toque no botão <strong>Compartilhar</strong> na barra do Safari.
                  </span>
                </div>
                <div className="flex items-center gap-2.5 p-2.5 rounded-xl bg-[#F9FAFB] border border-[#F3F4F6]">
                  <PlusSquare size={17} className="text-[#B91C1C] shrink-0" />
                  <span>
                    2. Role e toque em <strong>Adicionar à Tela de Início</strong>.
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="w-full h-[44px] rounded-xl bg-[#B91C1C] hover:bg-[#991B1B] text-white text-[14px] font-medium transition-colors"
              >
                Entendi
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div className="fixed bottom-20 left-4 z-[60] flex items-center gap-2 rounded-xl bg-amber-600 px-3 py-2 text-[13px] font-semibold text-white shadow-lg">
      <WifiOff size={14} className="shrink-0" />
      <span>Modo offline — exibindo dados salvos</span>
    </div>
  );
};
