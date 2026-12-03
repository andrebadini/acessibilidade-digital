## O que muda

<!-- Descreva a mudança em linguagem simples. Se houver issue relacionada, use "Corrige #123". -->

## Por quê

## Como foi testado

- [ ] Rodei os testes da área afetada (`node --test test/<área>/*.test.js`)
- [ ] `AUDITA_VERIFY_SKIP_TESTS=1 npm run verify` passou
- [ ] Rodei os E2E afetados no Chrome for Testing 152.0.7977.64 (`AUDITA_E2E_CHROME`), se a mudança toca a coleta, o painel, o relatório ou a exportação
- [ ] Testei no Chrome com **Carregar sem compactação**
- [ ] Mudança visual: incluí captura de antes e depois

## Checklist

- [ ] Nenhuma chamada de rede, telemetria, dependência nova ou recurso remoto foi adicionado
- [ ] Páginas da extensão sem `<script>` ou `<style>` inline, sem `style=""` e sem `innerHTML`
- [ ] Textos novos em português, em linguagem simples, e telas acessíveis (AA) nos temas claro e escuro
- [ ] Regras novas ou alteradas citam o item da ABNT NBR 17225 e o critério WCAG
- [ ] Documentação em `docs/` atualizada, se mudou um rótulo ou um comportamento descrito nela
