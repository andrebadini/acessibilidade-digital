import assert from 'node:assert/strict';
import test from 'node:test';
import { realpath } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { collectPage } from '../../src/browser/collect-page.js';
import { normalizeSnapshot } from '../../src/core/normalize-snapshot.js';
import { CORE_RULES, runCoreAudit } from '../../src/core/audit.js';
import { launchUnpackedExtension, resolveRealChromeTestBinary, startFixtureServer } from './support/real-chrome.mjs';

// 1.2.0 — cada bloco desta página é um padrão correto que o motor próprio acusava como falha (ou um
// item que ele aprovava/dava como não aplicável sem medir). A página passa pelo mesmo caminho da
// auditoria: DOMSnapshot + árvore de acessibilidade do Chrome + coleta de runtime + normalização.
const PAGE = `<!doctype html><html lang="pt-BR"><head><title>Padrões corretos</title>
<style>.desabilitado{color:#aaa;background:#fff}</style></head><body>
<main>
  <h1>Padrões corretos</h1>
  <table id="leiaute" role="presentation"><tr><td>Coluna A</td><td>Coluna B</td></tr></table>
  <p>Texto com <span id="sem-idioma" lang="">palavra de idioma desconhecido</span>.</p>
  <iframe id="mapa" aria-label="Mapa da unidade" srcdoc="<p>mapa</p>"></iframe>
  <a id="nova-aba" href="/edital.pdf" target="_blank" aria-describedby="aviso">Edital 2026</a>
  <span id="aviso">Abre em nova aba</span>
  <a id="english" href="/report" target="_blank">Annual report (opens in a new tab)</a>
  <form>
    <label for="senha">Senha</label>
    <input id="senha" type="password" autocomplete="current-password webauthn">
    <input id="busca" type="search" placeholder="Buscar no portal">
  </form>
  <div inert><input id="atras-do-modal" type="text"></div>
  <x-campo><template shadowrootmode="open"><label for="campo">Nome</label><input id="campo" type="text"></template></x-campo>
  <x-campo><template shadowrootmode="open"><label for="campo">Sobrenome</label><input id="campo" type="text"></template></x-campo>
  <div id="combo" role="combobox" aria-label="Estado" aria-expanded="false" tabindex="0">São Paulo</div>
  <div id="inativo" role="button" aria-disabled="true" tabindex="0" class="desabilitado">Enviar</div>
</main>
</body></html>`;

test('padrões corretos não são acusados pelo motor próprio em Chrome real', { timeout: 90_000 }, async t => {
  const fixture = await startFixtureServer(t, new Map([['/', {
    status: 200, headers: { 'content-type': 'text/html; charset=utf-8' }, body: PAGE,
  }]]));
  const extension = await launchUnpackedExtension(t, {
    extensionPath: await realpath(fileURLToPath(new URL('../../', import.meta.url))),
    startUrl: `${fixture.origin}/`, chromeBinary: resolveRealChromeTestBinary(), expectedMajor: 152,
  });
  const page = extension.startPage.page;
  const { frameTree } = await page.command('Page.getFrameTree', {});
  const raw = await collectPage(page, 1, { executeScript: async ({ func }) => [{
    frameId: frameTree.frame.id, result: await extension.evaluate(page, `(${func.toString()})()`),
  }] });
  const snapshot = normalizeSnapshot(raw);
  const audit = await runCoreAudit(snapshot, {}, CORE_RULES);
  const rule = id => audit.ruleResults.find(result => result.ruleId === id);
  const domId = target => snapshot.nodes.find(node => node.nodeId === target.nodeId)?.attributes?.id;

  // 5.6.1 / 5.6.3: tabela de leiaute com role="presentation".
  assert.notEqual(rule('table-semantics').outcome, 'failed');
  assert.ok(!rule('table-headers').targets.some(target => domId(target) === 'leiaute'));
  // 5.13.3: lang="" é permitido.
  assert.notEqual(rule('part-language').outcome, 'failed');
  // 5.13.4: iframe nomeado por aria-label.
  assert.notEqual(rule('frame-title').outcome, 'failed');
  // 5.7.6: aviso por aria-describedby e em inglês.
  assert.equal(rule('new-window-link-warning').outcome, 'passed', JSON.stringify(rule('new-window-link-warning')));
  // 5.9.8: "current-password webauthn" é declaração válida.
  assert.ok(!rule('input-purpose').targets.some(target => domId(target) === 'senha'), JSON.stringify(rule('input-purpose')));
  // 5.9.3: campo só com placeholder é suspeita, não falha; campo dentro de `inert` não é avaliado; o
  // mesmo id em duas instâncias de componente web (cada uma na sua raiz de sombra) não é ambíguo.
  const association = rule('form-label-association');
  assert.notEqual(association.outcome, 'failed', JSON.stringify(association));
  assert.deepEqual(association.targets.map(domId), ['busca']);
  // 5.13.7: o valor da caixa de combinação não é rótulo.
  assert.ok(!rule('visible-label-in-name').targets.some(target => domId(target) === 'combo'), JSON.stringify(rule('visible-label-in-name')));
  // 5.11.3: texto de componente declarado inativo não é acusado.
  assert.ok(!rule('text-contrast-minimum').targets.some(target => ['inativo'].includes(domId(target)) ||
    snapshot.nodes.find(node => node.nodeId === target.nodeId)?.parentId === snapshot.nodes.find(node => node.attributes?.id === 'inativo')?.nodeId));
  // 5.15.2 e 5.16.3: sem sonda, nunca "não aplicável".
  assert.equal(rule('interaction-animation').outcome, 'cantTell');
  assert.equal(rule('updating-content-control').outcome, 'cantTell');
});
