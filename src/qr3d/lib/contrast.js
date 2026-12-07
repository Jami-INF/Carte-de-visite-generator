export function luminance(hex) {
  if (!/^#[a-f\d]{6}$/i.test(hex ?? '')) return NaN;
  const rgb = [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16) / 255)
    .map((c) => c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  return 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
}

export function contrastReport(colors) {
  const light = luminance(colors.light), dark = luminance(colors.dark);
  const ratio = (light + 0.05) / (dark + 0.05);
  if (!Number.isFinite(ratio) || light <= dark || ratio < 4.5) {
    return { level: 'block', ratio, message: 'Contraste insuffisant : choisissez un QR sombre et un fond nettement plus clair. Le noir sur blanc reste le choix le plus fiable.' };
  }
  if (ratio < 7) return { level: 'warn', ratio, message: 'Contraste modéré : privilégiez le noir sur blanc pour faciliter le scan après impression.' };
  return { level: 'ok', ratio, message: null };
}
