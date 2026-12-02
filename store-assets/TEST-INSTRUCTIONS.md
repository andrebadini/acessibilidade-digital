# Instruções de teste — Audita Acessibilidade 1.2.0

## Acesso

A extensão não exige conta, login, credencial, assinatura ou serviço externo.

## Instalação

1. Na primeira instalação, descompacte `audita-acessibilidade-1.2.0.zip` em uma pasta própria. Para atualizar, exporte o que deseja guardar, substitua os arquivos na mesma pasta da instalação anterior e use **Recarregar**; não remova a extensão, pois isso pode apagar dados locais. Na instalação pela loja, esse procedimento manual não é necessário.
2. Abra `chrome://extensions` no Chrome.
3. Ative **Modo do desenvolvedor**.
4. Selecione **Carregar sem compactação** e escolha a pasta descompactada, que contém `manifest.json`.
5. Fixe o ícone “Audita Acessibilidade” na barra, se desejar.

## Percurso principal

1. Abra uma página HTTP ou HTTPS que possa ser auditada.
2. Clique no ícone da extensão. Confirme que o painel lateral abre sem popup e permanece ao lado da página.
3. Na tela inicial, escolha **Evidência completa**, **Somente elementos** ou **Sem imagens** (três cartões).
4. Selecione **Auditar a página atual**. Confira o progresso por etapa: a etapa atual deve ficar indicada e cada etapa terminada deve receber uma confirmação verde antes do resultado.
   A extensão inspeciona a própria página, sem criar ou alternar abas, navegar, rolar, mover foco ou exibir destaques durante a coleta. Nos modos com imagens, a captura de regiões fora da área visível pode redimensionar a página por um instante; a geometria final é restaurada, mas uma página que reage ao redimensionamento pode alterar seu conteúdo. Confira que essa limitação aparece no relatório.
5. Uma página com campo de senha, pagamento ou outro marcador sensível é auditada sem pausa e sem pedido de confirmação. Oculte dados reais antes de iniciar; também é possível cancelar a auditoria em andamento.
6. No resultado, confira os quatro cartões (falhas confirmadas, recomendações e alertas, suspeitas a confirmar e resultados positivos), a barra de proporção com legenda e a lista **Resultados por item ABNT**, com as falhas primeiro e um selo de impacto em cada item. Os filtros por impacto e nível WCAG ficam em “Mais filtros”.
7. Abra uma ocorrência. Confira a explicação, o impacto, a correção sugerida, o nome acessível, o anúncio estimado, WCAG 2.2, ABNT NBR 17225, seletor, código e evidências.
8. Consulte a captura e as evidências da ocorrência. No painel da página original, use **Destacar elemento** ou **Mostrar sinais na página**; somente elementos cuja correspondência possa ser confirmada recebem moldura. Em **Outra URL**, **Ver e destacar na página** depende de a página auditada continuar disponível e corresponder ao documento observado. Se não houver prova do alvo, a interface deve explicar a indisponibilidade, sem inventar a posição.
9. Selecione **Abrir relatório completo**. Uma falha de abertura deve manter o resultado no painel e permitir nova tentativa pelo mesmo botão.
10. No relatório aberto na nova aba, confira a estrutura curta, que é a mesma do HTML e do PDF exportados: cabeçalho com a página, a data, a versão e uma única frase de ressalva; **Resumo** (quatro indicadores, barra dos requisitos obrigatórios, barras por impacto, cobertura e limitações); **O que corrigir primeiro**; **Constatações por item da ABNT** (um cartão por item com falha ou alerta, até três elementos de exemplo e um texto para citação); **Revisão humana**; mapas de leitura e do teclado; **Matriz ABNT NBR 17225**; **Método e limites**. Não deve haver hashes, identificadores internos nem filtros, e a barra **Seções do relatório** leva a cada parte. Com o sistema em tema escuro, o painel e o relatório da extensão devem ficar escuros.
11. Na aba do relatório, informe um nome em **Nome da pessoa avaliadora** (campo no topo, logo acima de **Baixar relatório**) e abra a seção **Revisão guiada**. Abra um cartão da **Parte 1 — Requisitos**: ele mostra o elemento em palavras, uma pergunta simples e **Como verificar**. Use **Mostrar na página** para destacar o elemento na aba auditada. Num cartão de ampliação, use **Ampliar para 200%** e depois **Voltar ao normal**; confira que o zoom anterior da aba volta. Responda **Sim**, **Não**, **Não consegui verificar** ou **Não existe nesta página**; ao responder **Não**, a descrição da constatação é obrigatória e vem com um rascunho editável. Use **Rever resposta** para trocar uma resposta e confirme que a anterior fica no histórico. A verificação guiada usa o mesmo visual do relatório e mostra o progresso das respostas. Depois selecione **Gerar relatório atualizado**.
    No cartão do item 5.1.13 (teclado), confira o **mapa do teclado** da página: caixas azuis numeradas nas paradas do Tab e caixas laranja tracejadas nos itens que parecem clicáveis mas o Tab não alcança. Escolha **Sim, falta caixa em algum item**: a descrição passa a ser obrigatória e entra no texto para citação.
12. Em **Constatações por item da ABNT**, abra um cartão de item não atendido: ele traz o que foi encontrado, quem é afetado, como corrigir, até três elementos de exemplo e um texto para citação por item. Use **Copiar texto para citação**. A **Matriz ABNT NBR 17225** resume os requisitos como não atendidos, atendidos, não aplicáveis e sem conclusão; a matriz completa dos 146 itens fica recolhida.
13. No grupo **Baixar relatório**, use **Baixar PDF**, **Baixar HTML**, **Baixar planilha (CSV)** e **Baixar dados (JSON)** (JSON-LD/EARL), cada um no seu botão, ou **Baixar todos os formatos**. Use também **Baixar texto das constatações (TXT)**: o arquivo de texto traz um parágrafo por desconformidade, começando por “Conforme item 3.N do Relatório de acessibilidade digital…”, o mesmo número da pílula **Item 3.N do relatório** no cartão. A aba de exportação mostra uma linha por arquivo e, se algum não baixar, o motivo, sem impedir os demais. Confira que HTML e PDF têm a mesma estrutura do relatório da extensão, em tema claro, que o PDF não traz os blocos recolhidos e que o CSV é o `audita-occurrences-v4`, sem colunas de hash.
14. Confira que as molduras vermelha e âmbar são derivações visuais e que os PNGs originais permanecem separados.
15. Volte à aba web e confira o destaque pelo painel após exportar. Navegue pela barra de endereço para outra página, use **Refazer auditoria** e inicie a nova avaliação. O novo resultado deve corresponder à nova página e não apagar o anterior.

## Outra URL

Abra **Outra URL**, informe um endereço HTTP ou HTTPS e repita o percurso nos três modos. Nos modos com imagens, confirme que o relatório traz as capturas, sem pausa de privacidade. A página original deve continuar ativa durante a coleta.

## Lote de páginas

Abra **Lote de páginas**, informe de 2 a 20 endereços HTTP ou HTTPS, um por linha, e escolha um dos três modos de evidência. Confira as cinco etapas da página atual, a barra de avanço do lote inteiro, o relatório consolidado e a presença de resultados de todas as páginas. Uma página que não puder ser observada deve aparecer como tentativa não concluída no relatório, sem impedir as próximas após a limpeza da tentativa. Durante toda a coleta, as páginas devem ser avaliadas em abas temporárias inativas: a aba original deve permanecer visível, sem rolagem, troca de foco, destaque ou navegação perceptível.

## Conferência de leitura por Tab

1. Abra uma página HTTP ou HTTPS e selecione **Conferir leitura por Tab** no painel. Esse percurso funciona sem iniciar uma auditoria e sem capturar imagens.
2. Confira que abre um relatório complementar com data e estado da inspeção. Examine a sequência estimada de Tab, os controles fora dessa sequência, o conteúdo estrutural e os itens ocultos. Os registros devem apresentar nome, função, estados e uma prévia explicativa quando houver informação suficiente.
3. Selecione **Acompanhar Tab na página**, volte à página de origem e use **Tab** e **Shift+Tab**. A legenda e o destaque devem acompanhar o elemento que efetivamente recebe o foco. O acompanhamento não produz fala.
4. Use **Destacar** para conferir um elemento explícito e **Encerrar destaques** para encerrar a visualização na página.
5. Confira o quadro **Em uma frase** e os cards **O que corrigir primeiro**: o semáforo e o texto em linguagem simples resumem a inspeção. Cada linha da tabela mostra o mesmo semáforo.
6. Em **Leitura em voz alta**, **Sem áudio** vem marcado. Selecione **Percorrer a sequência de Tab**: a página deve mostrar cada parada, uma por vez, com moldura e legenda, sem fala. Pressione Escape na página ou **Parar percurso** para interromper.
7. Selecione **Com áudio** e repita o percurso: o anúncio estimado de cada parada deve ser lido por uma voz instalada no computador (no macOS, por exemplo, a voz Luciana). Com áudio, o botão **Ouvir** de uma linha lê só aquele anúncio. Se o computador não tiver voz local em português, a opção volta para **Sem áudio** e explica que vozes on-line não são usadas.
8. Use **Exportar HTML**, **Exportar CSV** e **Exportar JSON** para baixar cada formato separadamente. Use **Imprimir / salvar PDF** para salvar uma versão PDF pelo diálogo de impressão. Esses arquivos registram a conferência e não alteram as conclusões, evidências ou revisões de auditorias anteriores.
9. Exporte o que deseja guardar antes de fechar ou recarregar o relatório complementar: ele é transitório e não aparece no histórico das auditorias. Depois de dez minutos, a sessão de destaque expira e o relatório já coletado continua disponível para exportação enquanto a aba permanecer aberta.

Compare o percurso observado com os controles identificados fora da sequência de Tab. Um controle fora dessa sequência não é, por si só, uma falha: alguns componentes compostos usam as setas e outros atalhos. Confirme a operação real antes de registrar uma conclusão.

A prévia de anúncio é uma estimativa explicativa baseada nas propriedades de acessibilidade. Ela não é uma transcrição literal de NVDA, JAWS, VoiceOver ou outro leitor de tela, nem substitui um teste com tecnologia assistiva real. A ordem estimada é uma referência do estado inspecionado; conteúdo dinâmico pode mudar a sequência efetiva.

As capturas da loja (`screenshot-1-sinais.png` a `screenshot-5-relatorio.png`, em `store-assets/`, 1280×800) mostram a execução real sobre o portal fictício `store-assets/demo/vila-aurora.html`.

## Limites declarados

Os mapas de leitura e do teclado são omitidos quando a captura da página passa de 8.192 px de altura; as regras de região (5.4.x) ficam quase sempre sem conclusão em páginas com marcos nativos; áudio iniciado por script não é detectado; elementos com `opacity:0` ou tamanho zero são tratados como ocultos; e, no PDF, um cartão longo pode quebrar entre páginas.

O mapa numerado e a legenda de anúncios estimados são produzidos no modo de evidência completa quando a coleta permite; omissões são explícitas. A retenção tem prazo de 30 dias desde o primeiro registro persistido e a limpeza ocorre quando o Chrome puder executar a extensão. A opção de excluir após exportação começa desmarcada e exige os quatro downloads confirmados da mesma revisão. Arquivos baixados são preservados. A página aberta, outra URL, o lote nos três modos, as evidências individuais, o destaque quando há fonte viva, as personas e os quatro formatos de exportação fazem parte do percurso testável.

## Privacidade

Todo processamento da extensão é local. Não há backend, analytics, publicidade ou código remoto. A navegação normal da página auditada continua sujeita ao próprio site.
