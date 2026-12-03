# Audita Acessibilidade — instalar e usar

Guia da versão 1.2.1.

## Instalar ou atualizar, sem login

O caminho mais simples é instalar pela [Chrome Web Store](https://chromewebstore.google.com/detail/audita-acessibilidade/pehaoepmcnngopfknnmlbfdhcimfdccb). As atualizações chegam sozinhas e os passos abaixo não são necessários.

Para instalar pelo pacote ZIP (`release/audita-acessibilidade-<versão>.zip` no repositório):

1. Descompacte o ZIP em uma pasta permanente.
2. No Chrome, abra `chrome://extensions` e ative **Modo do desenvolvedor**.
3. Escolha **Carregar sem compactação** e selecione a pasta que contém `manifest.json`.
4. Confira a versão **1.2.1** e fixe Audita Acessibilidade na barra, se desejar.

Não é preciso instalar bibliotecas, Node.js, axe-core ou criar conta. O motor já está incluído. O Modo do desenvolvedor é necessário para esta distribuição local; não implica programação pelo usuário.

Para atualizar uma instalação existente, exporte os relatórios que deseja guardar, substitua os arquivos na **mesma pasta** e pressione **Recarregar** em `chrome://extensions`. Não remova a extensão para atualizar: a remoção pode apagar seus dados locais. Mantenha os arquivos exportados fora da pasta substituída.

## Fazer a primeira avaliação

1. Abra uma página HTTP/HTTPS e clique no ícone da extensão. O painel lateral ficará ao lado da página.
2. Escolha **Evidência completa**, **Somente elementos** ou **Sem imagens** (três cartões na tela inicial). Oculte dados pessoais antes de permitir capturas.
3. Use **Auditar a página atual**, a ação principal da tela inicial. O painel mostra o progresso, com as etapas nomeadas: abrindo o site, lendo a estrutura, verificando acessibilidade, preparando evidências e gerando relatório. Os modos com foto **sempre concluem** sem pedir confirmação: não há pausa por conteúdo sensível (quem audita não usa senha nem dados sensíveis). Se a auditoria não puder prosseguir no modo escolhido, o painel **explica** o que aconteceu e sugere refazer no modo sem pixels; ele não volta ao início em silêncio.
4. Consulte o resultado: quatro cartões (falhas confirmadas, recomendações e alertas, suspeitas a confirmar e resultados positivos), uma barra de proporção com legenda e a lista **Resultados por item ABNT**, com as falhas primeiro e um selo de impacto em cada uma. Clique em um cartão para filtrar e abra um item ABNT para entender o resultado e a orientação.
5. Use **Mostrar sinais na página** e **Destacar elemento**, quando disponíveis, para localizar um achado. A moldura se refere ao elemento confirmado; se a página mudou ou o alvo não puder ser localizado, consulte a captura histórica.
6. Use **Abrir relatório completo**. O relatório abre em outra aba, em formato curto e visual, e acompanha o tema claro ou escuro do sistema. No grupo **Baixar relatório**, cada formato tem seu botão: **Baixar PDF**, **Baixar HTML**, **Baixar planilha (CSV)** e **Baixar dados (JSON)**; **Baixar todos os formatos** baixa os quatro. No mesmo grupo, **Baixar texto das constatações (TXT)** baixa, num arquivo de texto, o texto para citação de cada desconformidade, pronto para colar em ofício, notificação ou auto: cada parágrafo começa com “Conforme item 3.N do Relatório de acessibilidade digital…”, apontando o cartão de mesmo número na seção de constatações do HTML ou do PDF da mesma auditoria. Sem desconformidade com texto para citação, o botão fica desabilitado e diz o motivo. Os arquivos exportados são sempre claros. O HTML e o PDF têm a mesma estrutura; o HTML também traz listas completas recolhidas, que o PDF não abre. O CSV traz todas as ocorrências, e o JSON é o registro técnico completo da auditoria.
7. A aba de exportação mostra uma linha por arquivo e, quando um não foi baixado, o motivo. Um arquivo que falhou não impede os outros.
8. Para uma nova avaliação, use **Refazer auditoria** e confirme a página e o modo. O relatório anterior não é apagado por essa ação.

A inspeção da página atual acontece na própria página, somente para leitura: a extensão não cria aba, não navega, não rola e não move o foco, e a página permanece como você a deixou. Como o documento observado é o que está aberto, o estado atual — inclusive o que ainda não foi salvo — faz parte da avaliação. Os sinais são uma ação posterior solicitada por você, não parte da varredura invisível.

## Entender o relatório

O relatório é curto de propósito. Ele segue sempre esta ordem, no HTML, no PDF e na aba aberta pela extensão:

1. **Cabeçalho:** a página avaliada, a data, a versão da extensão, o estado da auditoria e uma frase de ressalva: o resultado é automático, vale para o que foi observado e não é certificação.
2. **Resumo:** quatro indicadores (**Não conformidades**, **Recomendações e alertas**, **Suspeitas a confirmar** e **Resultados positivos**), a barra dos requisitos obrigatórios da norma (não atendidos, atendidos, não aplicáveis e sem conclusão), as barras **Por impacto**, a cobertura automática e as principais limitações.
3. **O que corrigir primeiro:** até cinco prioridades.
4. **Constatações por item da ABNT:** um cartão por item com falha ou alerta, numerado no próprio relatório (**Item 3.1 do relatório**, **Item 3.2 do relatório**…; não confundir com o número do item da ABNT), com o que foi encontrado, quem é afetado, como corrigir, até três elementos de exemplo e um **texto para citação** por item. Os outros elementos estão no CSV. As suspeitas aparecem em cartões compactos, com a pergunta a responder.
5. **Revisão humana:** o que já foi respondido e o que ainda falta.
6. **Mapas de leitura e de teclado:** a imagem, as contagens e a lista de problemas.
7. **Matriz ABNT NBR 17225:** resumo por seção, itens não atendidos e itens sem conclusão. A matriz completa dos 146 itens é recolhida e só aparece na tela.
8. **Método e limites.**

No relatório aberto pela extensão, a barra **Seções do relatório** leva a cada parte. Use **Copiar texto para citação** num cartão de constatação e confira o texto antes de usá-lo. O texto termina com o fundamento: “Situação em desacordo com o art. 6º, III e parágrafo único; art. 7º, caput; e art. 39, VIII, da Lei nº 8.078/1990, c/c o item … da ABNT NBR 17225:2025.” **Ver e destacar na página** localiza o elemento na página auditada, quando ela continua aberta e igual ao que foi observado.

## Conferir a leitura por Tab, com ou sem áudio

1. Abra a página que deseja conferir e clique no ícone da extensão.
2. No painel, escolha **Conferir leitura por Tab**. Não é necessário iniciar uma auditoria nem permitir imagens.
3. O relatório abre em outra aba. Consulte a **Sequência estimada de Tab**: cada linha mostra o elemento,
   nome acessível, função, descrição, estados e anúncio estimado. Confira se esse anúncio explica corretamente
   o controle que a pessoa vai usar.
4. Leia o quadro **Em uma frase**: um semáforo resume a leitura (vermelho: o que confunde ou bloqueia;
   âmbar: o que merece conferência; verde: o que parece bem) e os cards **O que corrigir primeiro** mostram,
   em linguagem simples, o que um leitor de tela anunciaria, o que corrigir e um exemplo. Cada linha da tabela
   traz o mesmo semáforo. É uma estimativa para orientar a revisão, não uma conclusão da auditoria.
5. Escolha a **Leitura em voz alta**. **Sem áudio** é o padrão. **Com áudio** lê o anúncio estimado com uma
   voz instalada no computador; vozes on-line não são usadas, porque enviariam o texto da página a um serviço
   externo. Sem voz local em português, a opção continua sem áudio e explica o motivo.
6. Use **Percorrer a sequência de Tab**: a página mostra cada parada, uma por vez, com moldura e legenda; com
   áudio, cada anúncio é lido. **Parar percurso**, ou Escape na página, interrompem. Com áudio, o botão
   **Ouvir** de cada linha lê só aquele anúncio.
7. Use **Destacar** para localizar uma linha na página. A ação pode rolar até o elemento, mas não o aciona.
8. Use **Acompanhar Tab na página** e pressione Tab ou Shift+Tab na página original. A legenda e a moldura
   acompanham o foco. **Encerrar destaques** ou Escape removem essa visualização.
9. Confira **Fora da sequência de Tab**. Pode haver botões feitos sem suporte a teclado, controles com
   tabindex negativo ou opções de um grupo percorridas com setas. O relatório explica o motivo observado;
   verifique o contexto antes de concluir que há um problema.
10. Confira **Conteúdo estrutural** e **Elementos ocultos**. Títulos, textos e imagens normalmente são lidos por
   comandos diferentes de Tab. Elementos ocultos podem estar intencionalmente indisponíveis naquele estado.
11. Use **Atualizar inspeção** depois de mudar a página. Uma navegação para outro documento exige abrir nova
   conferência pelo painel. A sessão de destaques expira em dez minutos.
12. Use **Exportar HTML**, **Exportar CSV**, **Exportar JSON** ou **Imprimir / salvar PDF** para guardar todas as
   categorias. O HTML começa pelo quadro **Em uma frase** e pelos cards de correção; o CSV traz o semáforo e o
   resumo em linguagem simples de cada linha. Filtros de tela não removem itens dos arquivos. Exporte antes de fechar ou recarregar a aba.

O relatório complementar identifica seu próprio horário de inspeção e não modifica evidências nem conclusões
da auditoria ABNT/WCAG. O inventário é limitado a 1.000 elementos em até 5.000 nós; frames e Shadow DOM fechado
podem conter conteúdo não inspecionado. Limites e omissões são mostrados. Os valores digitados são omitidos;
outros textos podem conter dados pessoais. Revise os arquivos antes de compartilhar.

## Outros recursos

- **Tema escuro:** o painel, o relatório dentro da extensão, a página de exportação e a leitura por Tab seguem o tema do sistema; não há botão para trocar.
- **Outra URL:** informe o endereço e escolha o modo de evidência. O endereço é aberto em uma aba temporária inativa, removida ao final.
- **Lote de páginas:** informe de 2 a 20 URLs, uma por linha. O resultado é consolidado; não há descoberta ilimitada de links. Cada página é aberta em aba temporária inativa.
- **Personas:** no painel, em **Simular experiência**, escolha **Leitura simulada** (prévia falada e legenda do que um leitor de tela anunciaria), **Acromatopsia** (página em tons de cinza) ou **Somente teclado**. São apoios de teste, não substitutos da experiência real de uma pessoa com deficiência. Use os controles de encerramento e Escape quando disponível.
- **Revisão guiada (revisão humana):** no relatório aberto pela extensão, a verificação guiada reúne as perguntas que dependem do seu olhar, em linguagem simples e agrupadas pelo que você vê (página inteira, imagens, links, botões, formulários, teclado, cores, texto, organização, mídia e tempo). Os requisitos (obrigatórios) vêm primeiro; as recomendações ficam numa segunda parte, opcional. Veja a seção abaixo.

## Revisão guiada e constatações por item

A extensão só conclui sozinha o que consegue medir. O restante é perguntado a você, sem exigir conhecimento de HTML:

1. Abra o relatório completo e informe seu nome em **Nome da pessoa avaliadora**, o campo logo acima de **Baixar relatório**, no topo do relatório. O campo e os botões da revisão só aparecem depois que o relatório termina de carregar.
2. Em **Revisão guiada**, que usa o mesmo visual do relatório e mostra o progresso, abra um cartão. Cada cartão mostra o elemento (captura, nome lido pela extensão e, quando houver, uma **pista** do que foi medido) e o botão **Mostrar na página**, que destaca o elemento na aba auditada.
3. Leia a pergunta e, se precisar, **Como verificar**. Algumas perguntas têm ajudas na própria página: **Ampliar para 200%**, **Ver como celular (320 px)**, **Aplicar espaçamento de leitura** e **Voltar ao normal**. Elas só mudam a apresentação na aba auditada e são desfeitas com **Voltar ao normal**.
4. Responda **Sim**, **Não**, **Não consegui verificar** ou **Não existe nesta página**. Na dúvida, use **Não consegui verificar**: ela não aprova nem reprova. Ao responder **Não**, descreva o que constatou; um rascunho editável já vem preenchido. Na **Leitura por Tab**, o campo opcional **O que deveria dizer?** recebe uma sugestão; o relatório a registra como “…”, ou similar, porque há várias formas de dizer a mesma coisa.
5. Nas imagens, uma única pergunta (“Para que serve esta imagem?”) resolve os itens 5.2.1 a 5.2.6, combinando sua resposta com o texto alternativo que a extensão leu.
6. Errou? Use **Rever resposta**. A resposta anterior continua registrada no histórico.

As **Constatações por item da ABNT** e a **Matriz ABNT NBR 17225** mostram a situação de cada requisito da norma: não atendidos, atendidos, não aplicáveis e sem conclusão. Cada item com falha ou alerta traz o elemento, a constatação (automática ou humana, com nome e hora) e um parágrafo pronto para citação. Use **Copiar texto para citação** e confira o texto antes de usá-lo. As respostas que você registrou aparecem na seção **Revisão humana** do HTML e do PDF exportados.

## Entender os resultados

Falhas detectadas, recomendações/alertas e suspeitas concretas são distintos. As perguntas gerais ainda não respondidas aparecem só como uma linha com a contagem e não contam como problema da página. Resultados positivos valem apenas para o que foi observado.

**Cobertura automática** mede quantos testes do motor próprio chegaram a uma conclusão automática; o relatório mostra a conta (quantos testes, de quantos). Ela não é nota e não representa certificação, nota oficial da ABNT ou determinação de multa.

Requisitos e recomendações ABNT são identificados separadamente. Contraste ampliado abaixo da recomendação não demonstra, sozinho, falha no contraste mínimo. Anúncios de leitor de tela são estimativas e podem variar entre programas e configurações. Casos não observáveis continuam sujeitos a revisão humana.

## Guardar e proteger os dados

O processamento é local, sem servidor de auditoria ou login. A navegação ainda acessa o site escolhido. Relatórios podem conter dados visíveis nas capturas; compartilhe-os com cuidado.

Auditorias locais têm retenção de **30 dias desde o primeiro registro**, sem renovação ao revisar ou exportar. A limpeza depende da execução do Chrome. Na migração de registros antigos, o prazo pode derivar do término da auditoria; registros sem data válida podem já estar vencidos. A exclusão opcional após exportação depende dos quatro downloads confirmados e não apaga arquivos baixados.

Relatórios antigos preservam sua versão de origem, mesmo quando incorreta ou desconhecida. A atualização não reconstrói evidências nem recupera automaticamente registros corrompidos da antiga beta 1.1.2. Exporte antes de atualizar; preserve os arquivos já disponíveis.
