import { RESULTS_OVERVIEW_CSS } from './results-overview.js';

// Folha do renderizador anterior (HTML sem ReportViewV1), mantida só para ele: o produto entrega o
// relatório enxuto (`report.css.js`). Congelada como estava na 1.1.63.
export const LEGACY_REPORT_CSS = `${RESULTS_OVERVIEW_CSS}
:root{color-scheme:light;font-family:system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;line-height:1.55;color:#14212b;background:#fff;--ink:#14212b;--surface:#fff;--navy:#003b71;--blue:#005a9c;--focus:#8b2f00;--muted:#738596;--pale:#eef4f8;--danger:#8b1e1e;--review:#6b4e00}
*{box-sizing:border-box}
.report-checklist{margin-block:1rem;padding:.9rem;border:1px solid #738596;border-radius:.65rem;background:#f7f9fb}
.report-checklist>summary{font-weight:700;cursor:pointer;min-height:2.75rem}
.report-checklist [data-checklist-question]{margin-top:.75rem;padding:.7rem;border-top:1px solid #b8c5cf;overflow-wrap:anywhere}
.report-checklist [data-checklist-question]>summary{cursor:pointer;min-height:2.75rem;font-weight:600}
@media print{[data-report-checklist]>[data-checklist-question]{display:none!important}}
[data-report-summary-note]{display:none}
[data-report-print-controls]{margin-block:1rem;padding:.75rem;border:1px solid #738596;border-radius:.5rem}
html{scroll-behavior:smooth}
body{margin:0;background:#fff;color:#14212b}
a{color:#005a9c;text-decoration-thickness:.12em;text-underline-offset:.15em}
a:focus-visible,button:focus-visible,select:focus-visible,summary:focus-visible,[tabindex]:focus-visible{outline:3px solid #8b2f00;outline-offset:3px;box-shadow:0 0 0 6px #fff}
.skip-link{position:absolute;left:.75rem;top:-6rem;min-height:44px;background:#fff;color:#003b71;border:3px solid #003b71;padding:.65rem .9rem;z-index:10}
.skip-link:focus{top:.75rem}
.report-header,.report-footer{background:#003b71;color:#fff;padding:1rem max(1rem,calc((100% - 72rem)/2))}
.report-header__inner{display:flex;align-items:baseline;gap:1rem;max-width:72rem;margin:auto;flex-wrap:wrap}
.product-name{font-size:1.5rem;font-weight:800;letter-spacing:.01em;margin:0}
.product-description{font-size:1rem;margin:0}
main{max-width:72rem;margin:auto;padding:1.5rem}
h1,h2,h3,h4{color:#003b71;line-height:1.2;overflow-wrap:anywhere}
h1{font-size:clamp(2rem,4vw,3rem);margin:.25rem 0}
h2{font-size:1.7rem;border-bottom:3px solid #005a9c;padding-bottom:.4rem;margin:2.5rem 0 1rem}
h3{font-size:1.25rem;margin:0 0 .75rem}
h4{font-size:1.05rem;margin:1.25rem 0 .5rem}
p,li,dd,dt,th,td,code{overflow-wrap:anywhere}
.lead{font-size:1.12rem;max-width:75ch}
.notice,.independence-notice,.coverage-notice,.evidence-scope-banner{border-left:.4rem solid #6b4e00;background:#eef4f8;padding:1rem;margin:1rem 0}
.section-intro{max-width:78ch}
.section-nav{border:1px solid #738596;border-radius:.3rem;background:#eef4f8;padding:.75rem 1rem;margin:1.5rem 0}
.section-nav ul{display:flex;flex-wrap:wrap;gap:.5rem 1rem;margin:.35rem 0;padding-left:0;list-style:none}
.scope-grid,.summary-grid,.page-grid,.widget-grid{display:grid;gap:.75rem;margin:1rem 0}
.scope-card,.summary-card,.page-card,.occurrence-card,.review-card,.widget-card,.evidence-card,.map-card,.method-card{border:1px solid #738596;border-radius:.3rem;padding:1rem;background:#fff}
.scope-card,.page-card{background:#eef4f8}
.summary-card strong{display:block;font-size:1.8rem;color:#003b71}
.summary-card span{display:block}
.summary-card--failed{border-left:.5rem double #8b1e1e}
.summary-card--review{border-left:.5rem dashed #6b4e00}
.summary-card--neutral{border-left:.5rem solid #738596}
.meta{display:grid;grid-template-columns:minmax(8rem,12rem) minmax(0,1fr);gap:.35rem 1rem;margin:.5rem 0}
.meta dt{font-weight:750}
.meta dd{margin:0}
.status,.chip{display:inline-flex;align-items:center;gap:.4rem;min-height:2rem;border:2px solid currentColor;border-radius:.3rem;padding:.15rem .55rem;font-weight:750;background:#fff}
.status--failed{color:#8b1e1e}.status--cantTell{color:#6b4e00}.status--passed{color:#003b71}.status--inapplicable,.status--untested{color:#14212b}
.chip--requirement{color:#fff;background:#003b71;border-color:#003b71}.chip--recommendation{color:#005a9c}.chip--best-practice{color:#14212b;border-color:#738596}.chip--editorial{color:#6b4e00;border-style:dashed}
.chip-row{display:flex;flex-wrap:wrap;gap:.5rem;margin:.5rem 0 1rem}
.page-status{font-weight:750}
.filters-shell{border:1px solid #738596;border-radius:.3rem;background:#eef4f8;padding:1rem}
.filters-grid{display:grid;grid-template-columns:1fr;gap:.75rem}
.filter-field{display:grid;gap:.3rem}
.filter-field label{font-weight:750}
select,button{font:inherit;min-height:44px;border:2px solid #738596;border-radius:.3rem;background:#fff;color:#14212b;padding:.55rem .7rem}
button{cursor:pointer;font-weight:750;color:#003b71;border-color:#003b71}
button:hover{background:#eef4f8}
button:disabled,select:disabled{cursor:not-allowed;opacity:1;color:#738596;border-color:#738596;background:#fff}
.filter-actions{display:flex;flex-wrap:wrap;gap:.75rem;margin-top:1rem}
.filter-status{font-weight:750;margin:.85rem 0 0}
.filters-noscript{margin:.5rem 0;color:#6b4e00}
.report-enhanced .filters-noscript{display:none}
.empty-state{border:3px dashed #6b4e00;border-radius:.3rem;padding:1.5rem;margin:1rem 0;background:#eef4f8}
.occurrence-list,.review-list,.evidence-list,.map-list,.method-grid{display:grid;gap:1rem}
.occurrence-card{border-width:2px;break-inside:avoid}
.occurrence-card[data-display-outcome="failed"]{border-left:.55rem double #8b1e1e}
.occurrence-card[data-display-outcome="cantTell"]{border-left:.55rem dashed #6b4e00}
.occurrence-heading{display:flex;flex-wrap:wrap;justify-content:space-between;gap:.75rem;align-items:flex-start}
.occurrence-heading h3{flex:1 1 28rem}
.decision-strip{display:grid;gap:.35rem;border-left:.3rem solid #738596;background:#eef4f8;padding:.75rem;margin:1rem 0}
.decision-strip p{margin:0}
.observed,.confirm{border-top:1px solid #738596;padding-top:.75rem;margin-top:.75rem}
.normative-map{background:#eef4f8;border-radius:.3rem;padding:.75rem;margin:1rem 0}
.normative-map p{margin:.3rem 0}
.legal-analysis{border:3px double #8b2f00;border-radius:.3rem;padding:1rem;margin-top:1rem;background:#fff}
.legal-analysis h4{color:#8b2f00;margin-top:0}
details{margin-top:1rem;border-top:1px solid #738596;padding-top:.5rem}
summary{cursor:pointer;font-weight:750;color:#003b71;min-height:44px;padding:.55rem .25rem}
code,pre{font-family:ui-monospace,SFMono-Regular,Consolas,monospace;background:#eef4f8;color:#14212b;border:1px solid #738596;border-radius:.3rem}
code{padding:.1rem .25rem}
pre{padding:.75rem;white-space:pre-wrap;overflow-wrap:anywhere;overflow:hidden}
.evidence-definitions{position:absolute;width:0;height:0;overflow:hidden;pointer-events:none}
.evidence-media{display:block;max-width:100%;height:auto;border:1px solid #738596;background:#eef4f8;margin-top:.75rem}
.evidence-spotlight{fill:#000;fill-opacity:.38;stroke:none;pointer-events:none}
.evidence-highlight,.evidence-halo{fill:none;vector-effect:non-scaling-stroke;pointer-events:none}
.evidence-halo{stroke:#fff;stroke-width:5}
.evidence-highlight{stroke-width:2.5}
.evidence-highlight--failed{stroke:#8b1e1e}.evidence-highlight--advisory{stroke:#986000}.evidence-highlight--review{stroke:#6b4e00;stroke-dasharray:14 9}.evidence-highlight--passed{stroke:#003b71}
/* Contorno de localização (revisão guiada e tabela de leitura por Tab): responde "onde está o
   elemento?", não "qual foi o veredito" — por isso não reaproveita os tons acima. */
.evidence-highlight--target{stroke:#b00020}
.marks-crop{display:block;max-width:100%;height:auto;border:1px solid #738596;border-radius:.3rem;background:#eef4f8}
.marks-area-outline{fill:none;stroke:#b00020;stroke-width:3;vector-effect:non-scaling-stroke}
.occurrence-evidence{margin:1rem 0 0}
.page-level-evidence{border:4px double #738596;border-radius:.3rem;padding:.5rem;background:#eef4f8}
.page-level-evidence--failed{border-color:#8b1e1e}.page-level-evidence--review{border-style:dashed;border-color:#6b4e00}.page-level-evidence--passed{border-color:#003b71}
.evidence-scope-banner{border-left-color:#005a9c}
.map-unavailable{border:2px dashed #738596;border-radius:.3rem;padding:1rem;background:#eef4f8}
.map-card,.announcement-map-segment,.announcement-map-legend{min-width:0}
.map-card[data-map-status="complete"]{border-left:.4rem solid #003b71}.map-card[data-map-status="partial"]{border-left:.4rem dashed #6b4e00}.map-card[data-map-status="empty"],.map-card[data-map-status="absent"]{border-left:.4rem double #738596}
.map-state{border-left:.3rem solid #003b71;background:#eef4f8;padding:.75rem}.map-state--partial{border-left-color:#6b4e00}.map-state--empty{border-left-color:#738596}
.map-meta{border-top:1px solid #738596;border-bottom:1px solid #738596;padding:.75rem 0}
.announcement-map-segments{display:grid;gap:1rem;margin-top:1rem}
.announcement-map-segment{margin:0;border:1px solid #738596;border-radius:.3rem;padding:.75rem;background:#eef4f8;break-inside:avoid}
.announcement-map-segment figcaption{margin-top:.6rem;font-size:.92rem}
.map-meta code,.announcement-map-segment figcaption code,.legend-selector code{word-break:break-all}
.announcement-map-legend{display:grid;gap:.65rem;padding-left:2rem}
.announcement-map-legend li{padding:.65rem;border-bottom:1px solid #738596;break-inside:avoid}
.announcement-map-legend li span{display:block}.legend-selector{font-weight:750;margin-bottom:.25rem}
/* Mapa de leitura (1.3.0): a imagem com as caixas à esquerda e, na mesma linha, os códigos daquele
   trecho com o texto que um leitor de tela falaria. Em tela estreita a legenda desce para baixo da
   imagem, sempre no mesmo trecho. */
.reader-map-segment{background:#eef4f8}
.reader-map-columns{display:grid;grid-template-columns:minmax(0,3fr) minmax(0,2fr);gap:.75rem;align-items:start}
.reader-map-image{min-width:0}
.reader-map-image .evidence-media{margin-top:0}
.reader-map-segment-legend{display:grid;gap:.5rem;margin:0;padding-left:0;list-style:none;font-size:.92rem}
.reader-map-segment-legend li{padding:.4rem .5rem;border-left:.25rem solid #8b1e1e;background:#fff;break-inside:avoid}
.reader-map-code{display:inline-block;min-width:2.2em;padding:0 .1em 0 .3em;border-radius:.2rem;background:#8b1e1e;color:#fff;font-weight:750;text-align:center;white-space:pre}
.reader-map-empty{margin:0;font-size:.92rem}
.keyboard-map-card{min-width:0}
.keyboard-map-counts{border-left:.3rem solid #0b4fa8;background:#eef4f8;padding:.6rem;font-weight:700}
.keyboard-map-stops,.keyboard-map-suspects{display:grid;gap:.5rem;padding-left:2rem}
.keyboard-map-stops li{padding:.5rem;border-left:.3rem solid #0b4fa8;break-inside:avoid}
.keyboard-map-suspects li{padding:.5rem;border-left:.3rem dashed #b45309;break-inside:avoid}
.keyboard-map-stops li p,.keyboard-map-suspects li p{margin:.2rem 0 0}
.review-card[data-review-state="answered"]{border-left:.4rem solid #003b71}.review-card[data-review-state="unanswered"]{border-left:.4rem dashed #6b4e00}
.widget-state{font-weight:750}.widget-card[data-widget-state="present"]{border-left:.4rem solid #003b71}.widget-card[data-widget-state="absent"]{border-left:.4rem double #738596}.widget-card[data-widget-state="unknown"]{border-left:.4rem dashed #6b4e00}
.matrix-scroll{overflow-x:auto;border:1px solid #738596;border-radius:.3rem}
.matrix-scroll table{min-width:58rem}
/* A tabela da leitura por Tab tem cinco colunas e a primeira carrega o recorte: sem largura declarada, o
   navegador entrega quase toda a largura à imagem e os títulos das outras colunas quebram no meio da
   palavra ("elemen|to"). O table-layout fixo abaixo cabe igual na tela e na folha A4. */
[data-report-tab-reading] table{table-layout:fixed}
[data-report-tab-reading] th:nth-child(1),[data-report-tab-reading] td:nth-child(1){width:30%}
[data-report-tab-reading] th:nth-child(2),[data-report-tab-reading] td:nth-child(2){width:14%}
[data-report-tab-reading] th:nth-child(3),[data-report-tab-reading] td:nth-child(3){width:14%}
[data-report-tab-reading] th:nth-child(4),[data-report-tab-reading] td:nth-child(4){width:13%}
[data-report-tab-reading] th:nth-child(5),[data-report-tab-reading] td:nth-child(5){width:29%}
[data-report-tab-reading] table td,[data-report-tab-reading] table th{overflow-wrap:anywhere}
table{width:100%;border-collapse:collapse}
th,td{border:1px solid #738596;padding:.55rem;text-align:left;vertical-align:top}
th{background:#eef4f8;color:#14212b}
.evidence-group{border-top:3px solid #005a9c;padding-top:.75rem}
.evidence-relation{font-size:.92rem;color:#14212b}
.method-grid{grid-template-columns:1fr}
.compact-list{margin:.5rem 0;padding-left:1.3rem}
.report-view-document main{padding-top:1rem}
.report-view-document main>h1{font-size:clamp(1.65rem,3vw,2.25rem);margin-bottom:.2rem}
.report-static-identity{margin:.2rem 0 .75rem;overflow-wrap:anywhere}
.report-view-document #report-section-1 h2{margin-top:.75rem}
[data-report-outcome],[data-report-coverage]{margin:.5rem 0;padding:.65rem .75rem;border-left:.35rem solid #003b71;background:#eef4f8;overflow-wrap:anywhere}
[data-report-coverage]{border-left-style:double}
[data-report-metrics].summary-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:.65rem;margin:.75rem 0}
[data-report-metrics] .summary-card{min-width:0;padding:.7rem;border-left:.4rem solid #003b71;overflow-wrap:anywhere}
[data-report-metric="failed"]{border-left-color:#8b1e1e!important}[data-report-metric="alerts"]{border-left-color:#6b4e00!important;border-left-style:dashed!important}[data-report-metric="humanReview"]{border-left-color:#6b4e00!important;border-left-style:double!important}[data-report-metric="passed"]{border-left-color:#236b3b!important}
[data-report-metrics] .summary-card strong{font-size:2.15rem;line-height:1}
.report-view-document .section-nav{display:flex;align-items:center;gap:.6rem;min-width:0;margin:.75rem 0;padding:.25rem .55rem}
.report-view-document .section-nav ul{flex:1 1 auto;margin:0;gap:.15rem .35rem}
.report-view-document .section-nav a{display:inline-flex;align-items:center;min-height:44px;padding:.2rem .4rem;overflow-wrap:anywhere}
[data-report-issue]{min-width:0;margin:1rem 0;padding:1rem;border:1px solid #738596;border-left:.45rem solid #005a9c;border-radius:.45rem;overflow-wrap:anywhere;break-inside:avoid}
[data-report-issue][data-result="failed"]{border-left-color:#8b1e1e}[data-report-issue][data-result="humanReview"]{border-left-color:#6b4e00;border-left-style:dashed}
[data-report-issue-heading]{padding-bottom:.65rem;border-bottom:1px solid #738596}
[data-report-issue-heading] p{display:inline-block;margin:.25rem .5rem 0 0;padding:.2rem .45rem;border:1px solid #738596;border-radius:999px;background:#eef4f8;font-size:.9rem}
.issue-plain-block{margin-top:.75rem;padding:.7rem .8rem;border-left:.3rem solid #738596;background:#f7fafc;overflow-wrap:anywhere}
.issue-plain-block h4{margin-top:0}
[data-report-plain-block="correction"]{border-left-color:#236b3b}[data-report-plain-block="announcement"]{border-left-color:#005a9c}[data-report-plain-block="normative"]{border-left-style:double}[data-report-plain-block="legal"]{border:2px solid #8b2f00;border-left-width:.4rem;background:#fff}
[data-report-evidence-preview]{display:grid;grid-template-columns:minmax(0,1fr);gap:.75rem;min-width:0;margin-top:1rem}
[data-report-evidence-preview]>h4{grid-column:1/-1;margin:0}
[data-report-evidence-preview] figure{min-width:0;margin:0;padding:.65rem;border:1px solid #738596;border-radius:.4rem;background:#eef4f8;break-inside:avoid}
[data-report-evidence-preview] figcaption{margin-top:.45rem;font-size:.9rem}
[data-report-live-action="evidence-only"]{margin:.85rem 0 .35rem;padding:.65rem .75rem;border-left:.3rem solid #6b4e00;background:#eef4f8}
[data-report-consult-evidence]{display:inline-flex;align-items:center;min-height:44px;font-weight:750}
[data-report-technical]{margin-top:.65rem}
[data-report-metrics] button.summary-card{text-align:left;border-radius:.75rem;transition:box-shadow .15s}
[data-report-metrics] [data-report-metric="failed"]{background:#fff4f3;color:#8b1e1e}
[data-report-metrics] [data-report-metric="alerts"],[data-report-metrics] [data-report-metric="humanReview"]{background:#fff9e9;color:#6b4e00}
[data-report-metrics] [data-report-metric="passed"]{background:#eff9f2;color:#236b3b}
[data-report-metrics] [aria-pressed="true"]{outline:3px solid currentColor;outline-offset:2px}
[data-report-metrics] meter{display:block;width:100%;height:.65rem;margin-top:.65rem}
[data-report-metrics] meter::-webkit-meter-bar{background:#e1e7ed;border:0;border-radius:1rem}
[data-report-metrics] meter::-webkit-meter-optimum-value{background:#6b4e00}
[data-report-metric="failed"] meter::-webkit-meter-optimum-value{background:#b42318}
[data-report-metric="passed"] meter::-webkit-meter-optimum-value{background:#237440}
.report-view-document #report-section-3,.report-view-document #report-section-4{display:block;width:100%}
.report-view-document #report-section-3 h2,.report-view-document #report-section-4 h2{font-size:1.1rem;margin-top:1rem;border:0}
@media(max-width:40rem){.report-view-document #report-section-3,.report-view-document #report-section-4{display:block;width:100%}}
@media print{[data-report-metrics]{print-color-adjust:exact}.report-view-document #report-section-3{break-before:page}}
.findings-cta{margin:1rem 0;padding:.8rem 1rem;border:2px solid #003b71;border-radius:.5rem;background:#eef4f8}
.findings-cta h3{margin:0 0 .35rem}
.findings-score{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:.5rem;margin:1rem 0}
.findings-score>div{padding:.6rem .8rem;border:1px solid #738596;border-left:.4rem solid #738596;border-radius:.4rem}
.findings-score dt{font-weight:700}.findings-score dd{margin:0;font-size:1.8rem;font-weight:800}
[data-findings-tone="failed"]{border-left-color:#8b1e1e!important}[data-findings-tone="passed"]{border-left-color:#236b3b!important}[data-findings-tone="pending"]{border-left-color:#6b4e00!important}
[data-findings-item]{margin:1rem 0;padding:.8rem;border:1px solid #738596;border-left:.45rem solid #8b1e1e;border-radius:.45rem;break-inside:avoid;overflow-wrap:anywhere}
[data-findings-item] h4{margin:0 0 .3rem}
.findings-citation{padding:.55rem .7rem;border-left:.3rem solid #003b71;background:#f7fafc;font-family:Georgia,serif}
@media (min-width:48rem){.findings-score{grid-template-columns:repeat(4,minmax(0,1fr))}}
[data-review-history]{margin-block:1rem}
[data-review-history]>ol{padding-left:1.6rem}
[data-review-record]{margin-block:1rem;padding:.8rem;border:1px solid #738596;border-left:.3rem solid #6b4e00;border-radius:.4rem;min-width:0;overflow-wrap:anywhere}
[data-review-answer="conforme"]{border-left-color:#237440}
[data-review-answer="não conforme"]{border-left-color:#b42318}
[data-review-record] dt{font-weight:700;margin-top:.55rem}
[data-review-record] dd{margin:.15rem 0 .5rem;white-space:pre-wrap;overflow-wrap:anywhere}
[data-review-record] a{margin-right:1rem}
.human-review-note{white-space:pre-wrap;overflow-wrap:anywhere}
[data-report-technical] section{min-width:0;margin-top:.65rem;padding:.65rem;border:1px solid #738596;background:#eef4f8;overflow-wrap:anywhere}
.report-view-document [data-report-evidence]{min-width:0;overflow-wrap:anywhere}
.sr-only{position:absolute!important;width:1px!important;height:1px!important;padding:0!important;margin:-1px!important;overflow:hidden!important;clip:rect(0,0,0,0)!important;white-space:nowrap!important;border:0!important}
[data-report-item-group]{min-width:0;margin-block:.75rem;border:1px solid #738596;border-radius:.4rem;padding:.65rem}
[data-report-item-group]>summary,[data-report-issue-details]>summary{min-height:44px;align-content:center;cursor:pointer;font-weight:700;overflow-wrap:anywhere}
.report-footer{margin-top:3rem;font-size:.9rem}
.report-footer p{max-width:72rem;margin:.25rem auto}
@media (min-width:48rem){[data-report-metrics].summary-grid{grid-template-columns:repeat(4,minmax(0,1fr))}[data-report-evidence-preview]{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media (min-width:42rem){.filters-grid{grid-template-columns:repeat(2,minmax(0,1fr))}.scope-grid,.page-grid,.widget-grid{grid-template-columns:repeat(2,minmax(0,1fr))}.summary-grid{grid-template-columns:repeat(3,minmax(0,1fr))}}
@media (min-width:64rem){.filters-grid{grid-template-columns:repeat(4,minmax(0,1fr))}.scope-grid{grid-template-columns:repeat(3,minmax(0,1fr))}.summary-grid{grid-template-columns:repeat(5,minmax(0,1fr))}.page-grid{grid-template-columns:repeat(3,minmax(0,1fr))}.method-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}
@page{size:A4 portrait;margin:18mm 15mm 20mm}
@media print{html{scroll-behavior:auto}.skip-link,.section-nav,.filters-shell,.filter-actions,.empty-state{display:none!important}.report-header,.report-footer{background:#fff;color:#14212b;border-bottom:2px solid #003b71;padding:.5rem 0}.report-footer{border-top:2px solid #003b71;border-bottom:0}.major-section{break-before:page}.scope-card,.summary-card,.page-card,.occurrence-card,.review-card,.widget-card,.evidence-card,.method-card,.announcement-map-segment,.announcement-map-legend li,.keyboard-map-stops li,.keyboard-map-suspects li,details{break-inside:avoid}.occurrence-card[hidden]{display:block!important}details:not([open])>*:not(summary){display:block!important}[data-report-technical]:not([open])>*:not(summary),[data-report-limitations]:not([open])>*:not(summary){display:block!important}.report-view-document .report-header,.report-view-document [data-report-navigation],.report-view-document .filters-noscript{display:none!important}.report-view-document main>h1{display:block!important;margin:.25rem 0}.report-view-document .report-static-identity{display:block!important;margin:.2rem 0 .75rem}.report-view-document [data-report-evidence-preview] figure[data-evidence-kind="element"]{break-inside:avoid}.report-view-document [data-report-evidence-preview] figure[data-evidence-kind="full-page"]{break-inside:auto}.report-view-document [data-report-evidence-preview] figcaption{break-inside:avoid;break-before:avoid}.report-view-document [data-evidence-kind="full-page"]>.evidence-media{display:block;width:100%;max-height:210mm;object-fit:contain;object-position:top center}.report-view-document .reader-map-segment{break-inside:avoid}.report-view-document .reader-map-columns{grid-template-columns:minmax(0,3fr) minmax(0,2fr);gap:.5rem}.report-view-document .reader-map-segment-legend{font-size:8pt}.report-view-document [data-report-issue],.report-view-document [data-report-technical],.report-view-document [data-report-limitations],.report-view-document [data-report-evidence]{break-inside:auto}.report-view-document [data-report-issue-heading],.report-view-document [data-report-evidence]>h4,.report-view-document summary{break-after:avoid}thead{display:table-header-group}thead th{overflow-wrap:normal}a{color:#14212b;text-decoration:none}main{max-width:none;padding:0}.status,.chip{color:#14212b!important;background:#fff!important;border-color:#14212b!important}.matrix-scroll{overflow:visible}.matrix-scroll table{min-width:0;font-size:8.5pt}.matrix-scroll th[scope="row"]{white-space:nowrap}.matrix-scroll td,.matrix-scroll th{overflow-wrap:normal}.report-enhanced .filters-noscript{display:block}.filters-noscript::after{content:" Todos os registros foram incluídos na impressão."}}
@media print{
  [data-review-history],[data-review-record],[data-review-record] dl,[data-review-record] dd{break-inside:auto}
  [data-review-record] dt,[data-review-record] h3{break-after:avoid}
  [data-report-print-controls]{display:none!important}
  .report-view-document[data-print-layout="summary"] #report-section-2,
  .report-view-document[data-print-layout="summary"] #report-section-4,
  .report-view-document[data-print-layout="summary"] #report-section-5,
  .report-view-document[data-print-layout="summary"] #report-section-6,
  .report-view-document[data-print-layout="summary"] [data-report-annex]{display:none!important}
  .report-view-document[data-print-layout="summary"] [data-report-summary-note]{display:block!important;padding:.75rem;border:2px solid #003b71;font-weight:700}
  .report-view-document[data-print-layout="summary"]{font-size:10.5pt;line-height:1.35}
  .report-view-document[data-print-layout="summary"] table{font-size:9pt}
  .report-view-document[data-print-layout="summary"] th,.report-view-document[data-print-layout="summary"] td{padding:.3rem}
  .report-view-document[data-print-layout="summary"] tr{break-inside:avoid}
  .report-view-document[data-print-layout="summary"] th:first-child{white-space:nowrap;width:5.5rem}
  .report-view-document{font-size:10.5pt;line-height:1.35}
  .report-view-document [data-report-item-group]{padding:.3rem;margin-block:.35rem}
  .report-view-document [data-report-item-reference]{display:none}
  .report-view-document .print-checklist-row{padding:.25rem .4rem;border:0;border-inline-start:3px solid #6b4e00;margin:.2rem 0;break-inside:avoid}
  .report-view-document .print-checklist-row h3{font-size:11pt;margin:.15rem 0}
  .report-view-document .print-checklist-row [data-report-issue-heading]{border:0;padding:0;margin:0}
  .report-view-document .print-checklist-row [data-report-issue-heading] p{border:0;padding:0;font-size:9pt;margin:.15rem 0}
  .report-view-document .print-checklist-row>p{margin:.2rem 0}
  .report-view-document details{break-inside:auto}
  .report-view-document [data-report-issue-heading]{break-inside:avoid;break-after:auto}
  .report-view-document .issue-plain-block{padding:.35rem .5rem;margin-top:.4rem}
  .report-view-document p{margin:.4rem 0}
  .report-view-document summary{min-height:0;padding:.3rem .1rem}
  .report-view-document h2{margin:1rem 0 .5rem}
  .report-view-document [data-report-issue-heading] p,.report-view-document figcaption{font-size:10pt}
  /* O recorte da área marcada sai inteiro no papel e o contorno vermelho mantém a cor — o arquivo já
     usa print-color-adjust: exact nas métricas; sem isso a marca sumiria na impressão. */
  .marks-crop{break-inside:avoid;print-color-adjust:exact}
  .marks-area-outline{stroke:#b00020;print-color-adjust:exact}
}
@media (max-width:42rem){main{padding:1rem}.meta{grid-template-columns:1fr}.meta dd{margin-bottom:.5rem}.report-header__inner{align-items:flex-start;flex-direction:column}.filter-actions{display:grid}.filter-actions button{width:100%}.occurrence-heading{display:block}}
@media (prefers-reduced-motion:reduce){html{scroll-behavior:auto}}
@media (forced-colors:active){*{forced-color-adjust:auto}.status,.chip,.scope-card,.summary-card,.page-card,.occurrence-card,.review-card,.widget-card,.evidence-card,.map-card,.method-card,.filters-shell,.legal-analysis,.page-level-evidence,[data-report-issue],[data-report-evidence-preview] figure,[data-report-technical] section,.marks-crop{border-color:CanvasText}.occurrence-card[data-display-outcome="failed"]{border-left-style:double}.occurrence-card[data-display-outcome="cantTell"],[data-report-issue][data-result="humanReview"]{border-left-style:dashed}.evidence-spotlight{fill:none}.evidence-highlight,.evidence-halo,.marks-area-outline{stroke:CanvasText}a:focus-visible,button:focus-visible,select:focus-visible,summary:focus-visible,[tabindex]:focus-visible{outline-color:Highlight;box-shadow:none}}
@media (max-width:40rem){.reader-map-columns{grid-template-columns:minmax(0,1fr)}}
`;

export const LEGACY_REPORT_CSS_CSP_HASH = 'sha256-wfXBGadBA33ZS1nO6SNTo2vDSm+VTSZnWNa80Dp1b3U=';
