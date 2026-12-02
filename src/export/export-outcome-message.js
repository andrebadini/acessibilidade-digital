// Mensagens leigas para o desfecho da exportação. Os recibos continuam fechados e
// validados em outro lugar; aqui só traduzimos os códigos já aceitos para uma frase
// que diga o que aconteceu e o que a pessoa pode fazer. Sem isso, uma falha de
// download deixava a aba de exportação muda e o relatório preso em "na fila".

const FORMAT_ORDER = Object.freeze(['html', 'pdf', 'csv', 'json']);
const FORMAT_LABELS = Object.freeze({ html: 'HTML', pdf: 'PDF', csv: 'CSV', json: 'JSON' });
const FAILURE_REASONS = Object.freeze({
  ARTIFACT_BYTES_INVALID: 'o conteúdo do arquivo não pôde ser lido',
  ARTIFACT_HASH_FAILED: 'o arquivo preparado não pôde ser conferido',
  ARTIFACT_BLOB_FAILED: 'o arquivo não pôde ser preparado',
  DOWNLOAD_START_TIMEOUT: 'o download não começou a tempo',
  DOWNLOAD_START_FAILED: 'o navegador não conseguiu iniciar o download',
  DOWNLOAD_WAIT_TIMEOUT: 'o download demorou demais e foi encerrado',
  DOWNLOAD_INTERRUPTED: 'o navegador interrompeu o download',
  DOWNLOAD_CANCELLED: 'você cancelou o salvamento',
});
const GUIDANCE = 'Confira se há espaço livre no disco e se a pasta de downloads permite gravação. '
  + 'Depois volte à aba do relatório e exporte novamente.';
const CANCEL_GUIDANCE = 'Se quiser o arquivo, exporte novamente e confirme o salvamento na janela do navegador.';
const PRINT_RESSALVA_GUIDANCE = 'Os arquivos baixados podem ser usados normalmente. '
  + 'Se a exportação repetir a ressalva, confira as permissões da pasta de downloads e tente de novo.';

function label(format) {
  return Object.hasOwn(FORMAT_LABELS, format) ? FORMAT_LABELS[format] : null;
}

function messageText(value) {
  return typeof value === 'string' && value.trim() ? value : null;
}

function limitationLines(receipt) {
  if (!Array.isArray(receipt?.limitations)) return [];
  return receipt.limitations.filter(value => typeof value === 'string' && value.trim());
}

// Ausente significa "os quatro", preservando as mensagens e os testes anteriores à
// exportação por formato. Uma lista explícita precisa ser um subconjunto canônico.
function requestedList(value) {
  if (value === undefined) return null;
  try {
    const source = typeof value === 'string' ? (value === '' ? [] : value.split(',')) : value;
    if (!Array.isArray(source) || source.length === 0) return null;
    const ordered = FORMAT_ORDER.filter(format => source.includes(format));
    return ordered.length === source.length ? ordered : null;
  } catch {
    return null;
  }
}

function joinLabels(formats) {
  const labels = formats.map(label);
  if (labels.length === 1) return labels[0];
  if (labels.length === 2) return `${labels[0]} e ${labels[1]}`;
  return `${labels.slice(0, -1).join(', ')} e ${labels.at(-1)}`;
}

function failureReason(entry) {
  return Object.hasOwn(FAILURE_REASONS, entry.failureCode)
    ? FAILURE_REASONS[entry.failureCode]
    : 'o arquivo não foi preparado';
}

function perFormatResults(formats, delivered, entriesByFormat) {
  return Object.freeze(formats.map(format => {
    if (delivered.includes(format)) {
      return Object.freeze({ format, ok: true, text: `${label(format)} baixado.` });
    }
    const entry = entriesByFormat.get(format)?.[0] ?? { format };
    return Object.freeze({ format, ok: false, text: `${label(format)} não foi baixado: ${failureReason(entry)}.` });
  }));
}

/**
 * Descreve o desfecho durável já gravado pela exportação.
 * `tone` é `error` quando nenhum arquivo saiu, `warning` quando saiu com ressalvas e
 * `info` quando tudo o que foi pedido foi entregue. Retorna sempre texto simples.
 */
export function describeExportDelivery(latest = {}, requestedFormats = undefined) {
  const status = latest?.exportStatus;
  const receipt = latest?.deliveryReceipt;
  const requested = requestedList(requestedFormats);
  if (status === 'failed' || receipt?.status === 'failed') {
    // O recibo de falha não guarda a etapa; a aba de geração avisa a etapa por mensagem própria
    // (`describeExportPageFailure`). Aqui ao menos o formato pedido é nomeado, com um resultado por cartão.
    return Object.freeze({
      tone: 'error',
      headline: `Não foi possível preparar ${formatNoun(requested)}.`,
      lines: Object.freeze([messageText(latest?.message) ?? 'A preparação dos arquivos foi interrompida.']),
      guidance: GUIDANCE,
      ...(requested ? { results: Object.freeze(requested.map(format => Object.freeze({
        format, ok: false, text: `${label(format)} não foi baixado: a geração parou antes do download.`,
      }))) } : {}),
    });
  }
  const formats = Array.isArray(receipt?.formats) ? receipt.formats : [];
  if (formats.length === 0 && requested === null) {
    return Object.freeze({
      tone: 'error',
      headline: 'Nenhum arquivo do relatório foi baixado.',
      lines: Object.freeze([messageText(latest?.message) ?? 'A exportação terminou sem registrar os arquivos.']),
      guidance: GUIDANCE,
    });
  }
  const entriesByFormat = new Map();
  let recognized = 0;
  for (const entry of formats) {
    if (!entry || !Object.hasOwn(FORMAT_LABELS, entry.format)) continue;
    recognized += 1;
    const entries = entriesByFormat.get(entry.format) ?? [];
    entries.push(entry);
    entriesByFormat.set(entry.format, entries);
  }
  const expected = requested ?? FORMAT_ORDER;
  const delivered = expected.filter(format => {
    const entries = entriesByFormat.get(format);
    return entries?.length === 1 && entries[0]?.status === 'complete';
  });
  const incomplete = expected
    .filter(format => !delivered.includes(format))
    .map(format => entriesByFormat.get(format)?.[0] ?? { format });
  const unverifiable = recognized !== formats.length ||
    formats.some(entry => !Object.hasOwn(FORMAT_LABELS, entry.format) || !expected.includes(entry.format)) ||
    expected.some(format => (entriesByFormat.get(format)?.length ?? 0) > 1) ||
    formats.length > expected.length;
  const results = perFormatResults(expected, delivered, entriesByFormat);
  if (formats.length === 0) {
    return Object.freeze({
      tone: 'error',
      headline: expected.length === 1
        ? `${label(expected[0])} não foi baixado.`
        : 'Nenhum dos arquivos pedidos foi baixado.',
      lines: Object.freeze([messageText(latest?.message) ?? 'A exportação terminou sem registrar os arquivos.']),
      guidance: GUIDANCE,
      results,
    });
  }
  if (incomplete.length === 0 && !unverifiable) {
    const limitations = limitationLines(receipt);
    if (limitations.length === 0) {
      return Object.freeze({
        tone: 'info',
        headline: expected.length === FORMAT_ORDER.length
          ? 'Os quatro arquivos foram baixados e o recibo local foi confirmado.'
          : `${joinLabels(expected)} ${expected.length === 1 ? 'baixado' : 'baixados'} e o recibo local foi confirmado.`,
        lines: Object.freeze([]),
        guidance: null,
        results,
      });
    }
    return Object.freeze({
      tone: 'warning',
      headline: expected.length === FORMAT_ORDER.length
        ? 'Os arquivos foram baixados, mas a exportação registrou ressalvas.'
        : 'Os arquivos pedidos foram baixados, mas a exportação registrou ressalvas.',
      lines: Object.freeze([...limitations]),
      guidance: PRINT_RESSALVA_GUIDANCE,
      results,
    });
  }
  if (incomplete.length === 0) {
    return Object.freeze({
      tone: 'error',
      headline: 'O recibo da exportação não pôde ser conferido.',
      lines: Object.freeze([expected.length === FORMAT_ORDER.length
        ? 'O registro dos arquivos não descreve os quatro formatos esperados.'
        : 'O registro dos arquivos não descreve os formatos pedidos.']),
      guidance: GUIDANCE,
      results,
    });
  }
  const lines = [];
  if (delivered.length > 0) lines.push(`Baixados: ${delivered.map(label).join(', ')}.`);
  lines.push(`Não baixados: ${incomplete.map(entry => label(entry.format) ?? entry.format).join(', ')}.`);
  for (const entry of incomplete) {
    lines.push(`${label(entry.format) ?? entry.format}: ${failureReason(entry)}.`);
  }
  const allCancelled = incomplete.every(entry => entry.failureCode === 'DOWNLOAD_CANCELLED');
  return Object.freeze({
    tone: 'error',
    headline: expected.length === FORMAT_ORDER.length
      ? delivered.length > 0
        ? 'Alguns arquivos do relatório não puderam ser baixados.'
        : 'Nenhum arquivo do relatório foi baixado.'
      : expected.length === 1
        ? `${label(expected[0])} não foi baixado.`
        : delivered.length > 0
          ? 'Alguns dos arquivos pedidos não puderam ser baixados.'
          : 'Nenhum dos arquivos pedidos foi baixado.',
    lines: Object.freeze(lines),
    guidance: allCancelled ? CANCEL_GUIDANCE : GUIDANCE,
    results,
  });
}

// "o PDF", "o PDF e o HTML" ou "os arquivos do relatório": o nome do que falhou entra em toda mensagem.
function formatNoun(requested) {
  if (!requested || requested.length === FORMAT_ORDER.length) return 'os arquivos do relatório';
  const nouns = requested.map(format => `o ${label(format)}`);
  return nouns.length === 1 ? nouns[0] : `${nouns.slice(0, -1).join(', ')} e ${nouns.at(-1)}`;
}

function capitalize(value) {
  return value ? `${value.charAt(0).toLocaleUpperCase('pt-BR')}${value.slice(1)}` : value;
}

const RETRY_GUIDANCE = 'Espere alguns segundos e peça o download de novo.';
const REOPEN_GUIDANCE = 'Volte ao painel lateral da extensão, clique em “Abrir relatório completo” e peça o download de novo. '
  + 'As respostas já gravadas continuam salvas.';
const RELOAD_GUIDANCE = 'Recarregue esta aba do relatório (tecla F5) e peça o download de novo. As respostas já gravadas continuam salvas.';

// Recusas do pedido (resposta do worker a REPORT_REQUEST_EXPORT): o arquivo nem começou a ser gerado.
// Cada código conhecido tem o seu motivo; "Não foi possível gerar o relatório atualizado." sozinho não
// dizia à pessoa o que aconteceu nem o que fazer.
const REQUEST_FAILURES = Object.freeze({
  EXPORT_ALREADY_ACTIVE: Object.freeze({
    reason: 'já há uma geração do relatório em andamento para esta auditoria, numa aba “Gerando relatório” aberta em segundo plano',
    guidance: 'Aguarde esta tela dizer quais arquivos foram baixados e peça de novo. Se nada mudar em alguns minutos, feche a aba “Gerando relatório” e peça o relatório outra vez.',
  }),
  EXPORT_LEASE_DENIED: Object.freeze({
    reason: 'outra exportação desta auditoria ainda está terminando',
    guidance: RETRY_GUIDANCE,
  }),
  EXPORT_REVISION_CHANGED: Object.freeze({
    reason: 'respostas da verificação estavam sendo gravadas ao mesmo tempo, e a versão da auditoria mudou várias vezes durante o pedido',
    guidance: 'Espere aparecer “Resposta salva” na última resposta e peça o download de novo.',
  }),
  EXPORT_REVISION_DENIED: Object.freeze({
    reason: 'a auditoria não foi encontrada no armazenamento local do navegador (ela pode ter sido apagada)',
    guidance: REOPEN_GUIDANCE,
  }),
  EXPORT_STORAGE_FAILED: Object.freeze({
    reason: 'o armazenamento local do navegador não respondeu ao preparar o pedido',
    guidance: `${RETRY_GUIDANCE} Se repetir, feche e abra o navegador; as respostas já gravadas continuam salvas.`,
  }),
  EXPORT_OPEN_FAILED: Object.freeze({
    reason: 'o navegador não conseguiu abrir a aba “Gerando relatório”, que produz os arquivos',
    guidance: 'Confira se o navegador permite abrir uma nova aba nesta janela e peça o download de novo.',
  }),
  REPORT_EXPORT_DENIED: Object.freeze({
    reason: 'esta aba do relatório perdeu a autorização para gerar arquivos',
    guidance: REOPEN_GUIDANCE,
  }),
  CONTEXT_DENIED: Object.freeze({
    reason: 'o navegador não confirmou que o pedido veio desta aba do relatório',
    guidance: REOPEN_GUIDANCE,
  }),
  FEATURE_UNAVAILABLE: Object.freeze({
    reason: 'a extensão ainda está iniciando ou foi atualizada há pouco',
    guidance: RELOAD_GUIDANCE,
  }),
  WORKER_UNAVAILABLE: Object.freeze({
    reason: 'a parte da extensão que gera os arquivos não conseguiu atender o pedido',
    guidance: `${RETRY_GUIDANCE} Se repetir, recarregue esta aba do relatório (tecla F5).`,
  }),
  INVALID_MESSAGE: Object.freeze({
    reason: 'a extensão recusou o formato do pedido',
    guidance: RELOAD_GUIDANCE,
  }),
  MESSAGE_TOO_LARGE: Object.freeze({
    reason: 'a extensão recusou o pedido por ser grande demais',
    guidance: RELOAD_GUIDANCE,
  }),
  NO_RESPONSE: Object.freeze({
    reason: 'a extensão não respondeu ao pedido',
    guidance: RELOAD_GUIDANCE,
  }),
});
const UNKNOWN_REQUEST_FAILURE = Object.freeze({
  reason: 'a extensão recusou o pedido sem informar o motivo',
  guidance: RELOAD_GUIDANCE,
});

export const EXPORT_REQUEST_FAILURE_CODES = Object.freeze(Object.keys(REQUEST_FAILURES));

/**
 * Descreve a recusa do PEDIDO de exportação (o worker respondeu `ok: false`). Diz qual formato não foi
 * pedido, em que etapa (no pedido, antes de gerar) e o que a pessoa pode fazer.
 */
export function describeExportRequestFailure(code, requestedFormats = undefined) {
  const requested = requestedList(requestedFormats);
  const known = typeof code === 'string' && Object.hasOwn(REQUEST_FAILURES, code)
    ? REQUEST_FAILURES[code]
    : code === undefined || code === null ? REQUEST_FAILURES.NO_RESPONSE : UNKNOWN_REQUEST_FAILURE;
  const expected = requested ?? FORMAT_ORDER;
  return Object.freeze({
    tone: 'error',
    headline: `Não foi possível pedir ${formatNoun(requested)}.`,
    lines: Object.freeze([
      'Etapa: no pedido do download, antes de o arquivo começar a ser gerado.',
      `Motivo: ${known.reason}.`,
    ]),
    guidance: known.guidance,
    results: Object.freeze(expected.map(format => Object.freeze({
      format, ok: false, text: `${label(format)} não foi pedido: ${known.reason}.`,
    }))),
  });
}

// Falhas da aba "Gerando relatório", por etapa. Antes, qualquer falha ali virava "Não foi possível
// preparar os arquivos do relatório" com o conselho de conferir o espaço em disco, mesmo quando o
// motivo era outro (por exemplo, uma resposta gravada no meio da geração).
const PAGE_FAILURES = Object.freeze({
  connect: Object.freeze({
    step: 'ao iniciar a aba “Gerando relatório”',
    reason: 'a aba de geração não recebeu da extensão a autorização para começar',
    guidance: 'Peça o download de novo pelo relatório. Se repetir, feche as abas “Gerando relatório” que ficaram abertas e recarregue a aba do relatório (tecla F5).',
  }),
  revision: Object.freeze({
    step: 'ao conferir a versão da auditoria',
    reason: 'uma resposta da verificação foi gravada depois do pedido, e o arquivo sairia sem ela',
    guidance: 'Peça o download de novo: o arquivo sairá com todas as respostas gravadas.',
  }),
  integrity: Object.freeze({
    step: 'ao conferir a auditoria guardada',
    reason: 'a auditoria guardada no navegador não passou na conferência de que está completa e sem alteração',
    guidance: 'Feche esta aba, reabra o relatório pelo painel lateral e peça de novo. Se repetir, faça uma nova auditoria da página.',
  }),
  prepare: Object.freeze({
    step: 'ao montar o conteúdo do relatório',
    reason: 'o relatório não pôde ser montado a partir da auditoria guardada',
    guidance: 'Peça o download de novo. Se repetir, tente outro formato e avise o suporte, contando quais perguntas foram respondidas antes do erro.',
  }),
  busy: Object.freeze({
    step: 'ao reservar a geração',
    reason: 'outra aba “Gerando relatório” já está gerando este relatório',
    guidance: 'Aguarde os arquivos terminarem de baixar e peça o download de novo.',
  }),
  claim: Object.freeze({
    step: 'ao reservar a geração',
    reason: 'o armazenamento local do navegador não confirmou a reserva da geração',
    guidance: RETRY_GUIDANCE,
  }),
  interrupted: Object.freeze({
    step: 'durante a geração',
    reason: 'uma resposta da verificação foi gravada enquanto o arquivo era gerado, e o arquivo sairia sem ela',
    guidance: 'Peça o download de novo depois de terminar de responder: o arquivo sairá com todas as respostas gravadas.',
  }),
  'previous-downloads': Object.freeze({
    step: 'ao conferir downloads anteriores desta auditoria',
    reason: 'o navegador não confirmou o estado de um download anterior',
    guidance: `${RETRY_GUIDANCE} Se repetir, reinicie o navegador.`,
  }),
  generate: Object.freeze({
    step: 'ao gerar e baixar os arquivos',
    reason: 'a geração parou antes de o navegador receber o arquivo',
    guidance: 'Peça o download de novo. Se repetir, confira se há espaço livre no disco e se a pasta de downloads permite gravação.',
  }),
  record: Object.freeze({
    step: 'ao registrar o recibo do download',
    reason: 'o recibo local do download não pôde ser gravado',
    guidance: 'Confira a pasta de downloads; se o arquivo não estiver lá, peça o download de novo.',
  }),
});
const UNKNOWN_PAGE_FAILURE = Object.freeze({
  step: 'durante a geração',
  reason: 'a aba “Gerando relatório” parou com um erro inesperado',
  guidance: 'Peça o download de novo. Se repetir, recarregue a aba do relatório (tecla F5).',
});

export const EXPORT_PAGE_FAILURE_STAGES = Object.freeze(Object.keys(PAGE_FAILURES));

/** Descreve a falha da aba "Gerando relatório": qual formato, em que etapa e o que fazer. */
export function describeExportPageFailure({ stage, requestedFormats = undefined } = {}) {
  const requested = requestedList(requestedFormats);
  const known = typeof stage === 'string' && Object.hasOwn(PAGE_FAILURES, stage) ? PAGE_FAILURES[stage] : UNKNOWN_PAGE_FAILURE;
  const expected = requested ?? FORMAT_ORDER;
  return Object.freeze({
    tone: 'error',
    headline: `${capitalize(formatNoun(requested))} não ${expected.length === 1 ? 'foi baixado' : 'foram baixados'}.`,
    lines: Object.freeze([`Etapa: ${known.step}.`, `Motivo: ${known.reason}.`]),
    guidance: known.guidance,
    results: Object.freeze(expected.map(format => Object.freeze({
      format, ok: false, text: `${label(format)} não foi baixado: ${known.reason}.`,
    }))),
  });
}

const PAGE_FAILURE_KEYS = Object.freeze(['type', 'auditId', 'attemptId', 'stage', 'formats']);

/**
 * Lê o aviso `AUDITA_EXPORT_PAGE_FAILED` que a aba "Gerando relatório" manda à aba do relatório.
 * Só vale vindo da própria extensão, da página de exportação da MESMA auditoria, com forma exata; o
 * conteúdo é só apresentação (etapa e formatos), nunca autoriza nada.
 */
export function parseExportPageFailure(message, sender, runtime) {
  try {
    if (!message || typeof message !== 'object' || Array.isArray(message) || message.type !== 'AUDITA_EXPORT_PAGE_FAILED') return null;
    const keys = Reflect.ownKeys(message);
    if (keys.length !== PAGE_FAILURE_KEYS.length || keys.some(key => !PAGE_FAILURE_KEYS.includes(key))) return null;
    const { auditId, attemptId, stage, formats } = message;
    if (typeof auditId !== 'string' || !/^[A-Za-z0-9._:-]{1,160}$/u.test(auditId)) return null;
    if (attemptId !== null && (typeof attemptId !== 'string' || !/^[1-9][0-9]{0,15}$/u.test(attemptId))) return null;
    if (typeof stage !== 'string' || !Object.hasOwn(PAGE_FAILURES, stage)) return null;
    const requested = requestedList(formats);
    if (requested === null) return null;
    if (!sender || typeof sender !== 'object' || typeof runtime?.id !== 'string' || sender.id !== runtime.id ||
      typeof runtime.exportPageUrl !== 'string' || typeof sender.url !== 'string') return null;
    const url = new URL(sender.url);
    if (sender.url.split(/[?#]/u)[0] !== runtime.exportPageUrl || url.searchParams.get('auditId') !== auditId) return null;
    return Object.freeze({ auditId, attemptId: attemptId === null ? null : Number(attemptId), stage, formats: Object.freeze(requested) });
  } catch {
    return null;
  }
}

export function exportDeliveryText(outcome) {
  if (!outcome) return '';
  return [outcome.headline, ...(outcome.lines ?? []), outcome.guidance]
    .filter(value => typeof value === 'string' && value.trim()).join(' ');
}
