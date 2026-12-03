# Entender o resultado do Audita Acessibilidade

O Audita Acessibilidade é uma ferramenta **independente e aberta a qualquer pessoa**: quem desenvolve, quem
escreve conteúdo, quem pesquisa, quem ensina, quem fiscaliza e quem apenas quer entender a acessibilidade de uma
página usam o mesmo produto, do mesmo jeito — sem login, sem servidor e sem cadastro. O fato de um órgão de
controle poder usar o resultado **não** faz dele um instrumento fiscal: o relatório é material técnico de apoio,
não certificação nem laudo oficial.

## O que o resultado significa

O Audita Acessibilidade registra o que conseguiu observar em uma única página, naquele momento. “Aprovado” indica que a expectativa automatizável foi observada no recorte coletado. “Reprovado” indica uma falha observável. “Revisar” ou `cantTell` exige julgamento; ausência de falha automática não prova conformidade integral.

O relatório apoia a análise técnica de quem o lê, mas não equivale a certificação nem a laudo oficial — e não substitui a experiência real de quem usa a página com tecnologia assistiva.

Antes de reutilizar o material — num relatório interno, numa conversa com quem mantém o site, numa pesquisa, numa aula ou em qualquer análise de terceiros —, confira a URL, a data, o viewport quando disponível, os avisos de cobertura, as evidências e cada decisão de revisão. Identifique a pessoa avaliadora e descreva o contexto necessário. “Pular revisão por enquanto” mantém o caso indeterminado.

Os relatórios (HTML, PDF e o aberto pela extensão) seguem a mesma estrutura curta: cabeçalho com a ressalva, **Resumo**, **O que corrigir primeiro**, **Constatações por item da ABNT**, **Revisão humana**, mapas, **Matriz ABNT NBR 17225** e **Método e limites**. Os quatro indicadores do resumo têm significados distintos: **Não conformidades** (falhas observadas), **Recomendações e alertas**, **Suspeitas a confirmar** (dependem do seu olhar) e **Resultados positivos** (valem só para o que foi observado). As barras **Por impacto** mostram o efeito para quem usa a página, e a cobertura automática diz quantos testes do motor próprio chegaram a uma conclusão; ela não é nota.

As **Constatações por item da ABNT** e a matriz organizam o resultado pelos requisitos da norma (a conformidade regular depende de todos eles; as recomendações contam para a conformidade plena). “Atendido” significa atendido no que foi observado naquela página e momento; “sem conclusão” não é aprovação nem reprovação. Os parágrafos para citação reúnem data e hora no fuso registrado, página, elemento, constatação, item da norma e evidência; são um ponto de partida que deve ser conferido por quem os utiliza. As respostas humanas possíveis são conforme, não conforme, não foi possível determinar e não se aplica; uma resposta revista guarda a anterior no histórico.

## Arquivos gerados

- HTML: leitura acessível e autocontida do relatório, sempre em tema claro, com as listas completas dos mapas e a matriz completa recolhidas.
- CSV: tabela completa das ocorrências para triagem e análise complementar, no esquema `audita-occurrences-v4`. Inclui a resposta humana (`review_answer`), sua data (`review_decided_at`) e o resultado do item depois da revisão (`reviewed_item_outcome`); a nota livre fica no HTML/JSON. Desde a 1.2.0 não tem colunas de hash. Os elementos além dos três exemplos de cada cartão do relatório estão aqui.
- JSON-LD: registro técnico completo da auditoria no vocabulário EARL, com o modelo auditado e a declaração de independência da ferramenta.
- TXT: o texto para citação de cada desconformidade, baixado por **Baixar texto das constatações (TXT)**. Cada parágrafo começa por “Conforme item 3.N do Relatório de acessibilidade digital…”, que aponta o cartão de mesmo número no HTML ou no PDF da mesma auditoria. O arquivo reflete o relatório no momento do clique e não entra em **Baixar todos os formatos**.
- PDF: impressão local do mesmo relatório, com a mesma estrutura do HTML mas sem abrir os blocos recolhidos. Um cartão longo pode quebrar entre páginas. Navegadores que não aceitam parâmetros experimentais podem gerar PDF sem marcação estrutural adicional; a limitação é registrada. Se a impressão falhar, HTML, CSV e JSON-LD continuam disponíveis.

O modelo e os arquivos registram o estado conhecido quando os artefatos são preparados, inclusive limitações de impressão e eventual fallback do PDF. A conclusão posterior de cada download fica em um recibo local separado no estado da extensão; esse recibo não é retroativamente inserido em um arquivo que já foi baixado. Assim, “artefato preparado” e “download concluído” são afirmações distintas.

Desde a 1.2.0, HTML, PDF, CSV e as telas não mostram hashes (SHA-256), identificadores internos nem detalhes técnicos por ocorrência; o JSON é o registro técnico completo. Nenhum desses registros é assinatura digital, carimbo de tempo certificado ou ata notarial. Os horários dependem do dispositivo.

## Evidências visuais

A pessoa operadora escolhe o modo antes de iniciar:

- **Evidência completa:** pode produzir captura da página e dos elementos relacionados às ocorrências.
- **Somente elementos:** restringe os pixels aos elementos relacionados às ocorrências.
- **Sem imagens:** não captura pixels e registra essa limitação no relatório.

Nos dois modos com imagens, a auditoria não pausa nem pede confirmação por conteúdo sensível (desde a versão 1.1.54): o que estiver visível na página, inclusive campos de senha ou áreas privadas, pode aparecer nas capturas e nos relatórios baixados. Oculte dados pessoais ou sigilosos antes de iniciar a auditoria, ou escolha **Sem imagens**. Os textos guardados no modelo continuam sem os valores digitados nos campos, e rótulos que indicam credenciais são tarjados.

As molduras vermelha e âmbar exibidas no relatório são derivações visuais correlacionadas às ocorrências (cada elemento de exemplo aparece em miniatura contornada). Os PNGs originais permanecem separados e não são modificados. No modo de evidência completa, o mapa numerado relaciona elementos e legenda dos anúncios estimados quando a coleta consegue produzi-lo. Omissões e limites ficam registrados; o anúncio não é a transcrição garantida de um leitor de tela real.

## Privacidade e permissões

O processamento local não transmite o conteúdo coletado. URLs sensíveis são saneadas antes do armazenamento e da apresentação. Dados estruturais persistidos ficam no IndexedDB; Blob URLs temporárias são usadas somente durante impressão e download e depois revogadas.

As permissões `debugger`, `downloads`, `tabs`, `scripting`, `sidePanel`, `storage`, `alarms` e `contextMenus`, além do acesso às páginas HTTP e HTTPS, são necessárias para coleta local, painel lateral, atalhos, expiração de estados temporários, impressão, download e persistência. O uso de cada uma está detalhado em [Arquitetura](ARQUITETURA.md#permissões).

Depois de instalar, fixe o ícone do Audita Acessibilidade na barra do Chrome, se desejar. Um clique no ícone abre diretamente o painel lateral persistente; a auditoria só começa quando você escolhe **Auditar a página atual** dentro dele. A inspeção acontece na própria página e somente para leitura, mantendo-a visível e sem interações da extensão durante a coleta: nenhuma aba é criada, e não há navegação, rolagem, mudança de foco ou destaque. Painel e relatório seguem automaticamente o tema claro ou escuro do sistema. Também é possível informar **Outra URL** — aberta em uma aba temporária inativa, removida ao final — e usar os três modos de evidência. A instalação sem compactação, por **Carregar sem compactação**, é reservada a desenvolvimento e testes controlados.

## Limitações operacionais

Esta versão audita a página aberta, outra URL ou um lote explícito de 2 a 20 URLs nos três modos. Os mapas de leitura e do teclado são omitidos quando a captura passa de 8.192 px de altura, e as regras de região (5.4.x) ficam quase sempre sem conclusão em páginas com marcos nativos. Áudio iniciado por script não é detectado (5.14.7), e elementos com `opacity:0` ou tamanho zero são tratados como ocultos. Em lotes, cada página é auditada na sua própria aba temporária, sem pausa por conteúdo sensível; o progresso e os resultados concluídos podem ser recuperados após reinício do processo da extensão. Cancelar ou interromper definitivamente a auditoria descarta os dados temporários daquela execução após confirmar a limpeza dos recursos. Páginas adicionais, fluxos autenticados, estados não visitados, conteúdo que muda com o tempo e equivalência de mídia podem exigir amostragem e revisão externas. Frames de terceiros, canvas, vídeo e restrições do navegador podem limitar evidências. Auditorias `partial`, `failed` ou `cancelled` não devem ser apresentadas como completas.

Páginas muito grandes, como vitrines, catálogos e listagens com milhares de itens, continuam avaliadas por inteiro pelas regras próprias, mas têm tetos declarados no relatório. A captura integral cobre só a parte superior quando a página passa do limite seguro de altura (`FULL_PAGE_CAPTURE_TRUNCATED`). As miniaturas por ocorrência têm orçamento de quantidade e de tempo (`ELEMENT_CAPTURE_BUDGET_REACHED`). O axe-core complementar não roda em documentos com mais de 12 mil elementos ou 180 níveis de profundidade, e a cobertura axe fica parcial. Cada cartão do relatório mostra até três elementos de exemplo, e a tela mostra as revisões humanas pendentes em lotes. Em cada caso uma nota informa quantos itens ficaram de fora. O JSON-LD/EARL e o CSV exportados sempre trazem todas as ocorrências, e o CSV aceita até 64 MB. Uma mudança do endereço da aba durante a auditoria, exceto no fragmento (`#`), interrompe a execução, porque pode tratar-se de outra página.

O prazo de retenção local é de 30 dias desde o primeiro registro persistido, sem renovação ao revisar ou exportar. A limpeza depende de o Chrome executar a extensão e pode ser retomada após interrupção. Exporte antes do prazo o material que deseja conservar. A opção de exclusão após exportação começa desmarcada e depende da confirmação dos quatro downloads da mesma revisão. Arquivos já baixados não são apagados pela exclusão local. Consulte a [Política de Privacidade](POLITICA-DE-PRIVACIDADE.md).

O roteiro de lançamento condiciona a distribuição de cada versão a um gate único: suíte lógica, verificação estática, E2E real na versão fixada do Chrome, instalação sem compactação, percurso completo até HTML, PDF, CSV e JSON-LD/EARL e QA visual do painel e do relatório. O SHA-256 do pacote aprovado fica registrado junto ao pacote, na nota da versão em `docs/releases/` e no teste do pacote. O dossiê de prontidão e a revisão independente da 1.1.48, primeiro registro desse gate, ficam preservados no histórico do Git do projeto.
