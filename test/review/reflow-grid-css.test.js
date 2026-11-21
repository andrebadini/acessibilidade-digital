import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import { REPORT_CSS } from '../../src/core/report/report.css.js';

// Reflow (WCAG 1.4.10): numa tela de 320 px, uma coluna de grade com mínimo fixo maior que a largura
// disponível empurra a página para o lado. Foi o que fez a página do relatório transbordar com os cartões
// de suspeita (`minmax(400px, 1fr)`) e tirar "Excluir auditoria local" da tela. Toda coluna `minmax` com
// mínimo em px precisa ceder à largura do contêiner: `minmax(min(100%, Npx), 1fr)`.
const FIXED_MINIMUM = /minmax\(\s*\d+(?:\.\d+)?px\s*,/gu;

test('as grades do relatório (exportado e no app) não têm coluna com mínimo fixo que force rolagem lateral', async () => {
  const review = await readFile(new URL('../../src/review/review.css', import.meta.url), 'utf8');
  assert.deepEqual(REPORT_CSS.match(FIXED_MINIMUM) ?? [], [], 'report.css.js');
  assert.deepEqual(review.match(FIXED_MINIMUM) ?? [], [], 'review.css');
  assert.match(review, /\.card-stack--compact\{grid-template-columns:repeat\(auto-fill,minmax\(min\(100%,400px\),1fr\)\)/u);
});
