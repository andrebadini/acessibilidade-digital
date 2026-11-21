import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

// A página de exportação pede uma duração de exclusividade e o armazenamento recusa qualquer duração
// acima do teto dele. Quando a página passou a pedir 20 minutos e o teto continuou em 10, TODA exportação
// falhava em "Não foi possível preparar os artefatos do relatório." — nenhum arquivo era baixado.
const minutes = (source, name) => {
  const match = new RegExp(`const ${name} = (\\d+) \\* 60 \\* 1000;`, 'u').exec(source);
  assert.ok(match, `${name} declarado em minutos`);
  return Number(match[1]);
};

test('a exclusividade pedida pela página de exportação cabe no teto do armazenamento', async () => {
  const page = await readFile(new URL('../../src/export/index.js', import.meta.url), 'utf8');
  const store = await readFile(new URL('../../src/storage/audit-store.js', import.meta.url), 'utf8');
  const requested = minutes(page, 'EXPORT_LEASE_TTL_MS');
  const ceiling = minutes(store, 'MAX_EXPORT_LEASE_TTL_MS');
  assert.ok(requested <= ceiling, `a página pede ${requested} min e o armazenamento aceita até ${ceiling} min`);
});
