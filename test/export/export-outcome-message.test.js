import assert from 'node:assert/strict';
import test from 'node:test';

import {
  describeExportDelivery, describeExportPageFailure, describeExportRequestFailure, EXPORT_PAGE_FAILURE_STAGES,
  EXPORT_REQUEST_FAILURE_CODES, exportDeliveryText, parseExportPageFailure,
} from '../../src/export/export-outcome-message.js';

const completeReceipt = {
  status: 'complete',
  limitations: [],
  formats: ['html', 'pdf', 'csv', 'json'].map(format => ({ format, status: 'complete' })),
};

test('complete delivery confirms all four files without alarming the reader', () => {
  const outcome = describeExportDelivery({ exportStatus: 'complete', deliveryReceipt: completeReceipt });
  assert.equal(outcome.tone, 'info');
  assert.match(outcome.headline, /quatro arquivos foram baixados/u);
  assert.deepEqual(outcome.lines, []);
  assert.equal(outcome.guidance, null);
});

test('a download failure names the format, the simple reason and what to do', () => {
  const receipt = {
    status: 'partial',
    limitations: [
      'O artefato PDF não concluiu o download (interrompido).',
      'O artefato CSV não concluiu o download (interrompido).',
      'O artefato JSON não concluiu o download (interrompido).',
    ],
    formats: [
      { format: 'html', status: 'complete' },
      { format: 'pdf', status: 'interrupted', failureCode: 'DOWNLOAD_INTERRUPTED' },
      { format: 'csv', status: 'interrupted', failureCode: 'DOWNLOAD_INTERRUPTED' },
      { format: 'json', status: 'interrupted', failureCode: 'DOWNLOAD_INTERRUPTED' },
    ],
  };
  const outcome = describeExportDelivery({ exportStatus: 'partial', deliveryReceipt: receipt });
  assert.equal(outcome.tone, 'error');
  assert.match(outcome.headline, /Alguns arquivos/u);
  assert.match(outcome.lines.join(' '), /Baixados: HTML\./u);
  assert.match(outcome.lines.join(' '), /PDF: o navegador interrompeu o download\./u);
  assert.match(outcome.lines.join(' '), /CSV: o navegador interrompeu o download\./u);
  assert.match(outcome.lines.join(' '), /JSON: o navegador interrompeu o download\./u);
  assert.match(outcome.guidance, /espaço livre/u);
  assert.match(outcome.guidance, /pasta de downloads/u);
  assert.match(outcome.guidance, /exporte novamente/u);
  assert.doesNotMatch(exportDeliveryText(outcome), /undefined|NaN/u);
});

test('an empty download says plainly that nothing was downloaded and never claims success', () => {
  const receipt = {
    status: 'partial',
    limitations: ['O artefato HTML não pôde iniciar o download.'],
    formats: [{ format: 'html', status: 'interrupted', failureCode: 'DOWNLOAD_START_FAILED' }],
  };
  const outcome = describeExportDelivery({ exportStatus: 'partial', deliveryReceipt: receipt });
  assert.equal(outcome.tone, 'error');
  assert.equal(outcome.headline, 'Nenhum arquivo do relatório foi baixado.');
  assert.match(outcome.lines.join(' '), /HTML: o navegador não conseguiu iniciar o download\./u);
  assert.match(exportDeliveryText(outcome), /exporte novamente/u);
});

test('a preparation failure keeps the controlled report message and adds a way forward', () => {
  const outcome = describeExportDelivery({
    exportStatus: 'failed',
    message: 'Não foi possível preparar os artefatos do relatório.',
    deliveryReceipt: { status: 'failed', formats: [], limitations: ['Não foi possível preparar os artefatos do relatório.'] },
  });
  assert.equal(outcome.tone, 'error');
  assert.match(outcome.headline, /Não foi possível preparar/u);
  assert.deepEqual(outcome.lines, ['Não foi possível preparar os artefatos do relatório.']);
  assert.match(outcome.guidance, /Tente novamente|exporte novamente|pasta de downloads/u);
});

test('partial delivery with all files complete but controlled ressalvas is a warning, not a failure', () => {
  const receipt = {
    status: 'partial',
    limitations: ['A liberação do endereço temporário do artefato PDF não pôde ser confirmada.'],
    formats: completeReceipt.formats,
  };
  const outcome = describeExportDelivery({ exportStatus: 'partial', deliveryReceipt: receipt });
  assert.equal(outcome.tone, 'warning');
  assert.match(outcome.headline, /ressalvas/u);
  assert.deepEqual(outcome.lines, receipt.limitations);
  assert.match(outcome.guidance, /podem ser usados normalmente/u);
});

test('a truncated, duplicated or unknown-format receipt never claims all four files were downloaded', () => {
  const cases = [
    [{ format: 'html', status: 'complete' }, { format: 'csv', status: 'complete' }],
    [...completeReceipt.formats, { format: 'html', status: 'complete' }],
    [...completeReceipt.formats, { format: 'xml', status: 'complete' }],
  ];
  for (const formats of cases) {
    const outcome = describeExportDelivery({
      exportStatus: 'complete',
      deliveryReceipt: { status: 'complete', limitations: [], formats },
    });
    assert.notEqual(outcome.tone, 'info');
    assert.doesNotMatch(outcome.headline, /quatro arquivos foram baixados/u);
    assert.ok(exportDeliveryText(outcome).length > 0);
    assert.doesNotMatch(exportDeliveryText(outcome), /undefined|NaN/u);
  }
});

test('missing or hostile receipt data degrades to a readable failure, never to undefined', () => {
  for (const value of [undefined, null, {}, { exportStatus: 'partial' },
    { exportStatus: 'complete', deliveryReceipt: { status: 'complete', formats: [] } }]) {
    const text = exportDeliveryText(describeExportDelivery(value));
    assert.ok(text.length > 0);
    assert.doesNotMatch(text, /undefined|NaN/u);
  }
});

test('a single-format export confirms only the file that was asked for', () => {
  const outcome = describeExportDelivery({
    exportStatus: 'partial',
    deliveryReceipt: { status: 'partial', limitations: [], formats: [{ format: 'pdf', status: 'complete' }] },
  }, ['pdf']);
  assert.equal(outcome.tone, 'info');
  assert.equal(outcome.headline, 'PDF baixado e o recibo local foi confirmado.');
  assert.deepEqual(outcome.lines, []);
  assert.deepEqual(outcome.results, [{ format: 'pdf', ok: true, text: 'PDF baixado.' }]);
});

test('two formats are named together and each one gets its own result line', () => {
  const outcome = describeExportDelivery({
    exportStatus: 'partial',
    deliveryReceipt: {
      status: 'partial',
      limitations: ['O artefato CSV não concluiu o download (interrompido).'],
      formats: [
        { format: 'html', status: 'complete' },
        { format: 'csv', status: 'interrupted', failureCode: 'DOWNLOAD_INTERRUPTED' },
      ],
    },
  }, 'html,csv');
  assert.equal(outcome.tone, 'error');
  assert.match(outcome.headline, /Alguns dos arquivos pedidos/u);
  assert.deepEqual(outcome.results.map(result => [result.format, result.ok]), [['html', true], ['csv', false]]);
  assert.match(outcome.results[1].text, /CSV não foi baixado: o navegador interrompeu o download\./u);
});

test('a cancelled save dialog says the person cancelled that file and does not blame the disk', () => {
  const outcome = describeExportDelivery({
    exportStatus: 'partial',
    deliveryReceipt: {
      status: 'partial',
      limitations: ['O download do artefato PDF foi cancelado por você.'],
      formats: [{ format: 'pdf', status: 'interrupted', failureCode: 'DOWNLOAD_CANCELLED' }],
    },
  }, ['pdf']);
  assert.equal(outcome.tone, 'error');
  assert.equal(outcome.headline, 'PDF não foi baixado.');
  assert.match(outcome.lines.join(' '), /PDF: você cancelou o salvamento\./u);
  assert.match(outcome.guidance, /exporte novamente e confirme o salvamento na janela do navegador/u);
  assert.deepEqual(outcome.results, [{ format: 'pdf', ok: false, text: 'PDF não foi baixado: você cancelou o salvamento.' }]);
});

test('a cancellation is not confused with a disk problem when other formats completed', () => {
  const outcome = describeExportDelivery({
    exportStatus: 'partial',
    deliveryReceipt: {
      status: 'partial',
      limitations: ['O download do artefato CSV foi cancelado por você.'],
      formats: [
        { format: 'html', status: 'complete' },
        { format: 'csv', status: 'interrupted', failureCode: 'DOWNLOAD_CANCELLED' },
      ],
    },
  }, ['html', 'csv']);
  assert.match(outcome.lines.join(' '), /Baixados: HTML\./u);
  assert.match(outcome.lines.join(' '), /CSV: você cancelou o salvamento\./u);
  assert.match(outcome.guidance, /confirme o salvamento na janela do navegador/u);
  assert.doesNotMatch(outcome.guidance, /espaço livre/u);
});

test('a receipt that contains formats nobody asked for is not presented as success', () => {
  const outcome = describeExportDelivery({
    exportStatus: 'partial',
    deliveryReceipt: {
      status: 'partial',
      limitations: [],
      formats: [
        { format: 'html', status: 'complete' },
        { format: 'pdf', status: 'complete' },
      ],
    },
  }, ['pdf']);
  assert.notEqual(outcome.tone, 'info');
  assert.doesNotMatch(outcome.headline, /baixado e o recibo local foi confirmado/u);
  assert.match(exportDeliveryText(outcome), /não pôde ser conferido|não foi baixado/u);
});

test('1.2.0: a falha de conferência do arquivo é dita sem falar em integridade ou hash', () => {
  const outcome = describeExportDelivery({
    exportStatus: 'complete',
    deliveryReceipt: { status: 'complete', limitations: [], formats: [{ format: 'pdf', status: 'failed', failureCode: 'ARTIFACT_HASH_FAILED' }] },
  }, ['pdf']);
  assert.match(outcome.lines.join(' '), /PDF: o arquivo preparado não pôde ser conferido\./u);
  assert.doesNotMatch(JSON.stringify(outcome), /integridade|hash|sha/iu);
});

// 1.2.1: "Não foi possível gerar o relatório atualizado." sozinho não dizia o que aconteceu. Cada recusa
// conhecida do pedido e cada etapa da aba de geração têm texto próprio, com formato, etapa e saída.
const WORKER_EXPORT_CODES = [
  // export-launch.js
  'REPORT_EXPORT_DENIED', 'CONTEXT_DENIED', 'EXPORT_ALREADY_ACTIVE', 'EXPORT_STORAGE_FAILED', 'EXPORT_REVISION_DENIED',
  'EXPORT_LEASE_DENIED', 'EXPORT_REVISION_CHANGED', 'EXPORT_OPEN_FAILED',
  // side-panel-intent-router.js e service-worker.js
  'FEATURE_UNAVAILABLE', 'WORKER_UNAVAILABLE', 'INVALID_MESSAGE', 'MESSAGE_TOO_LARGE',
];
const JARGON = /hash|sha|integridade|lease|worker|revis[aã]o|AUDIT_|EXPORT_|REPORT_|undefined|null/iu;

test('1.2.1: cada recusa conhecida do pedido tem motivo próprio, com formato, etapa e o que fazer', () => {
  const reasons = new Set();
  for (const code of WORKER_EXPORT_CODES) {
    assert.ok(EXPORT_REQUEST_FAILURE_CODES.includes(code), code);
    const outcome = describeExportRequestFailure(code, ['pdf']);
    const text = exportDeliveryText(outcome);
    assert.equal(outcome.headline, 'Não foi possível pedir o PDF.', code);
    assert.match(text, /Etapa: no pedido do download, antes de o arquivo começar a ser gerado\./u, code);
    assert.match(text, /Motivo: /u, code);
    assert.ok(outcome.guidance && outcome.guidance.length > 20, code);
    assert.doesNotMatch(text, JARGON, `${code}: ${text}`);
    assert.deepEqual(outcome.results.map(result => result.format), ['pdf']);
    assert.match(outcome.results[0].text, /^PDF não foi pedido: /u);
    reasons.add(outcome.lines[1]);
  }
  assert.equal(reasons.size, WORKER_EXPORT_CODES.length, 'nenhum código conhecido compartilha o motivo de outro');
  // Sem resposta, ou com código desconhecido, a tela ainda diz a etapa e o que fazer.
  for (const code of [null, undefined, 'ALGO_NOVO']) {
    const text = exportDeliveryText(describeExportRequestFailure(code, ['csv', 'json']));
    assert.match(text, /^Não foi possível pedir o CSV e o JSON\. Etapa: /u);
    assert.notEqual(text, 'Não foi possível gerar o relatório atualizado.');
    assert.match(text, /Recarregue esta aba do relatório/u);
  }
  // Sem formatos explícitos (botão "Baixar todos os formatos"), os quatro são nomeados.
  const all = describeExportRequestFailure('EXPORT_REVISION_CHANGED');
  assert.equal(all.headline, 'Não foi possível pedir os arquivos do relatório.');
  assert.deepEqual(all.results.map(result => result.format), ['html', 'pdf', 'csv', 'json']);
  assert.match(exportDeliveryText(all), /respostas da verificação estavam sendo gravadas/u);
});

test('1.2.1: cada etapa da aba “Gerando relatório” diz qual formato não saiu, onde parou e o que fazer', () => {
  const steps = new Set();
  for (const stage of EXPORT_PAGE_FAILURE_STAGES) {
    const outcome = describeExportPageFailure({ stage, requestedFormats: ['html'] });
    const text = exportDeliveryText(outcome);
    assert.equal(outcome.headline, 'O HTML não foi baixado.', stage);
    assert.match(text, /Etapa: [^.]+\. Motivo: [^.]+\./u, stage);
    assert.doesNotMatch(text, JARGON, `${stage}: ${text}`);
    assert.match(outcome.results[0].text, /^HTML não foi baixado: /u);
    steps.add(`${outcome.lines[0]}|${outcome.lines[1]}`);
  }
  assert.equal(steps.size, EXPORT_PAGE_FAILURE_STAGES.length);
  for (const stage of ['revision', 'interrupted']) {
    const text = exportDeliveryText(describeExportPageFailure({ stage, requestedFormats: ['pdf'] }));
    assert.match(text, /uma resposta da verificação foi gravada/u);
    assert.match(text, /Peça o download de novo/u);
    // O conselho do disco era o que a tela dava para qualquer falha, inclusive esta.
    assert.doesNotMatch(text, /espaço livre no disco/u);
  }
  assert.equal(describeExportPageFailure({ stage: 'desconhecida', requestedFormats: ['pdf', 'json'] }).headline,
    'O PDF e o JSON não foram baixados.');
  assert.equal(describeExportPageFailure({ stage: 'generate' }).headline, 'Os arquivos do relatório não foram baixados.');
});

test('1.2.1: o recibo de falha nomeia o formato pedido em cada cartão', () => {
  const outcome = describeExportDelivery({ exportStatus: 'failed', message: 'Não foi possível preparar os artefatos do relatório.' }, ['csv']);
  assert.equal(outcome.headline, 'Não foi possível preparar o CSV.');
  assert.deepEqual(outcome.results, [{ format: 'csv', ok: false, text: 'CSV não foi baixado: a geração parou antes do download.' }]);
});

test('1.2.1: o aviso da aba de geração só vale da própria extensão, da página de exportação da mesma auditoria', () => {
  const runtime = { id: 'ext', exportPageUrl: 'chrome-extension://ext/src/export/index.html' };
  const sender = { id: 'ext', url: 'chrome-extension://ext/src/export/index.html?auditId=audit-1' };
  const message = { type: 'AUDITA_EXPORT_PAGE_FAILED', auditId: 'audit-1', attemptId: '4', stage: 'interrupted', formats: 'pdf' };
  assert.deepEqual(parseExportPageFailure(message, sender, runtime),
    { auditId: 'audit-1', attemptId: 4, stage: 'interrupted', formats: ['pdf'] });
  assert.equal(parseExportPageFailure({ ...message, attemptId: null }, sender, runtime).attemptId, null);
  const denied = [
    [message, { ...sender, id: 'outra' }],
    [message, { ...sender, url: 'chrome-extension://ext/src/review/index.html?auditId=audit-1' }],
    [message, { ...sender, url: 'chrome-extension://ext/src/export/index.html?auditId=audit-2' }],
    [message, { ...sender, url: 'https://exemplo.invalid/src/export/index.html?auditId=audit-1' }],
    [{ ...message, stage: 'qualquer' }, sender],
    [{ ...message, formats: 'pdf,exe' }, sender],
    [{ ...message, attemptId: '0' }, sender],
    [{ ...message, extra: true }, sender],
    [{ ...message, type: 'OUTRO' }, sender],
    [null, sender],
  ];
  for (const [value, from] of denied) assert.equal(parseExportPageFailure(value, from, runtime), null, JSON.stringify([value, from]));
});
