import { useEffect, useRef, useState } from 'react';

// Aperçu plat, à scanner depuis l'écran AVANT d'imprimer.
//
// C'est l'exigence F17 du CDC, et le garde-fou le plus utile de l'outil :
// si le code ne passe pas sur l'écran, il ne passera pas sur la plaque.

export default function Preview2D({ matrix, colors, size = 188 }) {
  const canvasRef = useRef(null);
  const [expanded, setExpanded] = useState(false);
  const displaySize = expanded ? 300 : size;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const dpr = Math.min(3, window.devicePixelRatio || 1);

    canvas.width = Math.max(Math.round(displaySize * dpr), (matrix?.size ?? 0) * 4);
    canvas.height = canvas.width;

    ctx.fillStyle = colors.light;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    if (!matrix) return;

    const n = matrix.size;
    // Pas entier : des modules de largeur inégale brouillent le décodage.
    const step = Math.max(1, Math.floor(canvas.width / n));
    const offset = Math.floor((canvas.width - step * n) / 2);

    ctx.fillStyle = colors.dark;
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        if (matrix.grid[y][x]) {
          ctx.fillRect(offset + x * step, offset + y * step, step, step);
        }
      }
    }
  }, [matrix, colors, displaySize]);

  return (
    <div className="flex max-w-full shrink-0 flex-col items-center gap-2" style={{ width: displaySize }}>
      <canvas
        ref={canvasRef}
        style={{ width: '100%', height: 'auto', aspectRatio: '1 / 1' }}
        className="rounded-lg border border-slate-300 shadow-sm"
        aria-label="Aperçu plat du QR code, à scanner avec un téléphone"
      />
      <p className="max-w-[16rem] text-center text-xs text-slate-500">
        {matrix ? 'QR à scanner avant fabrication.' : 'QR disponible après saisie du contenu.'}
      </p>
      {matrix && <button type="button" className="text-[11px] text-teal-700 underline" onClick={() => setExpanded((value) => !value)}>{expanded ? 'Réduire le QR' : 'Agrandir le QR'}</button>}
    </div>
  );
}
