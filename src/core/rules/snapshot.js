export function hasOwn(value, field) {
  return value !== null && typeof value === 'object' && Object.hasOwn(value, field);
}

export function normalizeText(value) {
  return typeof value === 'string' ? value.replace(/\s+/gu, ' ').trim() : '';
}

export function normalizedComparableText(value) {
  return normalizeText(value).normalize('NFKC').toLocaleLowerCase('pt-BR');
}

export function normalizedLabelText(value) {
  return normalizeText(value)
    .normalize('NFKC')
    .toLocaleLowerCase('pt-BR')
    .replace(/[\p{P}\p{S}]+/gu, ' ')
    .replace(/\s+/gu, ' ')
    .trim();
}

export function attributesOf(node) {
  return node && typeof node.attributes === 'object' && node.attributes !== null &&
    !Array.isArray(node.attributes)
    ? node.attributes
    : {};
}

export function attribute(node, name) {
  if (!Object.hasOwn(attributesOf(node), name)) return undefined;
  const value = attributesOf(node)[name];
  if (typeof value === 'string') return value;
  return value === true ? '' : undefined;
}

export function hasAttribute(node, name) {
  return Object.hasOwn(attributesOf(node), name);
}

export function tagOf(node) {
  return normalizeText(node?.tagName).toLowerCase();
}

export function roleOf(node) {
  return normalizeText(node?.role || attribute(node, 'role')).toLowerCase();
}

export function nodeIdOf(node) {
  const value = node?.nodeId;
  return typeof value === 'string' || Number.isSafeInteger(value) ? value : null;
}

export function selectorOf(node) {
  return typeof node?.selectorHint === 'string' ? node.selectorHint : '';
}

export function snapshotParts(snapshot) {
  if (
    snapshot === null || typeof snapshot !== 'object' ||
    !hasOwn(snapshot, 'document') || snapshot.document === null ||
    typeof snapshot.document !== 'object' || Array.isArray(snapshot.document) ||
    !hasOwn(snapshot, 'nodes') || !Array.isArray(snapshot.nodes) ||
    !(snapshot.schemaVersion === 1 || (
      hasOwn(snapshot, 'byId') && snapshot.byId !== null &&
      typeof snapshot.byId === 'object' && !Array.isArray(snapshot.byId)
    ))
  ) {
    return null;
  }
  return { document: snapshot.document, nodes: snapshot.nodes };
}

export function nodeIndex(nodes) {
  const index = new Map();
  for (const node of nodes) {
    const id = nodeIdOf(node);
    if (id !== null) index.set(String(id), node);
  }
  return index;
}

function frameScopeOf(node) {
  return `${node?.frameId ?? 'main'}\u0000${Array.isArray(node?.framePath) ? node.framePath.map(String).join('/') : ''}`;
}

/**
 * Escopo em que um id é único e em que `for`, `headers` e as referências ARIA são resolvidos: o
 * documento (cada iframe tem o seu) e, dentro dele, cada componente com Shadow DOM. Um id repetido em
 * duas instâncias do mesmo componente, ou na página e num iframe, não é id duplicado — e tratá-lo como
 * tal acusava "referência ambígua" em formulários feitos com componentes web.
 *
 * O DOMSnapshot do Chrome (medido no 155) não traz o nó da raiz de sombra: ele marca com
 * `shadowRootType` TODO nó que está dentro de uma árvore de sombra, inclusive os de sombras
 * aninhadas. Por isso o escopo de um nó de sombra é o primeiro ancestral fora de qualquer sombra (o
 * componente hospedeiro na página). Sombras aninhadas dentro do mesmo componente ficam no escopo do
 * componente de fora — o que pode deixar de apontar um id repetido entre elas, mas nunca inventa um.
 */
const SCOPE_RESOLVERS = new WeakMap();
export function scopeResolver(index) {
  const cached = SCOPE_RESOLVERS.get(index);
  if (cached) return cached;
  const memo = new Map();
  const resolve = node => {
    if (!node?.shadowRootType) return frameScopeOf(node);
    if (memo.has(node)) return memo.get(node);
    let current = node;
    const visited = new Set();
    while (current && current.shadowRootType && !visited.has(current)) {
      visited.add(current);
      const parentId = current.parentId;
      current = parentId === null || parentId === undefined ? null : index.get(String(parentId));
    }
    const value = current && !current.shadowRootType && nodeIdOf(current) !== null
      ? `${frameScopeOf(node)}\u0000${String(nodeIdOf(current))}`
      : frameScopeOf(node);
    memo.set(node, value);
    return value;
  };
  SCOPE_RESOLVERS.set(index, resolve);
  return resolve;
}

export function domIdIndex(nodes, index = nodeIndex(nodes)) {
  const scopeOf = scopeResolver(index);
  const ids = new Map();
  for (const node of nodes) {
    const id = normalizeText(attribute(node, 'id'));
    if (!id) continue;
    const key = `${scopeOf(node)}\u0001${id}`;
    const matches = ids.get(key) ?? [];
    matches.push(node);
    ids.set(key, matches);
  }
  ids.scopeOf = scopeOf;
  return ids;
}

/** Elementos com o id dado no mesmo escopo de árvore do nó que faz a referência. */
export function idMatches(ids, scopeNode, id) {
  return ids.get(`${ids.scopeOf(scopeNode)}\u0001${id}`) ?? [];
}

export function references(value) {
  return normalizeText(value).split(' ').filter(Boolean);
}

export function invalidReferences(node, attributeNames, ids) {
  for (const name of attributeNames) {
    if (!hasAttribute(node, name)) continue;
    for (const id of references(attribute(node, name))) {
      const count = idMatches(ids, node, id).length;
      if (count !== 1) {
        return {
          attribute: name,
          reason: count === 0 ? 'missing-idref' : 'ambiguous-idref'
        };
      }
    }
  }
  return null;
}

export function ancestorNodes(node, index) {
  const ancestors = [];
  const visited = new Set();
  let parentId = node?.parentId;
  while (parentId !== null && parentId !== undefined && !visited.has(String(parentId))) {
    visited.add(String(parentId));
    const parent = index.get(String(parentId));
    if (!parent) return { ancestors, complete: false };
    ancestors.push(parent);
    parentId = parent.parentId;
  }
  return { ancestors, complete: true };
}

export function descendantsOf(node, index) {
  if (!Array.isArray(node?.children)) return null;
  const descendants = [];
  const queue = [...node.children];
  const visited = new Set();
  // Ponteiro em vez de shift(): shift() copia a fila inteira a cada passo, o que tornava quadrática a
  // descida em seções com milhares de descendentes. A ordem de visita é a mesma.
  for (let head = 0; head < queue.length; head += 1) {
    const id = String(queue[head]);
    if (visited.has(id)) continue;
    visited.add(id);
    const child = index.get(id);
    if (!child) return null;
    descendants.push(child);
    if (!Array.isArray(child.children)) return null;
    for (const grandchild of child.children) queue.push(grandchild);
  }
  return descendants;
}

export function isHidden(node) {
  return node?.hidden === true || hasAttribute(node, 'hidden') ||
    attribute(node, 'aria-hidden') === 'true';
}

export function target(node, message, data = {}) {
  return {
    nodeId: nodeIdOf(node),
    selectorHint: selectorOf(node),
    message,
    data
  };
}

export function documentTarget(document, message, data = {}) {
  return {
    nodeId: nodeIdOf(document),
    selectorHint: '',
    message,
    data
  };
}

export function result(outcome, summary, targets = [], limitations = []) {
  return { outcome, targets, summary, limitations };
}

export function probeCoverageCantTell(document, key) {
  return document?.probeCoverage?.[key] === 'cantTell';
}

// As posições dependem só da lista de nós, que é a mesma para todas as regras de uma auditoria: calcular
// uma vez por lista (130 regras × 48 mil nós custavam ~7 s numa vitrine grande; 1.1.53).
const TARGET_POSITIONS = new WeakMap();
function targetPositions(nodes) {
  const cached = TARGET_POSITIONS.get(nodes);
  if (cached && cached.length === nodes.length) return cached.positions;
  const positions = new Map();
  nodes.forEach((node, index) => {
    const id = nodeIdOf(node);
    if (id !== null && !positions.has(String(id))) positions.set(String(id), index);
  });
  if (Array.isArray(nodes) && Object.isFrozen(nodes)) TARGET_POSITIONS.set(nodes, { length: nodes.length, positions });
  return positions;
}

export function orderTargets(targets, nodes) {
  const positions = targetPositions(nodes);

  return targets.map((value, index) => ({ value, index })).sort((left, right) => {
    const leftPosition = positions.get(String(left.value?.nodeId));
    const rightPosition = positions.get(String(right.value?.nodeId));
    const leftKnown = leftPosition !== undefined;
    const rightKnown = rightPosition !== undefined;
    if (leftKnown && rightKnown) return leftPosition - rightPosition || left.index - right.index;
    if (leftKnown !== rightKnown) return leftKnown ? -1 : 1;
    const leftKey = `${String(left.value?.nodeId ?? '')}\u0000${String(left.value?.selectorHint ?? '')}\u0000${String(left.value?.message ?? '')}`;
    const rightKey = `${String(right.value?.nodeId ?? '')}\u0000${String(right.value?.selectorHint ?? '')}\u0000${String(right.value?.message ?? '')}`;
    return leftKey.localeCompare(rightKey) || left.index - right.index;
  }).map(entry => entry.value);
}

export function missingSnapshotResult() {
  return result(
    'cantTell',
    'Não foi possível avaliar a regra com o snapshot estrutural disponível.',
    [],
    ['O snapshot deve conter document, nodes e byId em formato serializável.']
  );
}

const NATIVE_CONTROL_TAGS = new Set(['button', 'select', 'textarea']);
const INPUT_CONTROL_TYPES = new Set([
  'button', 'checkbox', 'color', 'date', 'datetime-local', 'email', 'file', 'image',
  'month', 'number', 'password', 'radio', 'range', 'reset', 'search', 'submit',
  'tel', 'text', 'time', 'url', 'week'
]);
const COMPONENT_ROLES = new Set([
  'button', 'checkbox', 'combobox', 'link', 'listbox', 'menuitem', 'menuitemcheckbox',
  'menuitemradio', 'option', 'radio', 'searchbox', 'slider', 'spinbutton', 'switch',
  'tab', 'textbox', 'treeitem'
]);

export function isNativeControl(node) {
  const tag = tagOf(node);
  if (NATIVE_CONTROL_TAGS.has(tag)) return true;
  if (tag === 'a') return hasAttribute(node, 'href');
  if (tag !== 'input') return false;
  const type = normalizeText(attribute(node, 'type') ?? 'text').toLowerCase();
  return INPUT_CONTROL_TYPES.has(type) && type !== 'hidden';
}

export function isComponent(node) {
  return !isHidden(node) && (isNativeControl(node) || COMPONENT_ROLES.has(roleOf(node)) ||
    node?.interaction === 'link' || node?.interaction === 'button');
}

export function isFormField(node) {
  if (isHidden(node)) return false;
  const tag = tagOf(node);
  if (tag === 'select' || tag === 'textarea') return true;
  if (tag !== 'input') return false;
  const type = normalizeText(attribute(node, 'type') ?? 'text').toLowerCase();
  return !['button', 'hidden', 'image', 'reset', 'submit'].includes(type);
}
