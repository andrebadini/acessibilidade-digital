// Os símbolos ✕ e ✓ dos ícones de estado (painel, relatório no app e relatório exportado) são desenhados
// em SVG, e não escritos como caractere. Dois motivos: o desenho é o mesmo em qualquer fonte do sistema, e
// o axe não consegue medir o contraste de um caractere de símbolo (Dingbats) e deixa a verificação
// pendente ("nonBmp"). O ícone é sempre decorativo (`aria-hidden`): o estado é dito pelo rótulo em texto
// ao lado. O traço usa `currentColor`, então a cor continua vindo do CSS de cada tema.

export const GLYPH_VIEWBOX = '0 0 16 16';
export const GLYPH_STROKE_WIDTH = '2.5';

const GLYPH_PATHS = Object.freeze({
  '✕': 'M4 4 12 12M12 4 4 12',
  '✓': 'M3 8.5 6.5 12 13 4.5',
});

/** Caminho SVG do símbolo, ou `null` quando o símbolo é texto comum (`!`, `?`, `—`). */
export function glyphPath(symbol) {
  return Object.hasOwn(GLYPH_PATHS, symbol) ? GLYPH_PATHS[symbol] : null;
}

/** Atributos do `<svg>` e do `<path>` de um símbolo desenhado. */
export function glyphSvgAttributes(symbol) {
  const d = glyphPath(symbol);
  if (!d) return null;
  return {
    svg: { class: 'glyph', viewBox: GLYPH_VIEWBOX, width: '16', height: '16', focusable: 'false', 'aria-hidden': 'true' },
    path: { d, fill: 'none', stroke: 'currentColor', 'stroke-width': GLYPH_STROKE_WIDTH, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' },
  };
}
