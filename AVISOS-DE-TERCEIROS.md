# Avisos de terceiros

A Audita Acessibilidade é distribuída sob a [licença MIT](LICENSE). Este documento lista o material de terceiros
incluído no repositório ou no pacote, e as normas e leis que o projeto apenas cita.

## axe-core

| Campo | Valor |
| --- | --- |
| Componente | axe-core, motor de testes de acessibilidade |
| Versão | 4.13.0 |
| Titular | Deque Systems, Inc. (“Copyright (c) 2015 - 2026 Deque Systems, Inc.”, no cabeçalho do arquivo) |
| Licença | Mozilla Public License 2.0 (MPL-2.0) |
| Origem | Pacote `axe-core@4.13.0` do npm (projeto em <https://github.com/dequelabs/axe-core>) |
| Onde está | `vendor/axe/axe.js`, `vendor/axe/LICENSE` e `vendor/axe/LICENSE-3RD-PARTY.txt`; os três vão no pacote da extensão |

**Textos de licença.**

- `vendor/axe/LICENSE`: texto integral da MPL-2.0, igual ao do pacote oficial.
- `vendor/axe/LICENSE-3RD-PARTY.txt`: avisos dos componentes que o próprio axe-core incorpora, sob licenças MIT e
  ISC (por exemplo colorjs.io, core-js-pure, css-selector-parser, doT.js, emoji-regex, memoizee e outros listados
  no arquivo). Igual ao do pacote oficial.
- O início de `vendor/axe/axe.js` mantém o aviso de copyright e de licença da Deque.

**Modificação.** O arquivo `vendor/axe/axe.js` não é idêntico ao oficial. `scripts/vendor-axe.mjs` troca um único
módulo interno (o polyfill de `Object.create` do core-js para Internet Explorer 8) pelo `Object.create` nativo e
acrescenta, logo depois do aviso da Deque, um comentário que descreve a mudança. O motivo foi uma recusa da Chrome
Web Store, que tratou esse trecho como código ofuscado. Referências para conferir:

| Arquivo | SHA-256 |
| --- | --- |
| `axe.js` oficial (`node_modules/axe-core/axe.js`) | `138a93a4ce7b7c6c08ed84144e45dcd8cc36d2d4ff8ed673619faf0406906d88` |
| `vendor/axe/axe.js` modificado | `12af8a1c94f7b47e5ad0cbec570cd7a3428d6ca31fa2a87277bd99e5c5654060` |
| Pacote `axe-core-4.13.0.tgz` do npm | `096912f6e77b4b695fc9304b7be65091db42d98de054da674ae222a11cb33f70` |

`node scripts/vendor-axe.mjs --check` confere que o arquivo modificado é reproduzível a partir do oficial.

**O que a MPL-2.0 pede de quem redistribui.** Resumo para orientação; o texto que vale é o de
`vendor/axe/LICENSE`.

- **Manter os avisos.** Não retire nem altere os avisos de licença e de copyright dos arquivos cobertos
  (seção 3.4).
- **Mesma licença e código-fonte disponível.** Os arquivos cobertos, inclusive com modificações, continuam sob a
  MPL-2.0, e quem recebe precisa ser informado disso e de como obter uma cópia da licença (seção 3.1). Em
  distribuição em forma executável, o código-fonte também precisa estar disponível (seção 3.2). O pacote leva o
  `axe.js` legível, não minificado, junto com `LICENSE`; o arquivo e o script da modificação estão neste
  repositório público.
- **Obra maior.** A MPL-2.0 vale por arquivo. O restante da extensão pode seguir sob a licença MIT (seção 3.3).
- **Marcas.** A licença não dá direito de usar nomes ou marcas da Deque (seção 2.3).

## Normas e referências técnicas

O projeto cita normas para classificar os resultados. Nenhuma delas é reproduzida.

### ABNT NBR 17225:2025

Norma da Associação Brasileira de Normas Técnicas (ABNT). O texto da norma **não** acompanha o projeto e deve ser
adquirido da ABNT por quem for manter o catálogo.

O que está no código:

- `src/core/normative/nbr17225.js` (vai no pacote): para cada um dos 146 itens da Seção 5, o número, o título curto
  do item, a classificação (requisito ou recomendação) e os critérios WCAG com o nível impresso. O modo de
  avaliação, as regras, os motivos de revisão humana e as notas sobre divergências impressas são texto do projeto.
- `test/normative/nbr17225-fidelity-fixture.js` (não vai no pacote): transcrição de conferência com número,
  classificação, página impressa, título curto e pares “critério + nível” de cada item.
- `src/core/normative/source-ledger.js`: o nome e o SHA-256 de uma cópia local do PDF, usada só para conferência. O
  PDF não é versionado (`/*.pdf` no `.gitignore`).

As explicações em linguagem simples, as perguntas da revisão guiada e as orientações de correção foram escritas
pelo projeto.

### WCAG 2.2 (W3C)

Web Content Accessibility Guidelines 2.2, recomendação do World Wide Web Consortium (W3C),
<https://www.w3.org/TR/WCAG22/>.

O que está no código: `src/core/normative/wcag22.js` guarda o número e o nível de conformidade (A, AA ou AAA) dos
critérios de sucesso. Os relatórios citam o número do critério. Não há trechos do texto da WCAG.

### Section 508 (Estados Unidos)

Revised 508 Standards (2017), do U.S. Access Board, que incorporam a WCAG 2.0 níveis A e AA.

O que está no código: `src/core/normative/section508.js` guarda a lista de critérios WCAG 2.0 A/AA incorporados, o
título das duas fontes (U.S. Access Board e Section 508.gov) e o aviso de que a correspondência é técnica e
potencial, sem determinar conformidade. Os endereços das fontes estão em `src/core/normative/source-ledger.js`. Não
há trechos do texto das normas.

### Legislação brasileira citada

O texto para citação e o método do relatório citam, por número de artigo, a Lei nº 8.078/1990 (Código de Defesa
do Consumidor) e o Decreto nº 2.181/1997 (`src/core/legal/consumer-basis.js`), com links para o texto publicado
pela Câmara dos Deputados. Nenhum trecho dos atos é reproduzido além da identificação dos dispositivos.

## Outros materiais

Busca feita no repositório em busca de fontes, ícones, imagens e dados de terceiros:

| Material | Situação |
| --- | --- |
| Fontes | Nenhuma fonte embutida. Páginas e relatórios usam as fontes do sistema (`system-ui`, Arial e similares) |
| Ícones da extensão | Feitos pelo projeto: `assets/icons/icon-source.svg` e PNGs derivados |
| Ícones do relatório | ✕ e ✓ desenhados pelo projeto em SVG (`src/core/report/glyph-icons.js`) |
| Imagens da loja | `store-assets/promo-small.svg` e PNGs feitos pelo projeto; capturas da própria extensão |
| Página de demonstração | `store-assets/demo/vila-aurora.html`: portal fictício, no domínio reservado `vila-aurora.example` |
| Páginas e imagens de teste | `fixtures/` e `test/e2e/fixtures/`: conteúdo fictício criado para os testes |
| Nomes de produtos | `src/core/detection/accessibility-widgets.js` cita VLibras e Hand Talk só para detectar esses widgets na página auditada |
| Código de conduta | [`CODE_OF_CONDUCT.md`](CODE_OF_CONDUCT.md) adota o Contributor Covenant 2.1, distribuído sob CC BY 4.0, com link para o texto integral |
| Selos do README | Imagens servidas por shields.io, só no README; não fazem parte da extensão |

Ferramentas usadas apenas no desenvolvimento, como o Chrome for Testing, não são distribuídas com o projeto.
