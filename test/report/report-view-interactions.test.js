import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import { runInNewContext } from 'node:vm';

// Script fixo do HTML entregue (1.2.0): só abre o bloco recolhido que contém o destino de um link
// interno e copia o texto para citação. Sem filtros, sem "imprimir resumo" e sem abrir tudo na impressão.
const runtimeUrl = new URL('../../src/core/report/report-view-script.js', import.meta.url);

async function harness({ clipboard = 'ok' } = {}) {
  const runtime = await import(runtimeUrl.href);
  assert.equal(typeof runtime.REPORT_VIEW_SCRIPT, 'string', 'standalone report enhancement is available');
  const node = (tagName = 'DIV') => {
    const listeners = new Map();
    return { tagName, open: false, attributes: new Map(), parentElement: null, textContent: '',
      addEventListener(type, listener) { listeners.set(type, listener); },
      dispatch(type) { listeners.get(type)?.({ preventDefault() {} }); },
      setAttribute(name, value) { this.attributes.set(name, String(value)); },
      getAttribute(name) { return this.attributes.get(name) ?? null; },
      hasAttribute(name) { return this.attributes.has(name); },
      focus() { this.focused = true; }, scrollIntoView() { this.scrolled = true; },
    };
  };
  const details = node('DETAILS');
  const target = node('TABLE'); target.parentElement = details;
  const link = node('A'); link.setAttribute('href', '#alvo');
  const block = node('DIV');
  const citation = node('P'); citation.textContent = 'Texto consolidado.';
  const copy = node('BUTTON'); copy.setAttribute('data-copy-text', 'Texto consolidado.'); copy.textContent = 'Copiar texto para citação';
  copy.parentElement = block;
  block.querySelector = selector => selector === '[data-findings-citation]' ? citation : null;
  const copied = [];
  const selection = { ranges: [], removeAllRanges() { this.ranges = []; }, addRange(range) { this.ranges.push(range); } };
  const document = {
    querySelectorAll(selector) { return ({ 'a[href^="#"]': [link], '[data-findings-copy]': [copy] })[selector] ?? []; },
    getElementById(id) { return id === 'alvo' ? target : null; },
    createRange() { return { selectNodeContents(nodeValue) { this.node = nodeValue; } }; },
  };
  const navigator = clipboard === 'none' ? {} : {
    clipboard: { writeText: value => (clipboard === 'ok' ? Promise.resolve(copied.push(value)) : Promise.reject(new Error('negado'))) },
  };
  const window = { getSelection: () => selection };
  runInNewContext(runtime.REPORT_VIEW_SCRIPT, { document, window, navigator });
  return { runtime, details, target, link, copy, copied, selection, citation };
}

test('o link interno abre o bloco recolhido que contém o destino e leva o foco até ele', async () => {
  const h = await harness();
  h.link.dispatch('click');
  assert.equal(h.details.open, true);
  assert.equal(h.target.getAttribute('tabindex'), '-1');
  assert.equal(h.target.focused, true);
  assert.equal(h.target.scrolled, true);
});

test('copiar o texto para citação usa a área de transferência e confirma em texto', async () => {
  const h = await harness();
  h.copy.dispatch('click');
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.deepEqual(h.copied, ['Texto consolidado.']);
  assert.equal(h.copy.textContent, 'Texto copiado');
});

test('sem área de transferência o texto fica selecionado e o botão diz como copiar', async () => {
  for (const clipboard of ['none', 'denied']) {
    const h = await harness({ clipboard });
    h.copy.dispatch('click');
    await new Promise(resolve => setTimeout(resolve, 0));
    assert.equal(h.selection.ranges.length, 1, clipboard);
    assert.equal(h.selection.ranges[0].node, h.citation);
    assert.match(h.copy.textContent, /Texto selecionado/u);
  }
});

test('o script é fixo, tem o hash certo na CSP e não executa nem busca nada', async () => {
  const h = await harness();
  assert.equal(h.runtime.REPORT_VIEW_SCRIPT_CSP_HASH,
    `sha256-${createHash('sha256').update(h.runtime.REPORT_VIEW_SCRIPT).digest('base64')}`);
  assert.doesNotMatch(h.runtime.REPORT_VIEW_SCRIPT, /fetch\(|XMLHttpRequest|innerHTML|eval\(|new Function|localStorage|chrome\.|beforeprint/u);
});
