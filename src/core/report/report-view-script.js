// Melhoria fixa do HTML entregue, autorizada pela CSP por hash. Só mexe na apresentação: nenhum dado
// auditado é executado. Sem JavaScript o relatório continua completo (os botões de copiar apenas somem).
function enhanceReportView() {
  'use strict';
  // Link interno para algo dentro de um bloco recolhido: abre o bloco e leva o foco até o destino.
  for (const link of document.querySelectorAll('a[href^="#"]')) {
    link.addEventListener('click', event => {
      const target = document.getElementById(link.getAttribute('href').slice(1));
      if (!target) return;
      event.preventDefault();
      for (let node = target; node; node = node.parentElement) {
        if (node.tagName === 'DETAILS') node.open = true;
      }
      if (!target.hasAttribute('tabindex')) target.setAttribute('tabindex', '-1');
      target.focus({ preventScroll: true });
      target.scrollIntoView({ block: 'start' });
    });
  }
  // Copiar o texto para citação: a área de transferência quando o navegador permite; senão, o texto fica
  // selecionado para a pessoa copiar.
  for (const button of document.querySelectorAll('[data-findings-copy]')) {
    button.addEventListener('click', () => {
      const text = button.getAttribute('data-copy-text') || '';
      const done = () => { button.textContent = 'Texto copiado'; };
      const manual = () => {
        const paragraph = button.parentElement && button.parentElement.querySelector('[data-findings-citation]');
        if (paragraph) {
          const range = document.createRange();
          range.selectNodeContents(paragraph);
          const selection = window.getSelection();
          selection.removeAllRanges();
          selection.addRange(range);
        }
        button.textContent = 'Texto selecionado: copie com Ctrl+C';
      };
      try {
        if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
          navigator.clipboard.writeText(text).then(done, manual);
          return;
        }
      } catch { /* cai na seleção manual */ }
      manual();
    });
  }
}

export const REPORT_VIEW_SCRIPT = `'use strict';\n(${enhanceReportView.toString()})();`;
export const REPORT_VIEW_SCRIPT_CSP_HASH = 'sha256-d2BJveECHqaUGDPuEf5pUh622r3FZogPPNmjn1NbYt8=';
