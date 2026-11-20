import { createRuleRegistry } from './registry.js';
import {
  ancestorNodes,
  attribute,
  descendantsOf,
  documentTarget,
  domIdIndex,
  hasAttribute,
  hasOwn,
  idMatches,
  invalidReferences,
  isHidden,
  missingSnapshotResult,
  nodeIndex,
  normalizeText,
  normalizedComparableText,
  orderTargets,
  result,
  roleOf,
  snapshotParts,
  tagOf,
  scopeResolver,
  target
} from './snapshot.js';

// Cada iframe é um documento próprio: tem a sua estrutura de cabeçalhos e as suas regiões. Misturar
// documentos acusava `main` "duplicado" quando a página e um iframe tinham um cada, e salto de nível
// quando o primeiro cabeçalho de um iframe vinha depois de um h2 da página.
function documentKeyOf(node) {
  const path = Array.isArray(node?.framePath) ? node.framePath.map(String).join('\u0000') : '';
  return `${path}\u0001${node?.frameId ?? 'main'}`;
}

function groupByDocument(nodes) {
  const groups = new Map();
  for (const node of nodes) {
    const key = documentKeyOf(node);
    const group = groups.get(key) ?? [];
    group.push(node);
    groups.set(key, group);
  }
  return [...groups.values()];
}

function structuralResult(snapshot, evaluate) {
  const parts = snapshotParts(snapshot);
  if (!parts) return missingSnapshotResult();
  const value = evaluate(parts);
  return { ...value, targets: orderTargets(value.targets, parts.nodes) };
}

const GRANDFATHERED_LANGUAGE_TAGS = new Set([
  'art-lojban', 'cel-gaulish', 'en-gb-oed', 'i-ami', 'i-bnn', 'i-default',
  'i-enochian', 'i-hak', 'i-klingon', 'i-lux', 'i-mingo', 'i-navajo', 'i-pwn',
  'i-tao', 'i-tay', 'i-tsu', 'no-bok', 'no-nyn', 'sgn-be-fr', 'sgn-be-nl',
  'sgn-ch-de', 'zh-guoyu', 'zh-hakka', 'zh-min', 'zh-min-nan', 'zh-xiang'
]);
const PRIVATE_LANGUAGE_TAG = /^x(?:-[a-z0-9]{1,8})+$/iu;

function validLanguageTag(value) {
  const language = normalizeText(value);
  if (!language || language.includes('_')) return false;
  const lower = language.toLowerCase();
  if (GRANDFATHERED_LANGUAGE_TAGS.has(lower) || PRIVATE_LANGUAGE_TAG.test(lower)) return true;
  try {
    Intl.getCanonicalLocales(language);
    return true;
  } catch {
    return false;
  }
}

function pageTitle(snapshot) {
  return structuralResult(snapshot, ({ document }) => {
    if (!hasOwn(document, 'title')) {
      return result('cantTell', 'O título da página não foi coletado.', [], [
        'Colete o título do documento para concluir a verificação.'
      ]);
    }
    if (!normalizeText(document.title)) {
      return result('failed', 'A página não possui título não vazio.', [
        documentTarget(document, 'Informe um título para a página.', { reason: 'missing-page-title' })
      ]);
    }
    return result(
      'cantTell',
      'A página possui título; é necessário confirmar se ele descreve seu assunto ou finalidade.',
      [],
      ['A qualidade e a finalidade do título exigem revisão humana.']
    );
  });
}

function pageLanguage(snapshot) {
  return structuralResult(snapshot, ({ document }) => {
    if (!hasOwn(document, 'language')) {
      return result('cantTell', 'O idioma principal não foi coletado.', [], [
        'Colete o idioma programático do documento para concluir a verificação.'
      ]);
    }
    if (!validLanguageTag(document.language)) {
      return result('failed', 'O idioma principal está ausente ou usa uma tag inválida.', [
        documentTarget(document, 'Declare uma tag de idioma válida no documento.', {
          reason: 'invalid-page-language'
        })
      ]);
    }
    return result(
      'cantTell',
      'A página declara uma tag de idioma válida; confirme se ela corresponde ao conteúdo.',
      [],
      ['A correspondência entre idioma declarado e conteúdo exige revisão humana.']
    );
  });
}

function partLanguage(snapshot) {
  return structuralResult(snapshot, ({ nodes }) => {
    // `lang=""` declara idioma desconhecido, o que é permitido (ACT de46e4 só se aplica a valor não
    // vazio), e o `lang` do elemento `html` é o idioma da página, já avaliado no item 5.13.2.
    const parts = nodes.filter(node => !isHidden(node) && tagOf(node) !== 'html' &&
      normalizeText(attribute(node, 'lang')) !== '');
    if (parts.length === 0) {
      return result('inapplicable', 'Nenhuma parte com idioma próprio foi declarada.');
    }
    const failures = parts.filter(node => !validLanguageTag(attribute(node, 'lang'))).map(node =>
      target(node, 'Use uma tag de idioma válida nesta parte da página.', {
        reason: 'invalid-part-language'
      })
    );
    if (failures.length > 0) {
      return result('failed', 'Há partes da página com tag de idioma inválida.', failures);
    }
    return result(
      'cantTell',
      'As tags de idioma das partes são válidas; confirme se correspondem ao conteúdo.',
      [],
      ['A mudança real de idioma e sua correspondência exigem revisão humana.']
    );
  });
}

function frameTitle(snapshot) {
  return structuralResult(snapshot, ({ nodes }) => {
    const frames = nodes.filter(node => !isHidden(node) && ['frame', 'iframe'].includes(tagOf(node)));
    if (frames.length === 0) return result('inapplicable', 'Não há frames na página observada.');
    // O nome acessível dado por aria-label ou aria-labelledby também identifica o frame (ACT cae760,
    // WCAG 4.1.2); a ausência só é falha quando nem o título nem o nome acessível existem.
    const failures = frames.filter(node => !normalizeText(attribute(node, 'title')) &&
      !normalizeText(node?.accessibleName)).map(node =>
      target(node, 'Informe um título não vazio para este frame.', { reason: 'missing-frame-title' })
    );
    if (failures.length > 0) return result('failed', 'Há frames sem título.', failures);
    return result(
      'cantTell',
      'Todos os frames possuem título ou nome acessível; confirme se cada um identifica sua finalidade.',
      [],
      ['A qualidade do título do frame exige revisão humana.']
    );
  });
}

function headingCandidates(nodes) {
  return nodes.filter(node => !isHidden(node) && (/^h[1-6]$/u.test(tagOf(node)) || headingRole(node) === 'heading'));
}

function headingRole(node) {
  return normalizeText(node?.axRole).toLowerCase() || roleOf(node);
}

function observedHeadingLevel(node) {
  return Number.isInteger(node?.headingLevel) ? node.headingLevel : null;
}

function headingSemantics(snapshot) {
  return structuralResult(snapshot, ({ nodes }) => {
    const headings = headingCandidates(nodes);
    if (headings.length === 0) return result('inapplicable', 'Não há cabeçalhos observáveis.');
    const failures = [];
    let incomplete = false;
    for (const node of headings) {
      const native = /^h[1-6]$/u.test(tagOf(node));
      const role = headingRole(node);
      const level = observedHeadingLevel(node);
      const declaredLevel = attribute(node, 'aria-level');
      const invalidDeclaredLevel = declaredLevel !== undefined &&
        (!/^\+?\d+$/u.test(declaredLevel.trim()) || !Number.isSafeInteger(Number(declaredLevel)) || Number(declaredLevel) < 1);
      // Browser recovery can supply level 2 even when the required author
      // attribute is absent. Keep author conformance separate from recovery.
      if (invalidDeclaredLevel || (!native && node.axRole === 'heading' && declaredLevel === undefined)) {
        failures.push(target(node, 'Declare aria-level como um inteiro positivo para identificar o nível do cabeçalho.', {
          reason: 'invalid-heading-level'
        }));
      } else if (native && !role) {
        incomplete = true;
      } else if ((native && role !== 'heading') || (!native && (role !== 'heading' || (level === null && !hasAttribute(node, 'aria-level'))))) {
        failures.push(target(node, 'Exponha este cabeçalho com função e nível de cabeçalho.', {
          reason: 'invalid-heading-semantics'
        }));
      } else if (level === null) {
        incomplete = true;
      } else if (level < 1) {
        failures.push(target(node, 'Use um nível inteiro positivo para o cabeçalho.', {
          reason: 'invalid-heading-level'
        }));
      }
    }
    if (failures.length > 0) return result('failed', 'Há cabeçalhos sem semântica válida.', failures);
    if (incomplete) return result('cantTell', 'Faltam dados de função ou nível de cabeçalho.', [], [
      'Colete a função e o nível calculados para todos os cabeçalhos.'
    ]);
    return result('passed', 'Todos os cabeçalhos observados possuem função e nível válidos.');
  });
}

function headingOrder(snapshot) {
  return structuralResult(snapshot, ({ nodes }) => {
    const headings = headingCandidates(nodes);
    if (headings.length < 2) {
      return result('inapplicable', 'Não há cabeçalhos suficientes para avaliar a ordem.');
    }
    if (headings.some(node => observedHeadingLevel(node) === null)) {
      return result('cantTell', 'Nem todos os níveis de cabeçalho foram coletados.', [], [
        'Colete o nível calculado de cada cabeçalho para avaliar saltos.'
      ]);
    }
    const failures = [];
    for (const documentHeadings of groupByDocument(headings)) {
      let prior = observedHeadingLevel(documentHeadings[0]);
      for (const node of documentHeadings.slice(1)) {
        const level = observedHeadingLevel(node);
        if (level > prior + 1) {
          failures.push(target(node, 'Evite saltar níveis ao aprofundar a estrutura de cabeçalhos.', {
            reason: 'heading-level-skip', previousLevel: prior, level
          }));
        }
        prior = level;
      }
    }
    if (failures.length > 0) {
      return result('failed', 'A estrutura contém saltos ascendentes de nível de cabeçalho.', failures);
    }
    return result(
      'cantTell',
      'Não foram observados saltos de nível; a adequação da estrutura exige revisão.',
      [],
      ['A hierarquia e a finalidade dos cabeçalhos dependem do conteúdo.']
    );
  });
}

function mainHeading(snapshot) {
  return structuralResult(snapshot, ({ nodes, document }) => {
    const outerNodes = nodes.filter(node => !node.framePath?.length);
    const headings = headingCandidates(outerNodes);
    const primary = headings.filter(node => observedHeadingLevel(node) === 1);
    if (primary.length > 1) return result('failed', 'Há mais de um cabeçalho principal exposto neste estado.',
      primary.map(node => target(node, 'Identifique a página com um único cabeçalho de nível 1.', { reason: 'multiple-main-headings' })));
    if (outerNodes.length === 0 || headings.some(node => observedHeadingLevel(node) === null)) {
      return result('cantTell', 'A coleta não permite determinar quantos cabeçalhos principais estão disponíveis.', [],
        ['Confirme os cabeçalhos e seus níveis no estado observado antes de concluir.']);
    }
    if (primary.length === 0) return result('failed', 'Não há cabeçalho de nível 1 exposto neste estado.', [
      documentTarget(document, 'Inclua um cabeçalho principal que identifique a página.', { reason: 'missing-main-heading' })
    ]);
    return result('cantTell', 'Há um cabeçalho de nível 1; confirme se ele identifica o assunto da página.', [],
      ['A descrição do assunto exige revisão humana; a contagem por si só não confirma a recomendação.']);
  });
}

function containerHeadings(snapshot, kind) {
  return structuralResult(snapshot, ({ nodes }) => {
    const containers = nodes.filter(node => !isHidden(node) && tagOf(node) === kind);
    if (containers.length === 0) {
      return result('inapplicable', `Não há elementos ${kind} observáveis.`);
    }
    const index = nodeIndex(nodes);
    const failures = [];
    let incomplete = false;
    for (const container of containers) {
      const descendants = descendantsOf(container, index);
      if (descendants === null) {
        incomplete = true;
        continue;
      }
      const hasHeading = descendants.some(node => headingCandidates([node]).length === 1);
      if (!hasHeading) {
        failures.push(target(container, `Forneça um cabeçalho para este elemento ${kind}.`, {
          reason: kind === 'main' ? 'missing-main-heading' : 'missing-section-heading'
        }));
      }
    }
    if (failures.length > 0) return result('failed', `Há elementos ${kind} sem cabeçalho observável.`, failures);
    if (incomplete) return result('cantTell', `A descendência de um elemento ${kind} não foi coletada.`, [], [
      'Colete a árvore completa do elemento para verificar seus cabeçalhos.'
    ]);
    return result(
      'cantTell',
      `Os elementos ${kind} possuem cabeçalhos; confirme se identificam adequadamente o conteúdo.`,
      [],
      ['A adequação do cabeçalho exige revisão humana.']
    );
  });
}

const NATIVE_LANDMARKS = Object.freeze({ main: 'main', nav: 'navigation', aside: 'complementary' });
const LANDMARK_ROLES = new Set([
  'banner', 'complementary', 'contentinfo', 'form', 'main', 'navigation', 'region', 'search'
]);

// Papéis que a especificação ARIA in HTML permite no lugar do papel nativo. Com eles o elemento deixa
// de ser aquela região: `<aside role="note">` é nota, `<nav role="menubar">` é barra de menu. Acusar
// "semântica de região inválida" (ou nome repetido de região) nesses casos era falso positivo.
// `main` não admite troca de papel.
const PERMITTED_LANDMARK_OVERRIDES = Object.freeze({
  nav: new Set(['doc-index', 'doc-pagelist', 'doc-toc', 'menu', 'menubar', 'none', 'presentation', 'tablist']),
  aside: new Set(['doc-dedication', 'doc-example', 'doc-footnote', 'doc-glossary', 'doc-pullquote', 'doc-tip',
    'feature', 'none', 'note', 'presentation', 'region', 'search']),
  main: new Set()
});

function permittedOverride(node) {
  return PERMITTED_LANDMARK_OVERRIDES[tagOf(node)]?.has(roleOf(node)) === true;
}

function landmarks(nodes) {
  return nodes.filter(node => {
    if (isHidden(node)) return false;
    const role = roleOf(node);
    if (LANDMARK_ROLES.has(role)) return true;
    if (!Object.hasOwn(NATIVE_LANDMARKS, tagOf(node))) return false;
    // Região nativa sem papel observado, ou com papel que a especificação não permite: continua
    // candidata (a semântica é verificada). Com papel permitido que não é de região, deixou de ser região.
    return !role || !permittedOverride(node);
  });
}

function landmarkSemantics(snapshot) {
  return structuralResult(snapshot, ({ nodes }) => {
    const candidates = landmarks(nodes);
    if (candidates.length === 0) return result('inapplicable', 'Não há regiões observáveis.');
    const failures = [];
    let incomplete = false;
    for (const node of candidates) {
      const expected = NATIVE_LANDMARKS[tagOf(node)];
      const role = roleOf(node);
      if (!role) incomplete = true;
      else if ((expected && role !== expected && !permittedOverride(node)) || !LANDMARK_ROLES.has(role)) {
        failures.push(target(node, 'Exponha esta região com a função semântica correspondente.', {
          reason: 'invalid-landmark-semantics'
        }));
      }
    }
    if (failures.length > 0) return result('failed', 'Há regiões sem semântica válida.', failures);
    if (incomplete) return result('cantTell', 'A função calculada de uma região não foi coletada.', [], [
      'Colete a função de acessibilidade das regiões.'
    ]);
    return result('passed', 'Todas as regiões observadas possuem semântica válida.');
  });
}

function uniqueLandmarks(snapshot) {
  return structuralResult(snapshot, ({ nodes }) => {
    const candidates = landmarks(nodes);
    if (candidates.length === 0) return result('inapplicable', 'Não há regiões únicas observáveis.');
    if (candidates.some(node => !roleOf(node))) {
      return result('cantTell', 'A função calculada de uma região não foi coletada.', [], [
        'Colete a função de acessibilidade das regiões antes de avaliar unicidade.'
      ]);
    }
    const singletonRoles = new Set(['banner', 'contentinfo', 'main']);
    const counts = new Map();
    const countKey = node => `${documentKeyOf(node)}\u0002${roleOf(node)}`;
    for (const node of candidates) {
      if (singletonRoles.has(roleOf(node))) counts.set(countKey(node), (counts.get(countKey(node)) ?? 0) + 1);
    }
    const failures = candidates.filter(node => (counts.get(countKey(node)) ?? 0) > 1).map(node =>
      target(node, 'Mantenha apenas uma região deste tipo na página.', {
        reason: 'duplicate-unique-landmark', role: roleOf(node)
      })
    );
    return failures.length > 0
      ? result('failed', 'Há regiões que deveriam ser únicas repetidas na página.', failures)
      : result('passed', 'As regiões de ocorrência única não estão duplicadas.');
  });
}

function landmarkUniqueNames(snapshot) {
  return structuralResult(snapshot, ({ nodes }) => {
    const candidates = landmarks(nodes);
    if (candidates.length === 0) return result('inapplicable', 'Não há regiões para comparar nomes.');
    if (candidates.some(node => !roleOf(node))) {
      return result('cantTell', 'A função calculada de uma região não foi coletada.', [], [
        'Colete a função de acessibilidade das regiões antes de comparar nomes.'
      ]);
    }
    const groups = new Map();
    for (const node of candidates) {
      const key = `${documentKeyOf(node)}\u0002${roleOf(node)}`;
      const group = groups.get(key) ?? [];
      group.push(node);
      groups.set(key, group);
    }
    const failing = new Set();
    for (const group of groups.values()) {
      if (group.length < 2) continue;
      const names = new Map();
      for (const node of group) {
        const name = normalizedComparableText(node?.accessibleName);
        if (!name) {
          failing.add(node);
          continue;
        }
        const same = names.get(name) ?? [];
        same.push(node);
        names.set(name, same);
      }
      for (const same of names.values()) if (same.length > 1) same.forEach(node => failing.add(node));
    }
    const failures = candidates.filter(node => failing.has(node)).map(node =>
      target(node, 'Dê nomes acessíveis distintos às regiões repetidas do mesmo tipo.', {
        reason: 'duplicate-or-missing-landmark-name', role: roleOf(node)
      })
    );
    return failures.length > 0
      ? result('failed', 'Há regiões repetidas sem identificação única.', failures)
      : result('passed', 'As regiões repetidas possuem nomes acessíveis distintos.');
  });
}

function listSemantics(snapshot) {
  return structuralResult(snapshot, ({ nodes }) => {
    const index = nodeIndex(nodes);
    const listRole = node => normalizeText(node?.axRole).toLowerCase() || roleOf(node) ||
      (['ul', 'ol'].includes(tagOf(node)) ? 'list' : tagOf(node) === 'li' ? 'listitem' : '');
    // Role replacement is legal: a UL exposed as menu is a custom component,
    // not a malformed list. Its ARIA relationships are checked separately.
    const candidates = nodes.filter(node => !isHidden(node) && (
      ['list', 'listitem'].includes(listRole(node)) ||
      (tagOf(node) === 'li' && ['none', 'presentation'].includes(listRole(node)) &&
        ancestorNodes(node, index).ancestors.some(parent => listRole(parent) === 'list'))
    ));
    if (candidates.length === 0) return result('inapplicable', 'Não há listas observáveis.');
    // Índices por documento montados uma vez: antes, cada item com id varria a página inteira duas
    // vezes (dono por aria-owns e unicidade do id), e uma lista grande custava segundos.
    const documentOf = scopeResolver(index);
    const ownersByReference = new Map();
    const idCounts = new Map();
    for (const candidate of nodes) {
      const key = documentOf(candidate);
      const id = attribute(candidate, 'id');
      if (id !== undefined) idCounts.set(`${key}\u0001${id}`, (idCounts.get(`${key}\u0001${id}`) ?? 0) + 1);
      if (isHidden(candidate) || !hasAttribute(candidate, 'aria-owns')) continue;
      for (const token of new Set((attribute(candidate, 'aria-owns') || '').split(/\s+/u))) {
        const owners = ownersByReference.get(`${key}\u0001${token}`) ?? [];
        owners.push(candidate);
        ownersByReference.set(`${key}\u0001${token}`, owners);
      }
    }
    const failures = [];
    let incomplete = false;
    for (const node of candidates) {
      const tag = tagOf(node);
      const role = listRole(node);
      if ((tag === 'li' || role === 'listitem') && ['none', 'presentation'].includes(role)) {
        failures.push(target(node, 'Preserve a semântica deste item de lista.', {
          reason: 'suppressed-listitem-semantics'
        }));
        continue;
      }
      if (role === 'listitem') {
        const id = attribute(node, 'id');
        const referenceKey = `${documentOf(node)}\u0001${id}`;
        const owners = id ? ownersByReference.get(referenceKey) ?? [] : [];
        if (owners.some(owner => listRole(owner) === 'list')) {
          if (owners.length !== 1 || (idCounts.get(referenceKey) ?? 0) !== 1) incomplete = true;
          continue;
        }
        const chain = ancestorNodes(node, index);
        if (!chain.complete) incomplete = true;
        else if (!chain.ancestors.some(parent => listRole(parent) === 'list')) {
          failures.push(target(node, 'Associe este item a uma lista semântica.', {
            reason: 'listitem-outside-list'
          }));
        }
      }
    }
    if (failures.length > 0) return result('failed', 'Há elementos de lista com estrutura inválida.', failures);
    if (incomplete) return result('cantTell', 'A relação de um item com sua lista está incompleta ou ambígua.', [], [
      'Confirme a árvore ancestral e as referências aria-owns do item antes de concluir.'
    ]);
    return result('passed', 'A estrutura observável das listas é semântica.');
  });
}

const TABLE_ROLES = new Set(['grid', 'table', 'treegrid']);
const PRESENTATIONAL_ROLES = new Set(['none', 'presentation']);

function isTable(node) {
  return tagOf(node) === 'table' || TABLE_ROLES.has(roleOf(node));
}

function isCell(node) {
  return ['td', 'th'].includes(tagOf(node)) ||
    ['cell', 'columnheader', 'rowheader'].includes(roleOf(node));
}

// Tabela de leiaute marcada com role="presentation" ou "none" é a técnica correta para quem usa
// tabela só para posicionar conteúdo (item 5.6.2): ela e as células que ela possui não são tabela de
// dados, e o item 5.6.1 trata apenas de tabelas de dados.
function isPresentationalTable(node) {
  return tagOf(node) === 'table' && PRESENTATIONAL_ROLES.has(roleOf(node));
}

function nearestTable(node, index) {
  const chain = ancestorNodes(node, index);
  return { table: chain.ancestors.find(isTable) ?? null, complete: chain.complete };
}

function insidePresentationalTable(node, index) {
  const { table } = nearestTable(node, index);
  return Boolean(table && isPresentationalTable(table));
}

function tableSemantics(snapshot) {
  return structuralResult(snapshot, ({ nodes }) => {
    const index = nodeIndex(nodes);
    const candidates = nodes.filter(node => !isHidden(node) && (isTable(node) || isCell(node)) &&
      !isPresentationalTable(node) && !(isCell(node) && insidePresentationalTable(node, index)));
    if (candidates.length === 0) return result('inapplicable', 'Não há tabelas observáveis.');
    const failures = [];
    let incomplete = false;
    for (const node of candidates) {
      if (isCell(node) && PRESENTATIONAL_ROLES.has(roleOf(node))) {
        failures.push(target(node, 'Preserve a semântica desta célula de tabela.', {
          reason: 'suppressed-table-cell-semantics'
        }));
        continue;
      }
      if (tagOf(node) === 'table' && roleOf(node) && !TABLE_ROLES.has(roleOf(node))) {
        failures.push(target(node, 'Preserve a semântica de tabela deste elemento.', {
          reason: 'invalid-table-role'
        }));
      }
      if (isCell(node)) {
        const { table, complete } = nearestTable(node, index);
        if (!complete) incomplete = true;
        else if (!table) {
          failures.push(target(node, 'Associe esta célula a uma tabela semântica.', {
            reason: 'cell-outside-table'
          }));
        }
      }
    }
    if (failures.length > 0) return result('failed', 'Há tabelas ou células com estrutura inválida.', failures);
    if (incomplete) return result('cantTell', 'A ancestralidade de uma célula não foi coletada.', [], [
      'Colete a árvore ancestral completa da célula.'
    ]);
    return result('passed', 'A estrutura observável das tabelas é semântica.');
  });
}

function enclosingTable(node, index) {
  if (hasOwn(node, 'tableId')) {
    const table = index.get(String(node.tableId));
    return table && isTable(table)
      ? { table, complete: true }
      : { table: null, complete: false };
  }
  if (!hasOwn(node, 'parentId')) return { table: null, complete: false };
  const chain = ancestorNodes(node, index);
  if (!chain.complete) return { table: null, complete: false };
  return { table: chain.ancestors.find(isTable) ?? null, complete: true };
}

function tableHeaders(snapshot) {
  return structuralResult(snapshot, ({ nodes }) => {
    const index = nodeIndex(nodes);
    const cells = nodes.filter(node => !isHidden(node) &&
      (tagOf(node) === 'td' || roleOf(node) === 'cell') && !insidePresentationalTable(node, index));
    if (cells.length === 0) return result('inapplicable', 'Não há células de dados para associar a cabeçalhos.');
    const ids = domIdIndex(nodes, index);
    const failures = [];
    let incomplete = false;
    for (const cell of cells) {
      if (!hasAttribute(cell, 'headers')) {
        incomplete = true;
        continue;
      }
      const invalid = invalidReferences(cell, ['headers'], ids);
      if (invalid) {
        failures.push(target(cell, 'Corrija a referência aos cabeçalhos desta célula.', {
          ...invalid, attribute: 'headers'
        }));
        continue;
      }
      const references = normalizeText(attribute(cell, 'headers')).split(' ').filter(Boolean);
      if (references.length === 0 || references.some(id => {
        const header = idMatches(ids, cell, id)[0];
        return !header || (tagOf(header) !== 'th' && !['columnheader', 'rowheader'].includes(roleOf(header)));
      })) {
        failures.push(target(cell, 'Associe esta célula a cabeçalhos semânticos válidos.', {
          reason: 'invalid-header-reference', attribute: 'headers'
        }));
        continue;
      }

      const cellTable = enclosingTable(cell, index);
      const headerTables = references.map(id => enclosingTable(idMatches(ids, cell, id)[0], index));
      if (!cellTable.complete || headerTables.some(value => !value.complete)) {
        incomplete = true;
      } else if (!cellTable.table || headerTables.some(value => !value.table)) {
        incomplete = true;
      } else if (headerTables.some(value => value.table !== cellTable.table)) {
        failures.push(target(cell, 'Referencie apenas cabeçalhos da mesma tabela.', {
          reason: 'cross-table-header-reference', attribute: 'headers'
        }));
      }
    }
    if (failures.length > 0) return result('failed', 'Há células com associação de cabeçalho inválida ou ambígua.', failures);
    if (incomplete) return result('cantTell', 'Nem todas as associações de cabeçalho puderam ser determinadas.', [], [
      'Forneça associação objetiva por headers ou dados normalizados equivalentes.'
    ]);
    return result('passed', 'Todas as células de dados possuem associação objetiva com cabeçalhos.');
  });
}

export const STRUCTURE_RULES = createRuleRegistry([
  { id: 'page-title', mode: 'assisted', nbrItems: ['5.13.1'], wcag: ['2.4.2'], evaluate: pageTitle },
  { id: 'page-language', mode: 'assisted', nbrItems: ['5.13.2'], wcag: ['3.1.1'], evaluate: pageLanguage },
  { id: 'part-language', mode: 'assisted', nbrItems: ['5.13.3'], wcag: ['3.1.2'], evaluate: partLanguage },
  { id: 'frame-title', mode: 'assisted', nbrItems: ['5.13.4'], wcag: ['1.3.1', '4.1.2'], evaluate: frameTitle },
  { id: 'heading-semantics', mode: 'automated', nbrItems: ['5.3.1'], wcag: ['1.3.1'], evaluate: headingSemantics },
  { id: 'main-heading', mode: 'assisted', nbrItems: ['5.3.3'], wcag: ['2.4.6', '2.4.10'], evaluate: mainHeading },
  { id: 'section-headings', mode: 'assisted', nbrItems: ['5.3.4'], wcag: ['2.4.10'], evaluate: snapshot => containerHeadings(snapshot, 'section') },
  { id: 'heading-order', mode: 'assisted', nbrItems: ['5.3.5'], wcag: ['1.3.1', '2.4.6', '2.4.10'], evaluate: headingOrder },
  { id: 'landmark-semantics', mode: 'automated', nbrItems: ['5.4.1'], wcag: ['1.3.1', '1.3.6'], evaluate: landmarkSemantics },
  { id: 'unique-landmarks', mode: 'automated', nbrItems: ['5.4.4'], wcag: ['1.3.1', '1.3.6'], evaluate: uniqueLandmarks },
  { id: 'landmark-unique-names', mode: 'automated', nbrItems: ['5.4.5'], wcag: ['1.3.1', '4.1.2'], evaluate: landmarkUniqueNames },
  { id: 'list-semantics', mode: 'automated', nbrItems: ['5.5.1'], wcag: ['1.3.1'], evaluate: listSemantics },
  { id: 'table-semantics', mode: 'automated', nbrItems: ['5.6.1'], wcag: ['1.3.1'], evaluate: tableSemantics },
  { id: 'table-headers', mode: 'assisted', nbrItems: ['5.6.3'], wcag: ['1.3.1'], evaluate: tableHeaders }
]);
