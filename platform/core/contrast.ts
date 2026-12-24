/** Couleur de texte lisible sur un fond : blanc si le contraste suffit (3:1, texte gras des boutons), sinon presque noir. */
export function readableOn(background: string): '#ffffff' | '#111318' {
  const m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(String(background).trim());
  if (!m) return '#ffffff';
  const hex = m[1].length === 3 ? [...m[1]].map((c) => c + c).join('') : m[1];
  const [r, g, b] = [0, 2, 4].map((i) => { const v = parseInt(hex.slice(i, i + 2), 16) / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
  return 1.05 / (0.2126 * r + 0.7152 * g + 0.0722 * b + 0.05) >= 3 ? '#ffffff' : '#111318';
}
