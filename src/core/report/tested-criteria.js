import { NBR17225_ITEMS } from '../normative/nbr17225.js';

const ENHANCED_CONTRAST_RULE = 'text-contrast-enhanced';

// Recomendações "aprimoradas" da ABNT citam o critério AA/A do requisito-irmão e o critério AAA. A falha
// da versão aprimorada só demonstra o critério AAA: um alvo de 30 px falha 44 px (2.5.5), não 24 px
// (2.5.8); um foco parcialmente coberto falha 2.4.12, não 2.4.11; mais de três flashes por segundo
// falha 2.3.2, não necessariamente o limiar do 2.3.1; contraste entre 4,5:1 e 7:1 falha 1.4.6, não 1.4.3.
const NARROWED_FAILURE_CRITERIA = Object.freeze({
  [ENHANCED_CONTRAST_RULE]: Object.freeze(['1.4.6']),
  'target-size-enhanced': Object.freeze(['2.5.5']),
  'focus-fully-visible': Object.freeze(['2.4.12']),
  'flashing-content-enhanced': Object.freeze(['2.3.2']),
});

const CATALOG_WCAG_BY_RULE = new Map(NBR17225_ITEMS.flatMap(item =>
  item.ruleIds.map(ruleId => [ruleId, Object.freeze(item.wcag.map(reference => reference.id))])));

function sameCriteria(actual, expected) {
  return Array.isArray(actual) && Array.isArray(expected) && actual.length === expected.length &&
    expected.every((criterion, index) => actual[index] === criterion);
}

/** The ABNT/source crosswalk can be broader than a rule's failed test. */
export function testedWcagRefsForCoreRule(ruleId, outcome, sourceWcagRefs) {
  if (outcome !== 'failed' || ruleId === 'new-window-link-warning') return [];
  const narrowed = Object.hasOwn(NARROWED_FAILURE_CRITERIA, ruleId) ? NARROWED_FAILURE_CRITERIA[ruleId] : null;
  return sourceWcagRefs.filter(criterion => !narrowed || narrowed.includes(criterion));
}

/** Contextual crosswalk remains available in the matrix and technical model. */
export function displayedWcagRefs(occurrences, rule, contextualRefs) {
  if (rule?.source?.engine === 'audita-core' && Object.hasOwn(NARROWED_FAILURE_CRITERIA, rule.ruleId) &&
    occurrences.length > 0 && occurrences.every(row => row.outcome === 'failed')) {
    return testedWcagRefsForCoreRule(rule.ruleId, 'failed', rule.wcag);
  }
  return [...new Set(contextualRefs)].sort((a, b) => a.localeCompare(b));
}

/**
 * Accept the exact earlier claim (every catalog criterion of the item, used before 1.1.9 for enhanced
 * contrast and before 1.2.0 for the other enhanced recommendations) without rewriting saved evidence or
 * invalidating its integrity hashes. Exporting a saved report can update the extension version, so
 * compatibility follows its representation, not that field. New observations use
 * testedWcagRefsForCoreRule; presentation can use it too.
 */
export function isCompatibleCoreTestedWcagRefs(ruleId, outcome, sourceWcagRefs, testedWcagRefs) {
  if (sameCriteria(testedWcagRefs, testedWcagRefsForCoreRule(ruleId, outcome, sourceWcagRefs))) return true;
  if (outcome !== 'failed' || !Object.hasOwn(NARROWED_FAILURE_CRITERIA, ruleId)) return false;
  const catalog = CATALOG_WCAG_BY_RULE.get(ruleId);
  return sameCriteria(sourceWcagRefs, catalog) && sameCriteria(testedWcagRefs, catalog);
}
