import React, { useEffect, useRef, useState } from 'react';
import { Download, Image as ImageIcon, Printer, Trash2 } from 'lucide-react';
import { Store } from '../../types';

type IconMode = 'sigla' | 'logo';
type PlaqueSize = 'padrao' | 'grande';
type LogoFit = 'cover' | 'contain';
type LogoBg = 'escuro' | 'branco';

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

export function ReviewPlaqueGenerator({
  store,
  onFeedback,
}: {
  store: Store;
  onFeedback?: (msg: string) => void;
}) {
  const defaultSlug = store.name
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

  const [iconMode, setIconMode] = useState<IconMode>('sigla');
  const [logoDataUrl, setLogoDataUrl] = useState<string | null>(null);
  const [logoFit, setLogoFit] = useState<LogoFit>('cover');
  const [logoBg, setLogoBg] = useState<LogoBg>('escuro');

  const [sigla, setSigla] = useState(store.initials.slice(0, 3) || 'Z');
  const [storeName, setStoreName] = useState(store.name.slice(0, 24) || 'ZUNET');
  const [rating, setRating] = useState(
    store.rating ? store.rating.toFixed(1) : '4.9'
  );
  const [city, setCity] = useState(store.city || 'Balsas - MA');
  const [plaqueSize, setPlaqueSize] = useState<PlaqueSize>('padrao');
  const [reviewUrl, setReviewUrl] = useState(
    `https://zunet.com.br/?loja=${defaultSlug || store.id}`
  );
  const [debouncedUrl, setDebouncedUrl] = useState(
    `https://zunet.com.br/?loja=${defaultSlug || store.id}`
  );
  const [headline, setHeadline] = useState('AVALIE NOSSO SERVIÇO NO');
  const [exporting, setExporting] = useState(false);
  const [localMsg, setLocalMsg] = useState<{
    text: string;
    type: 'sucesso' | 'erro';
  } | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const logoImgRef = useRef<HTMLImageElement | null>(null);
  const qrImgRef = useRef<HTMLImageElement | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedUrl(reviewUrl.trim() || 'https://zunet.com.br');
    }, 350);
    return () => window.clearTimeout(timer);
  }, [reviewUrl]);

  const showMessage = (text: string, type: 'sucesso' | 'erro' = 'sucesso') => {
    setLocalMsg({ text, type });
    if (onFeedback && type === 'sucesso') {
      onFeedback(text);
    }
    window.setTimeout(() => setLocalMsg(null), 3500);
  };

  const handleToggleIconMode = (mode: IconMode) => {
    if (mode === 'logo' && !logoDataUrl) {
      fileInputRef.current?.click();
      return;
    }
    setIconMode(mode);
  };

  const handleLogoFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) {
      if (!logoDataUrl) setIconMode('sigla');
      return;
    }
    if (!file.type.startsWith('image/')) {
      showMessage(
        'Selecione um arquivo de imagem válido (PNG, JPG ou SVG).',
        'erro'
      );
      return;
    }
    const reader = new FileReader();
    reader.onload = (ev) => {
      const result = typeof ev.target?.result === 'string' ? ev.target.result : null;
      if (!result) return;
      setLogoDataUrl(result);
      setIconMode('logo');
      showMessage('Logo da loja adicionada à placa.');
    };
    reader.readAsDataURL(file);
  };

  const handleRemoveLogo = () => {
    setLogoDataUrl(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
    setIconMode('sigla');
    showMessage('Logo removida.');
  };

  const qrSrc = `https://api.qrserver.com/v1/create-qr-code/?size=240x240&margin=0&data=${encodeURIComponent(
    debouncedUrl
  )}`;

  const displayName = storeName.trim() || 'ZUNET';
  const displaySigla = sigla.trim() || 'Z';
  const displayRating = rating.trim() || '4.9';
  const displayCity = city.trim() || 'Balsas - MA';
  const displayHeadline = headline.trim() || 'AVALIE NOSSO SERVIÇO NO';

  const siglaFontClass =
    displaySigla.length === 1
      ? 'text-[42px]'
      : displaySigla.length === 2
      ? 'text-[28px]'
      : 'text-[21px]';

  const nameFontClass =
    displayName.length > 15
      ? 'text-[20px]'
      : displayName.length > 11
      ? 'text-[24px]'
      : 'text-[27px]';

  const handlePrint = () => {
    window.print();
  };

  const handleDownloadPNG = async () => {
    try {
      setExporting(true);
      const scale = 3;
      const baseW = plaqueSize === 'grande' ? 410 : 350;
      const baseH = plaqueSize === 'grande' ? 615 : 530;
      const W = baseW * scale;
      const H = baseH * scale;
      const ratioY = baseH / 530;

      const canvas = document.createElement('canvas');
      canvas.width = W;
      canvas.height = H;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas indisponível');

      // 1. Fundo externo preto fosco arredondado
      drawRoundedRect(ctx, 0, 0, W, H, (plaqueSize === 'grande' ? 32 : 28) * scale);
      ctx.fillStyle = '#0b0b0c';
      ctx.fill();

      // 2. Borda interna com gradiente colorido
      const padExt = (plaqueSize === 'grande' ? 13 : 11) * scale;
      const innerW = W - padExt * 2;
      const innerH = H - padExt * 2;
      const gradBorda = ctx.createLinearGradient(0, 0, W, H);
      gradBorda.addColorStop(0, '#e11d48');
      gradBorda.addColorStop(0.5, '#f8fafc');
      gradBorda.addColorStop(1, '#facc15');

      drawRoundedRect(ctx, padExt, padExt, innerW, innerH, 20 * scale);
      ctx.lineWidth = 3 * scale;
      ctx.strokeStyle = gradBorda;
      ctx.stroke();

      // 3. Estrelas e Nota
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#fbbf24';
      ctx.font = `800 ${22 * scale}px Inter, sans-serif`;
      ctx.fillText(`★★★★★ ${displayRating}`, W / 2, 52 * ratioY * scale);

      // 4. Frase Superior
      ctx.fillStyle = '#ffffff';
      ctx.font = `800 ${14.5 * scale}px Inter, sans-serif`;
      ctx.fillText(displayHeadline.toUpperCase(), W / 2, 82 * ratioY * scale);

      // 5. Quadrado da Logo ou Sigla
      const boxSize = 76 * scale;
      const boxX = (W - boxSize) / 2;
      const boxY = 112 * ratioY * scale;
      const useWhiteBg = iconMode === 'logo' && Boolean(logoDataUrl) && logoBg === 'branco';

      drawRoundedRect(ctx, boxX, boxY, boxSize, boxSize, 18 * scale);
      ctx.fillStyle = useWhiteBg ? '#ffffff' : '#1c1c1f';
      ctx.fill();
      ctx.lineWidth = 1 * scale;
      ctx.strokeStyle = 'rgba(255,255,255,0.1)';
      ctx.stroke();

      if (
        iconMode === 'logo' &&
        logoDataUrl &&
        logoImgRef.current &&
        logoImgRef.current.complete &&
        logoImgRef.current.naturalWidth > 0
      ) {
        ctx.save();
        drawRoundedRect(ctx, boxX, boxY, boxSize, boxSize, 18 * scale);
        ctx.clip();

        const padLogo = logoFit === 'contain' ? 8 * scale : 0;
        const targetW = boxSize - padLogo * 2;
        const targetH = boxSize - padLogo * 2;
        const img = logoImgRef.current;
        const imgRatio = img.naturalWidth / img.naturalHeight;

        let drawW = targetW;
        let drawH = targetH;
        let drawX = boxX + padLogo;
        let drawY = boxY + padLogo;

        if (logoFit === 'contain') {
          if (imgRatio > 1) {
            drawH = targetW / imgRatio;
            drawY += (targetH - drawH) / 2;
          } else {
            drawW = targetH * imgRatio;
            drawX += (targetW - drawW) / 2;
          }
        } else {
          if (imgRatio > 1) {
            drawW = targetH * imgRatio;
            drawX -= (drawW - targetW) / 2;
          } else {
            drawH = targetW / imgRatio;
            drawY -= (drawH - targetH) / 2;
          }
        }

        ctx.drawImage(img, drawX, drawY, drawW, drawH);
        ctx.restore();
      } else {
        ctx.fillStyle = '#e11d48';
        const fontSizeSigla =
          displaySigla.length === 1 ? 44 : displaySigla.length === 2 ? 30 : 22;
        ctx.font = `900 ${fontSizeSigla * scale}px Inter, sans-serif`;
        ctx.fillText(displaySigla, W / 2, boxY + boxSize / 2 + 2 * scale);
      }

      // 6. Nome da Loja
      ctx.fillStyle = '#ffffff';
      const fontSizeNome =
        displayName.length > 15 ? 21 : displayName.length > 11 ? 25 : 28;
      ctx.font = `800 ${fontSizeNome * scale}px Inter, sans-serif`;
      ctx.fillText(displayName, W / 2, 215 * ratioY * scale);

      // 7. Texto "ESCANEIE O QR CODE"
      ctx.fillStyle = '#e4e4e7';
      ctx.font = `700 ${11 * scale}px Inter, sans-serif`;
      ctx.fillText('ESCANEIE O QR CODE', W / 2, 252 * ratioY * scale);

      // 8. Moldura Colorida do QR Code
      const qrOuter = 177 * scale;
      const qrX = (W - qrOuter) / 2;
      const qrY = 266 * ratioY * scale;
      const gradQR = ctx.createLinearGradient(qrX, qrY, qrX + qrOuter, qrY + qrOuter);
      gradQR.addColorStop(0, '#e11d48');
      gradQR.addColorStop(0.35, '#22c55e');
      gradQR.addColorStop(0.7, '#facc15');
      gradQR.addColorStop(1, '#3b82f6');

      drawRoundedRect(ctx, qrX, qrY, qrOuter, qrOuter, 20 * scale);
      ctx.fillStyle = gradQR;
      ctx.fill();

      const qrPad = 4.5 * scale;
      const qrInner = qrOuter - qrPad * 2;
      drawRoundedRect(ctx, qrX + qrPad, qrY + qrPad, qrInner, qrInner, 16 * scale);
      ctx.fillStyle = '#ffffff';
      ctx.fill();

      if (qrImgRef.current && qrImgRef.current.complete && qrImgRef.current.naturalWidth > 0) {
        const qrCodeDrawSize = 144 * scale;
        const qrCodeOffset = (qrOuter - qrCodeDrawSize) / 2;
        ctx.drawImage(
          qrImgRef.current,
          qrX + qrCodeOffset,
          qrY + qrCodeOffset,
          qrCodeDrawSize,
          qrCodeDrawSize
        );
      }

      // 9. Rodapé
      ctx.fillStyle = '#d4d4d8';
      ctx.font = `400 ${11 * scale}px Inter, sans-serif`;
      ctx.fillText('Avalie-nos para nos ajudar a crescer!', W / 2, 468 * ratioY * scale);
      ctx.fillText('Sua opinião é muito importante!', W / 2, 483 * ratioY * scale);

      ctx.fillStyle = '#ffffff';
      ctx.font = `700 ${11.5 * scale}px Inter, sans-serif`;
      ctx.fillText(displayCity, W / 2, 500 * ratioY * scale);

      // 10. Assinatura ZUNET. no canto inferior direito
      ctx.textAlign = 'right';
      ctx.font = `900 ${15 * scale}px Inter, sans-serif`;
      const rightMargin = W - 26 * scale;
      const bottomY = 500 * ratioY * scale;

      ctx.fillStyle = '#e11d48';
      ctx.fillText('.', rightMargin, bottomY);
      const wPonto = ctx.measureText('.').width;

      ctx.fillStyle = '#ffffff';
      ctx.fillText('NET', rightMargin - wPonto, bottomY);
      const wNet = ctx.measureText('NET').width;

      ctx.fillStyle = '#e11d48';
      ctx.fillText('ZU', rightMargin - wPonto - wNet, bottomY);

      const linkDownload = document.createElement('a');
      const fileSlug = displayName.toLowerCase().replace(/\s+/g, '-');
      linkDownload.download = `placa-avaliacao-${fileSlug}.png`;
      linkDownload.href = canvas.toDataURL('image/png');
      linkDownload.click();

      showMessage('Imagem PNG em alta resolução baixada com sucesso.');
    } catch {
      showMessage(
        'Não foi possível exportar PNG. Use o botão "Imprimir / PDF".',
        'erro'
      );
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col overflow-hidden bg-[var(--z-canvas)]">
      <div className="bg-white px-4 pt-5 pb-3.5 border-b border-[#ECEDF0] shrink-0">
        <div className="flex items-center justify-between gap-2 h-[44px]">
          <div className="min-w-0">
            <div className="text-[12px] text-[#5F6368] font-semibold truncate">
              {store.name} · Gerador de Display
            </div>
            <div className="text-[20px] font-extrabold tracking-[-0.5px] truncate">
              Placa de avaliação
            </div>
          </div>
          <span className="h-[30px] px-2.5 rounded-full bg-[#16181D] text-white text-[11px] font-bold flex items-center shrink-0 whitespace-nowrap">
            {plaqueSize === 'grande' ? '15 x 21 cm' : '10 x 15 cm'}
          </span>
        </div>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto px-4 pt-3.5 pb-8 space-y-4">
        {localMsg && (
          <div
            className={`rounded-[12px] px-3.5 py-2.5 text-[13px] font-semibold border ${
              localMsg.type === 'sucesso'
                ? 'bg-[#EAF6EE] text-[#17692F] border-[#BFE3CB]'
                : 'bg-[#FFF2F3] text-[#A8203A] border-[#F5C2CB]'
            }`}
          >
            {localMsg.text}
          </div>
        )}

        {/* Pré-visualização em tempo real da Placa ZUNET */}
        <div className="flex flex-col items-center">
          <div className="text-[12px] font-semibold text-[#5F6368] mb-2">
            Pré-visualização em tempo real
          </div>

          <div
            data-theme-static="true"
            className={`kora-plaque-print w-full max-w-[332px] bg-[#0b0b0c] rounded-[28px] p-[11px] flex flex-col shadow-[0_18px_36px_-10px_rgba(0,0,0,0.42)] transition-all ${
              plaqueSize === 'grande' ? 'min-h-[545px]' : 'min-h-[505px]'
            }`}
          >
            <div className="kora-plaque-border w-full flex-1 rounded-[20px] px-5 pt-6 pb-4 flex flex-col items-center justify-between text-center text-white">
              {/* Topo: Estrelas + Nota + Chamada */}
              <div className="w-full">
                <div className="flex items-center justify-center gap-2 mb-2">
                  <span
                    className="text-[#fbbf24] text-[21px] tracking-[3px] leading-none"
                    aria-label="5 estrelas"
                  >
                    ★★★★★
                  </span>
                  <span className="text-[#fbbf24] text-[21px] font-extrabold leading-none tabular-nums">
                    {displayRating}
                  </span>
                </div>
                <div className="text-[13.5px] font-extrabold tracking-[0.5px] uppercase text-white mb-4">
                  {displayHeadline}
                </div>
              </div>

              {/* Centro Superior: Logo ou Sigla + Nome */}
              <div className="flex flex-col items-center w-full">
                <div
                  className={`w-[74px] h-[74px] rounded-[18px] border flex items-center justify-center mb-3 shadow-[0_8px_16px_rgba(0,0,0,0.45)] overflow-hidden transition-colors ${
                    iconMode === 'logo' && logoDataUrl && logoBg === 'branco'
                      ? 'bg-white border-white/25'
                      : 'bg-[#1c1c1f] border-white/10'
                  } ${
                    iconMode === 'logo' && logoDataUrl && logoFit === 'contain'
                      ? 'p-2'
                      : ''
                  }`}
                >
                  {iconMode === 'logo' && logoDataUrl ? (
                    <img
                      ref={logoImgRef}
                      src={logoDataUrl}
                      alt={`Logo ${displayName}`}
                      className={`w-full h-full block ${
                        logoFit === 'contain' ? 'object-contain' : 'object-cover'
                      }`}
                    />
                  ) : (
                    <span
                      className={`text-[#e11d48] font-black leading-none -translate-y-0.5 ${siglaFontClass}`}
                    >
                      {displaySigla}
                    </span>
                  )}
                </div>

                <div
                  className={`font-extrabold tracking-[0.4px] text-white mb-4 break-words max-w-full leading-tight ${nameFontClass}`}
                >
                  {displayName}
                </div>
              </div>

              {/* Centro Inferior: QR Code */}
              <div className="flex flex-col items-center">
                <div className="text-[10.5px] font-bold tracking-[1.2px] uppercase text-[#e4e4e7] mb-2">
                  ESCANEIE O QR CODE
                </div>
                <div className="kora-qr-frame p-[4.5px] rounded-[20px] mb-4 shadow-[0_10px_24px_rgba(0,0,0,0.4)]">
                  <div className="bg-white p-3 rounded-[16px] w-[160px] h-[160px] flex items-center justify-center">
                    <img
                      ref={qrImgRef}
                      crossOrigin="anonymous"
                      src={qrSrc}
                      alt="QR Code Avaliação ZUNET"
                      className="w-[136px] h-[136px] object-contain block"
                    />
                  </div>
                </div>
              </div>

              {/* Rodapé */}
              <div className="w-full relative pt-0.5 pb-0.5">
                <p className="text-[10.5px] text-[#d4d4d8] leading-[1.4]">
                  Avalie-nos para nos ajudar a crescer!
                  <br />
                  Sua opinião é muito importante!
                </p>
                <p className="text-[11.5px] font-bold text-white mt-0.5">
                  {displayCity}
                </p>
                <div
                  className="absolute right-0.5 bottom-0 text-[14px] font-black tracking-[-0.5px] leading-none select-none"
                  aria-label="ZUNET."
                >
                  <span className="text-[#e11d48]">ZU</span>
                  <span className="text-white">NET</span>
                  <span className="text-[#e11d48]">.</span>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Botões de Ação */}
        <div className="flex gap-2">
          <button
            type="button"
            onClick={handlePrint}
            className="flex-1 h-[48px] rounded-[14px] bg-[#16181D] hover:bg-[#262932] text-white text-[13.5px] font-bold flex items-center justify-center gap-1.5 transition-colors"
          >
            <Printer size={17} strokeWidth={2} className="text-[var(--brand)]" />
            <span>Imprimir / PDF</span>
          </button>
          <button
            type="button"
            disabled={exporting}
            onClick={handleDownloadPNG}
            className="flex-1 h-[48px] rounded-[14px] bg-[var(--brand)] hover:bg-[var(--brand-hover)] disabled:opacity-60 text-white text-[13.5px] font-bold flex items-center justify-center gap-1.5 transition-colors"
          >
            <Download size={17} strokeWidth={2} />
            <span>{exporting ? 'Gerando...' : 'Baixar PNG'}</span>
          </button>
        </div>

        {/* Painel de Personalização */}
        <div className="bg-white border border-[#E6E8EE] rounded-[18px] p-4 space-y-4">
          <div>
            <h2 className="text-[16px] font-extrabold text-[#16181D]">
              Personalizar Placa
            </h2>
            <p className="text-[12.5px] text-[#5F6368] mt-0.5">
              Adicione a logo da loja e configure os dados do display.
            </p>
          </div>

          {/* Identidade Visual */}
          <div className="bg-[var(--z-surface-subtle)] border border-[var(--z-border)] rounded-[14px] p-3.5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[12px] font-bold text-[#16181D]">
                Identidade visual
              </span>
              <div className="inline-flex rounded-[10px] bg-[var(--z-surface-hover)] p-0.5 text-[12px] font-semibold shrink-0">
                <button
                  type="button"
                  onClick={() => handleToggleIconMode('logo')}
                  className={`h-[34px] px-2.5 rounded-[8px] whitespace-nowrap transition-colors ${
                    iconMode === 'logo'
                      ? 'bg-white text-[#16181D] shadow-xs'
                      : 'text-[#5F6368]'
                  }`}
                >
                  Usar Logo
                </button>
                <button
                  type="button"
                  onClick={() => handleToggleIconMode('sigla')}
                  className={`h-[34px] px-2.5 rounded-[8px] whitespace-nowrap transition-colors ${
                    iconMode === 'sigla'
                      ? 'bg-white text-[#16181D] shadow-xs'
                      : 'text-[#5F6368]'
                  }`}
                >
                  Usar Sigla
                </button>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <label className="flex-1 min-h-[44px] px-3 rounded-[12px] border-2 border-dashed border-[#CFD3DC] hover:border-[var(--brand)] bg-white text-[#16181D] text-[13px] font-semibold flex items-center justify-center gap-2 cursor-pointer transition-colors">
                <ImageIcon size={17} className="text-[var(--brand)] shrink-0" />
                <span>{logoDataUrl ? 'Trocar logo da loja' : 'Escolher logo da loja'}</span>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleLogoFileChange}
                  className="hidden"
                />
              </label>

              {logoDataUrl && (
                <button
                  type="button"
                  onClick={handleRemoveLogo}
                  aria-label="Remover logo"
                  className="w-[44px] h-[44px] rounded-[12px] bg-[#FFF2F3] text-[var(--brand)] flex items-center justify-center shrink-0"
                >
                  <Trash2 size={18} />
                </button>
              )}
            </div>

            {logoDataUrl && iconMode === 'logo' && (
              <div className="grid grid-cols-2 gap-2">
                <label className="block">
                  <span className="text-[11px] font-semibold text-[#5F6368]">
                    Ajuste da imagem
                  </span>
                  <select
                    value={logoFit}
                    onChange={(e) => setLogoFit(e.target.value as LogoFit)}
                    className="w-full h-[44px] mt-1 px-2.5 rounded-[10px] border border-[#D5D8DF] bg-white text-[12.5px] font-medium text-[#16181D]"
                  >
                    <option value="cover">Preencher (Cover)</option>
                    <option value="contain">Inteira (Contain)</option>
                  </select>
                </label>
                <label className="block">
                  <span className="text-[11px] font-semibold text-[#5F6368]">
                    Fundo do quadrado
                  </span>
                  <select
                    value={logoBg}
                    onChange={(e) => setLogoBg(e.target.value as LogoBg)}
                    className="w-full h-[44px] mt-1 px-2.5 rounded-[10px] border border-[#D5D8DF] bg-white text-[12.5px] font-medium text-[#16181D]"
                  >
                    <option value="escuro">Escuro (#1C1C1F)</option>
                    <option value="branco">Branco</option>
                  </select>
                </label>
              </div>
            )}

            {iconMode === 'sigla' && (
              <label className="block">
                <span className="text-[11.5px] font-semibold text-[#5F6368]">
                  Letra ou sigla da loja (máx. 3 caracteres)
                </span>
                <input
                  type="text"
                  maxLength={3}
                  value={sigla}
                  onChange={(e) => setSigla(e.target.value)}
                  placeholder="Ex.: k ou BT"
                  className="w-full h-[46px] mt-1 px-3 rounded-[12px] border border-[#D5D8DF] bg-white text-[14px] font-bold text-[#16181D] outline-none focus:border-[var(--brand)]"
                />
              </label>
            )}
          </div>

          {/* Campos de texto */}
          <div className="grid grid-cols-3 gap-2.5">
            <label className="block col-span-2">
              <span className="text-[12px] font-semibold text-[#5F6368]">
                Nome da loja
              </span>
              <input
                type="text"
                maxLength={24}
                value={storeName}
                onChange={(e) => setStoreName(e.target.value)}
                placeholder="Ex.: Nome da sua loja"
                className="w-full h-[46px] mt-1 px-3 rounded-[12px] border border-[#D5D8DF] bg-white text-[14px] font-semibold text-[#16181D] outline-none focus:border-[var(--brand)]"
              />
            </label>
            <label className="block">
              <span className="text-[12px] font-semibold text-[#5F6368]">
                Nota
              </span>
              <input
                type="text"
                maxLength={4}
                value={rating}
                onChange={(e) => setRating(e.target.value)}
                placeholder="4.9"
                className="w-full h-[46px] mt-1 px-3 rounded-[12px] border border-[#D5D8DF] bg-white text-[14px] font-bold text-[#16181D] tabular-nums outline-none focus:border-[var(--brand)]"
              />
            </label>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <label className="block">
              <span className="text-[12px] font-semibold text-[#5F6368]">
                Cidade e estado
              </span>
              <input
                type="text"
                maxLength={32}
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder="Balsas - MA"
                className="w-full h-[46px] mt-1 px-3 rounded-[12px] border border-[#D5D8DF] bg-white text-[14px] font-medium text-[#16181D] outline-none focus:border-[var(--brand)]"
              />
            </label>
            <label className="block">
              <span className="text-[12px] font-semibold text-[#5F6368]">
                Tamanho do display
              </span>
              <select
                value={plaqueSize}
                onChange={(e) => setPlaqueSize(e.target.value as PlaqueSize)}
                className="w-full h-[46px] mt-1 px-2.5 rounded-[12px] border border-[#D5D8DF] bg-white text-[13.5px] font-medium text-[#16181D] outline-none focus:border-[var(--brand)]"
              >
                <option value="padrao">Padrão (10x15 cm)</option>
                <option value="grande">Grande (15x21 cm)</option>
              </select>
            </label>
          </div>

          <label className="block">
            <span className="text-[12px] font-semibold text-[#5F6368]">
              Link de avaliação (gera o QR Code)
            </span>
            <input
              type="url"
              value={reviewUrl}
              onChange={(e) => setReviewUrl(e.target.value)}
              placeholder="https://zunet.com.br/sua-loja"
              className="w-full h-[46px] mt-1 px-3 rounded-[12px] border border-[#D5D8DF] bg-white text-[13.5px] text-[#16181D] outline-none focus:border-[var(--brand)]"
            />
          </label>

          <label className="block">
            <span className="text-[12px] font-semibold text-[#5F6368]">
              Frase superior
            </span>
            <input
              type="text"
              maxLength={35}
              value={headline}
              onChange={(e) => setHeadline(e.target.value)}
              placeholder="AVALIE NOSSO SERVIÇO NO"
              className="w-full h-[46px] mt-1 px-3 rounded-[12px] border border-[#D5D8DF] bg-white text-[13.5px] font-medium text-[#16181D] outline-none focus:border-[var(--brand)]"
            />
          </label>
        </div>
      </div>
    </div>
  );
}
