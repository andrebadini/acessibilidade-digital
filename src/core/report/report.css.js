// Folha do relatório ENTREGUE (HTML e PDF). Autocontida e sempre clara: repete os valores do tema claro
// de `src/ui/tokens.css` (linguagem visual 1.2.0). Sem `url()`, sem recurso remoto e sem `style=""`: a
// CSP do arquivo autoriza só o hash exato deste texto (`REPORT_CSS_CSP_HASH`).
export const REPORT_CSS = `
:root{color-scheme:light;--ink:#0f1b2d;--ink-2:#42526a;--surface:#fff;--canvas:#f4f6f9;--sunken:#eef1f5;--brand:#0b3a6f;--brand-deep:#072a52;--action:#0a5fb4;--action-hover:#084c91;--on-action:#fff;--line:#d5dde6;--line-strong:#6b7c8f;--fail:#a3261f;--fail-bg:#fdeeec;--warn:#7a5200;--warn-bg:#fff6df;--ok:#17663a;--ok-bg:#e8f5ec;--info:#0a5fb4;--info-bg:#eaf2fb;--neutral:#42526a;--neutral-bg:#eef1f5;--impact-critical:#7f1d1d;--impact-serious:#a3261f;--impact-moderate:#7a5200;--impact-minor:#42526a;--focus:#8b2f00;--radius-s:6px;--radius-m:10px;--radius-l:14px;--shadow-1:0 1px 2px rgb(15 27 45 / .06),0 4px 12px rgb(15 27 45 / .06);font-family:system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;font-size:16px;line-height:1.5;color:var(--ink);background:var(--canvas)}
*{box-sizing:border-box}
html{scroll-behavior:smooth}
body{margin:0;background:var(--canvas);color:var(--ink)}
/* lean:start — bloco repetido em src/review/review.css (o teste confere) */
a{color:var(--action);text-decoration-thickness:.08em;text-underline-offset:.15em}
a:hover{color:var(--action-hover)}
a:focus-visible,button:focus-visible,summary:focus-visible,[tabindex]:focus-visible{outline:3px solid var(--focus);outline-offset:2px;border-radius:2px}
p,li,dd,dt,th,td,figcaption{overflow-wrap:anywhere}
h1,h2,h3,h4{color:var(--ink);line-height:1.25;margin:0;font-weight:700}
h3{font-size:18px;margin:24px 0 12px}
h4{font-size:16px}
code{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:13px}
.skip-link{position:absolute;left:12px;top:-80px;z-index:10;min-height:44px;padding:10px 14px;background:var(--surface);color:var(--brand);border:2px solid var(--brand);border-radius:var(--radius-s)}
.skip-link:focus{top:12px}
main.report{max-width:1040px;margin:0 auto;padding:24px 16px 48px;display:grid;gap:20px}
.muted{color:var(--ink-2);font-size:14px}
.notice{margin:12px 0;padding:12px 16px;border-left:4px solid var(--warn);background:var(--warn-bg);border-radius:var(--radius-s)}
.report-head{background:var(--brand-deep);color:#fff;border-radius:var(--radius-l);padding:24px 28px;box-shadow:var(--shadow-1)}
.report-head__brand{margin:0;font-size:13px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;opacity:.9}
.report-head__title{margin:4px 0 16px;font-size:28px;font-weight:700;color:#fff}
.report-head__facts{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,200px),1fr));gap:12px 24px;margin:0}
.report-head__facts .fact{min-width:0}
.report-head__facts dt{font-size:12px;font-weight:600;text-transform:uppercase;letter-spacing:.04em;opacity:.85}
.report-head__facts dd{margin:2px 0 0;font-size:15px;font-weight:600;overflow-wrap:anywhere}
.report-head__disclaimer{margin:16px 0 0;padding-top:12px;border-top:1px solid rgb(255 255 255 / .35);font-size:14px}
.section-nav{position:sticky;top:0;z-index:5;background:var(--surface);border:1px solid var(--line);border-radius:var(--radius-m);padding:4px 8px;box-shadow:var(--shadow-1)}
.section-nav ul{display:flex;flex-wrap:wrap;gap:0 4px;margin:0;padding:0;list-style:none}
.section-nav a{display:inline-flex;align-items:center;min-height:44px;padding:0 10px;border-radius:var(--radius-s);font-weight:600;font-size:14px;text-decoration:none}
.section-nav a:hover{background:var(--sunken)}
.report-section{background:var(--surface);border:1px solid var(--line);border-radius:var(--radius-l);padding:24px 28px;box-shadow:var(--shadow-1);min-width:0}
.report-section>h2{font-size:22px;padding-bottom:12px;margin-bottom:16px;border-bottom:2px solid var(--brand)}
.section-lead{margin:0 0 12px;color:var(--ink-2)}
.kpi-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px}
.kpi{position:relative;display:grid;grid-template-columns:auto 1fr;grid-template-areas:"icon value" "label label" "detail detail";align-items:center;gap:4px 10px;padding:16px;border:1px solid var(--line);border-top:4px solid var(--neutral);border-radius:var(--radius-m);background:var(--surface);min-width:0}
.kpi__icon{grid-area:icon;display:inline-grid;place-items:center;width:32px;height:32px;border-radius:50%;font-weight:700;font-size:16px;line-height:1;border:2px solid currentColor}
.kpi__value{grid-area:value;font-size:28px;line-height:1;font-variant-numeric:tabular-nums}
.kpi__label{grid-area:label;font-weight:700;font-size:14px}
.kpi__detail{grid-area:detail;font-size:13px;color:var(--ink-2);font-variant-numeric:tabular-nums}
.kpi--failed{border-top-color:var(--fail)}.kpi--failed .kpi__icon{color:var(--fail);background:var(--fail-bg)}
.kpi--alerts{border-top-color:var(--warn)}.kpi--alerts .kpi__icon{color:var(--warn);background:var(--warn-bg)}
.kpi--humanReview{border-top-color:var(--info)}.kpi--humanReview .kpi__icon{color:var(--info);background:var(--info-bg)}
.kpi--passed{border-top-color:var(--ok)}.kpi--passed .kpi__icon{color:var(--ok);background:var(--ok-bg)}
.summary-charts{display:grid;grid-template-columns:minmax(0,3fr) minmax(0,2fr);gap:24px;margin-top:8px}
.summary-charts h3{font-size:16px;margin:16px 0 10px}
.segmented-bar{display:block;width:100%;height:28px;border-radius:var(--radius-s);overflow:hidden;background:var(--sunken)}
.bar-segment--failed{fill:var(--fail)}.bar-segment--passed{fill:var(--ok)}.bar-segment--inapplicable{fill:var(--line-strong)}.bar-segment--pending{fill:var(--info)}
.bar-legend{display:flex;flex-wrap:wrap;gap:8px 20px;margin:10px 0 0;padding:0;list-style:none;font-size:14px}
.bar-legend__item{display:inline-flex;align-items:center;gap:6px}
.bar-legend__key{display:inline-grid;place-items:center;width:20px;height:20px;border-radius:4px;color:var(--surface);font-size:12px;font-weight:700}
.bar-legend__item--failed .bar-legend__key{background:var(--fail)}.bar-legend__item--passed .bar-legend__key{background:var(--ok)}.bar-legend__item--inapplicable .bar-legend__key{background:var(--neutral)}.bar-legend__item--pending .bar-legend__key{background:var(--info)}
.bar-legend__value{font-variant-numeric:tabular-nums}
.impact-bars{margin:0;padding:0;list-style:none;display:grid;gap:8px}
.impact-bars__row{display:grid;grid-template-columns:80px 1fr 40px;align-items:center;gap:8px;font-size:14px}
.impact-bars__bar{display:block;width:100%;height:12px}
.impact-bars__track{fill:var(--sunken)}
.impact-bars__fill--critical{fill:var(--impact-critical)}.impact-bars__fill--serious{fill:var(--impact-serious)}.impact-bars__fill--moderate{fill:var(--impact-moderate)}.impact-bars__fill--minor{fill:var(--impact-minor)}
.impact-bars__value{text-align:right;font-variant-numeric:tabular-nums}
.chart-note{margin:8px 0 0;font-size:13px;color:var(--ink-2)}
.coverage-line{margin:16px 0 0;padding:10px 14px;background:var(--sunken);border-radius:var(--radius-s);font-size:14px}
.limitations h3{font-size:16px;margin:16px 0 6px}
.limitations ul{margin:0;padding-left:20px;font-size:14px;color:var(--ink-2)}
.pill-row{display:flex;flex-wrap:wrap;gap:6px;margin:8px 0;align-items:center}
.pill,.impact{display:inline-flex;align-items:center;gap:4px;min-height:24px;padding:2px 10px;border-radius:999px;font-size:13px;font-weight:600;border:1px solid var(--line);background:var(--sunken);color:var(--ink);white-space:nowrap}
.pill__icon{font-weight:700}
.glyph{display:inline-block;width:1em;height:1em;vertical-align:-.125em}
.kpi__icon .glyph,.bar-legend__key .glyph{display:block;width:.9em;height:.9em}
.pill--failed{color:var(--fail);background:var(--fail-bg);border-color:var(--fail)}
.pill--alerts{color:var(--warn);background:var(--warn-bg);border-color:var(--warn)}
.pill--humanReview{color:var(--info);background:var(--info-bg);border-color:var(--info)}
.pill--passed{color:var(--ok);background:var(--ok-bg);border-color:var(--ok)}
.impact{background:var(--surface)}
.impact--critical{color:var(--impact-critical);border-color:var(--impact-critical)}.impact--serious{color:var(--impact-serious);border-color:var(--impact-serious)}.impact--moderate{color:var(--impact-moderate);border-color:var(--impact-moderate)}.impact--minor{color:var(--impact-minor);border-color:var(--impact-minor)}
.priority-list{margin:0;padding:0;list-style:none;display:grid;gap:10px}
.priority{position:relative;padding:12px 16px 12px 56px;border:1px solid var(--line);border-radius:var(--radius-m);background:var(--surface)}
.priority__rank{position:absolute;left:14px;top:12px;display:grid;place-items:center;width:30px;height:30px;border-radius:50%;background:var(--brand);color:var(--surface);font-weight:700;font-size:14px}
.priority__head{display:flex;flex-wrap:wrap;align-items:center;gap:6px 12px}
.priority__title{font-weight:700;font-size:16px;color:var(--ink)}
.priority__head .pill-row{margin:0}
.priority__fix{margin:6px 0 0;color:var(--ink-2);font-size:14px}
.card-stack{display:grid;gap:16px}
.card-stack--compact{grid-template-columns:repeat(auto-fill,minmax(min(100%,400px),1fr));gap:12px}
.finding-card,.suspect-card{border:1px solid var(--line);border-left:5px solid var(--fail);border-radius:var(--radius-m);padding:16px 20px;background:var(--surface);min-width:0}
.finding-card--alerts{border-left-color:var(--warn)}
.suspect-card{border-left-color:var(--info);padding:12px 16px}
.finding-card__title,.suspect-card__title{font-size:17px}
.finding-card__item{display:inline-block;margin-right:4px;color:var(--ink-2);font-variant-numeric:tabular-nums}
.finding-card__facts{display:grid;gap:8px;margin:8px 0 12px}
.finding-fact{display:grid;grid-template-columns:170px minmax(0,1fr);gap:12px}
.finding-fact dt{font-weight:700;font-size:14px;color:var(--ink-2)}
.finding-fact dd{margin:0}
.suspect-card p{margin:6px 0;font-size:15px}
.examples{margin:8px 0 0}
.example-list{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,220px),1fr));gap:12px;margin:0;padding:0;list-style:none}
.example{min-width:0;display:flex;flex-direction:column;gap:6px}
.example__figure{margin:0;padding:8px;border:1px solid var(--line);border-radius:var(--radius-s);background:var(--sunken);flex:1 1 auto}
.example__figure .evidence-media{display:block;width:100%;height:auto;max-height:180px;background:#fff;border:1px solid var(--line);border-radius:4px}
.example__figure figcaption{margin-top:6px;font-size:13px;display:grid;gap:2px}
.example__label{font-weight:600}
.example__selector{display:block;padding:0;background:none;white-space:normal;color:var(--ink-2);font-size:12px;overflow-wrap:anywhere}
.example__noimage{margin:0;font-size:13px;color:var(--ink-2)}
.suspect-card .example-list{grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}
.suspect-card .example__figure .evidence-media{max-height:96px}
.suspect-card .example__figure figcaption{font-size:12px}
.highlight-control .button{font-size:13px;padding:4px 8px}
.examples__more{margin:8px 0 0;font-size:14px;color:var(--ink-2)}
.citation{margin-top:14px;padding:12px 14px;background:var(--sunken);border-left:4px solid var(--brand);border-radius:var(--radius-s)}
.citation__title{margin:0 0 4px;font-weight:700;font-size:13px;text-transform:uppercase;letter-spacing:.04em;color:var(--ink-2)}
.citation__text{margin:0 0 8px;font-family:Georgia,"Times New Roman",serif;font-size:15px}
.positive-list{margin:0;padding:0;list-style:none;columns:2 280px;column-gap:24px}
.positive-list li{break-inside:avoid;padding:3px 0}
.positive-list__icon{color:var(--ok);font-weight:700}
.positive-list__also{color:var(--ink-2);font-size:14px}
.button{font:inherit;display:inline-flex;align-items:center;justify-content:center;min-height:44px;padding:8px 16px;border-radius:var(--radius-s);border:1px solid var(--line-strong);background:var(--surface);color:var(--brand);font-weight:600;cursor:pointer;transition:background-color 150ms,border-color 150ms}
.button:hover{background:var(--sunken)}
.button--primary{background:var(--action);border-color:var(--action);color:var(--on-action)}
.button--primary:hover{background:var(--action-hover);border-color:var(--action-hover);color:var(--on-action)}
.button:disabled{cursor:not-allowed;color:var(--ink-2);background:var(--sunken)}
.review-status{margin:0 0 12px}
.table-scroll{overflow-x:auto;max-width:100%}
table{width:100%;border-collapse:collapse;font-size:14px}
caption{text-align:left;font-weight:700;padding:0 0 8px;font-size:15px}
th,td{padding:8px 10px;border-bottom:1px solid var(--line);text-align:left;vertical-align:top}
thead th{background:var(--sunken);font-size:13px;color:var(--ink-2);border-bottom:2px solid var(--line-strong)}
td.num,th.num,.num{text-align:right;font-variant-numeric:tabular-nums}
.num--failed{color:var(--fail);font-weight:700}
.total-row th,.total-row td{font-weight:700;border-top:2px solid var(--line-strong)}
.num--zero{color:var(--ink-2)}
.answer{font-weight:700}
.answer--não-conforme{color:var(--fail)}.answer--conforme{color:var(--ok)}
.answer__note{display:block;font-size:13px;color:var(--ink-2);font-weight:400}
.review-thumb-figure{margin:0;display:grid;gap:4px;font-size:13px}
.review-table td:first-child,.review-table th:first-child{white-space:nowrap}
.review-thumb{display:block;max-width:180px;height:auto;border:1px solid var(--line);border-radius:4px;background:#fff}
.tab-finding{margin:12px 0 0;padding:12px 14px;border-left:4px solid var(--fail);background:var(--fail-bg);border-radius:var(--radius-s)}
.map-card{margin-top:8px;padding:16px 0;border-top:1px solid var(--line)}
.map-card:first-of-type{border-top:0;padding-top:0}
.map-card h3{margin:0 0 6px}
.map-card__counts{margin:0 0 6px;font-weight:600}
.map-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,260px),1fr));gap:12px;margin:12px 0}
.map-figure{margin:0;padding:6px;border:1px solid var(--line);border-radius:var(--radius-s);background:var(--sunken)}
.map-figure__image{display:block;width:100%;height:auto;background:#fff}
.map-figure figcaption{font-size:12px;color:var(--ink-2);margin-top:4px}
.map-problems h4{margin:12px 0 6px}
.compact-list{margin:0;padding-left:20px;font-size:14px;columns:2 320px;column-gap:24px}
.compact-list li{break-inside:avoid;padding:2px 0}
.reader-map-code{font-weight:700;color:var(--fail)}
.more{margin-top:12px;border:1px solid var(--line);border-radius:var(--radius-s);background:var(--surface)}
.more>summary{min-height:44px;display:flex;align-items:center;padding:0 14px;cursor:pointer;font-weight:600;color:var(--brand)}
.more>:not(summary){margin:0 14px 14px}
.more>.table-scroll{margin:0 14px 14px}
.matrix-failed{margin-top:16px}
.matrix-pending h3{margin-top:20px}
.columns-list{margin:0;padding:0;list-style:none;columns:2 300px;column-gap:24px;font-size:13px}
.columns-list li{break-inside:avoid;padding:2px 0}
.columns-list__id{display:inline-block;min-width:3.6em;font-weight:700;font-variant-numeric:tabular-nums}
.method-caveats{padding-left:20px;font-size:14px;color:var(--ink-2)}
.sources{padding-left:20px;font-size:14px}
.report-footer{max-width:1040px;margin:0 auto;padding:0 16px 32px;color:var(--ink-2);font-size:13px}
.evidence-definitions{position:absolute;width:0;height:0;overflow:hidden;pointer-events:none}
.evidence-media{max-width:100%;height:auto}
.evidence-spotlight{fill:#000;fill-opacity:.38;stroke:none;pointer-events:none}
.evidence-highlight,.evidence-halo{fill:none;vector-effect:non-scaling-stroke;pointer-events:none}
.evidence-halo{stroke:#fff;stroke-width:5}
.evidence-highlight{stroke-width:2.5}
.evidence-highlight--failed{stroke:#a3261f}.evidence-highlight--advisory{stroke:#986000}.evidence-highlight--review{stroke:#0a5fb4;stroke-dasharray:14 9}.evidence-highlight--passed{stroke:#0b3a6f}.evidence-highlight--target{stroke:#b00020}
.marks-crop{display:block;max-width:100%;height:auto;border:1px solid var(--line);border-radius:4px}
.marks-area-outline{fill:none;stroke:#b00020;stroke-width:3;vector-effect:non-scaling-stroke}
.section-nav,.report-header,.report-footer{print-color-adjust:exact}
.occurrence-card,.evidence-card,.scope-card,.page-card,.map-card,.method-card,.summary-card{border:1px solid var(--line);border-radius:var(--radius-m);padding:16px;margin:12px 0;background:var(--surface)}
.meta{display:grid;grid-template-columns:minmax(8rem,12rem) minmax(0,1fr);gap:4px 16px}
.meta dd{margin:0}
@media (max-width:760px){.kpi-grid{grid-template-columns:repeat(2,minmax(0,1fr))}.summary-charts{grid-template-columns:1fr}.finding-fact{grid-template-columns:1fr;gap:2px}.report-section{padding:20px 16px}.report-head{padding:20px 16px}}
@media (max-width:420px){.kpi-grid{grid-template-columns:1fr}}
@media (prefers-reduced-motion:reduce){html{scroll-behavior:auto}*{transition:none!important}}
@media (forced-colors:active){.kpi,.finding-card,.suspect-card,.pill,.impact,.report-section{border-color:CanvasText}.bar-legend__key{border:1px solid CanvasText}.evidence-spotlight{fill:none}.evidence-highlight,.evidence-halo,.marks-area-outline{stroke:CanvasText}}
/* lean:end */
@page{size:A4 portrait;margin:14mm 13mm 16mm}
@media print{
:root{font-size:10pt;background:#fff}
body{background:#fff;font-size:10pt;line-height:1.4;print-color-adjust:exact;-webkit-print-color-adjust:exact}
.skip-link,.section-nav,.screen-only,[data-screen-only],.button,.highlight-control{display:none!important}
main.report{max-width:none;padding:0;gap:0;display:block}
a{color:var(--ink);text-decoration:none}
.report-head{border-radius:8px;padding:14px 18px;box-shadow:none;margin-bottom:10px}
.report-head__title{font-size:20pt;margin:2px 0 10px}
.report-head__facts{grid-template-columns:repeat(4,minmax(0,1fr));gap:6px 14px}
.report-head__facts dd{font-size:9.5pt}
.report-head__disclaimer{margin-top:10px;padding-top:8px;font-size:9pt}
.report-section{box-shadow:none;border:0;border-radius:0;padding:0;margin:0 0 14px;background:#fff}
.report-section>h2{font-size:15pt;padding-bottom:5px;margin:0 0 10px;break-after:avoid}
h3{font-size:11.5pt;margin:12px 0 6px;break-after:avoid}
h4{break-after:avoid}
.kpi-grid{grid-template-columns:repeat(4,minmax(0,1fr));gap:8px}
.kpi{padding:10px}
.kpi__value{font-size:20pt}
.summary-charts{grid-template-columns:minmax(0,3fr) minmax(0,2fr);gap:16px}
.summary-charts h3{margin:10px 0 6px}
.coverage-line{margin-top:10px;padding:6px 10px;font-size:9pt}
.limitations h3{margin-top:10px}
.limitations ul,.chart-note,.muted{font-size:9pt}
.priority{padding:8px 12px 8px 44px;break-inside:avoid}
.priority__rank{left:10px;top:8px;width:24px;height:24px;font-size:9pt}
.priority__title{font-size:10.5pt}
.priority__fix{font-size:9.5pt}
.card-stack{gap:10px}
.finding-card{padding:10px 14px;break-inside:avoid}
.example-list{break-inside:avoid}
.finding-card__title,.finding-card .pill-row,.finding-card__facts{break-inside:avoid;break-after:avoid}
.finding-card .examples{break-after:avoid}
.finding-card__facts dd,.citation__text{orphans:3;widows:3}
.suspect-card{padding:8px 12px;break-inside:avoid}
.suspect-card p{font-size:9.5pt;margin:3px 0}
.finding-card__title,.suspect-card__title{font-size:11pt}
.finding-fact{grid-template-columns:120px minmax(0,1fr);gap:8px}
.finding-fact dt{font-size:9pt}
.finding-fact dd{font-size:9.5pt}
.pill,.impact{font-size:8.5pt;min-height:0;padding:1px 7px}
.example-list{grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}
.example{break-inside:avoid}
.example__figure{padding:5px}
.example__figure .evidence-media{max-height:30mm}
.example__figure figcaption{font-size:8.5pt}
.example__selector{font-size:7.5pt}
.citation{padding:8px 10px;margin-top:8px;break-inside:avoid;break-before:avoid}
.citation__text{font-size:9.5pt}
.positive-list{columns:2;font-size:9.5pt}
table{font-size:9pt}
th,td{padding:4px 6px}
thead{display:table-header-group}
.matrix-summary td,.matrix-summary tbody th,.matrix-failed td,.matrix-failed tbody th,.columns-list li{overflow-wrap:normal}
thead th{overflow-wrap:normal}
tr{break-inside:avoid}
.table-scroll{overflow:visible}
.review-thumb{max-width:40mm}
.map-card{break-inside:auto;padding:8px 0}
.map-grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin:6px 0}
.map-figure{break-inside:avoid;padding:4px}
.map-card>h3,.map-card__counts,.map-card>.muted{break-after:avoid}
.map-figure__image{max-height:104mm;width:auto;max-width:100%;margin:0 auto}
.matrix-summary{break-inside:avoid}
.matrix-failed{break-inside:avoid}
.marks-area-outline{stroke:#b00020;print-color-adjust:exact}
.card-stack--compact{grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
.map-figure figcaption{font-size:8pt}
.compact-list{font-size:8.5pt;columns:2}
.columns-list{font-size:8.5pt;columns:3}
.matrix-summary td,.matrix-summary th{padding:3px 6px}
.report-footer{padding:8px 0 0;font-size:8pt}
}
`;

// Atualizado sempre que a folha muda (veja `scripts/report-css-hash.mjs`).
export const REPORT_CSS_CSP_HASH = 'sha256-/x6/5UQ7a5eZc8wA65UAd5csdpxWq2qAlffuR/hKIsM=';
