# Plano: Orçamento XLSX para Cronograma MSPDI (site estático)

Decisões: só o essencial (xlsx, data de início, duração padrão), calendário fixo (seg-sex, 8-12 e 13-17, sem feriados), SheetJS local, validação com script Python semântico. Referência: `freelance-kit/scripts/orcamento_para_mspdi.py` (somente leitura, não alterar).

Estrutura: index.html, style.css, js/ (leitor.js, eap.js, agenda.js, mspdi.js, app.js), vendor/xlsx.full.min.js, exemplos/, tools/comparar.py, PLANO.md, .gitignore.

Regras transversais
- Todos os testes rodam via servidor local: `python -m http.server 8000` e http://localhost:8000. Módulos JS não funcionam em file://.
- Custos em centavos inteiros em todo o pipeline; só formatar em reais na exibição.
- Datas sem fuso: gerar `AAAA-MM-DDTHH:MM:SS` a partir de componentes locais (ano, mês, dia, hora). Nunca usar toISOString().
- Nenhum dado sai do navegador. Nenhum nome real de empresa.

## Etapa 0 - Esqueleto
- Criar pastas, copiar orcamento_galpao_ficticio.xlsx para exemplos/ e SheetJS para vendor/.
- Teste: servir em localhost:8000, console sem erros e `window.XLSX` definido.

## Etapa 1 - Formulário
- Campos: arquivo .xlsx, data de início (dd/mm/aaaa), duração padrão (5), botão Gerar.
- Link "Baixar planilha de exemplo" para exemplos/orcamento_galpao_ficticio.xlsx.
- Teste: o link baixa o exemplo; escolher o arquivo mostra nome e tamanho; campos inválidos geram mensagem.

## Etapa 2 - Leitura da planilha
- Achar o cabeçalho nas 20 primeiras linhas (Item, Descrição, Unidade, Quantidade, Valor Total), normalizando acentos.
- Portar ler_item e ler_numero (formato BR), convertendo valores para centavos inteiros. Ler Item como texto para preservar 1.10.
- Erros: item inválido, repetido, sem descrição, planilha vazia.
- Teste: o galpão lista 52 linhas no console; planilhas com erro mostram mensagem clara.

## Etapa 3 - EAP e custos
- Portar montar_eap: pai/filhos, UIDs em pré-ordem, resumo, custo do resumo = soma dos filhos (em centavos), avisos de valor ausente e soma divergente.
- Teste: tela mostra 52 tarefas e custo total exatamente R$ 2.522.288,00 (soma das folhas).

## Etapa 4 - Agendamento
- Durações padrão (resumo = 0), vínculos sequenciais entre irmãos, grafo porta/início/fim com ordenação topológica.
- Calendário: somar e próximo dia útil usando componentes de data locais, sem fuso.
- Teste: tabela de início/fim por tarefa; total de dias úteis igual ao do Python.

## Etapa 5 - Geração do XML
- Portar gerar_mspdi: cabeçalho, calendário, tarefas, PredecessorLink, durações PTxHxM0S, Cost e FixedCost em centavos, OutlineNumber, namespace.
- Start/Finish montados como string `AAAA-MM-DDTHH:MM:SS` sem fuso. Escapar caracteres especiais nos nomes.
- Teste: prévia do XML na tela, bem formado.

## Etapa 6 - Comparação semântica (antes do acabamento)
- Botão provisório mínimo para salvar o XML gerado (Blob) só para permitir a comparação.
- tools/comparar.py (Python, stdlib): compara o XML do site com o gerado pelo script do freelance-kit, rodado com saída fora de freelance-kit.
- Confere nº de tarefas, UID, OutlineLevel, nomes, Start/Finish, Duration, predecessoras e Cost; ignora CreationDate/LastSaved, formatação e espaços.
- Teste: relatório OK com 52 tarefas e R$ 2.522.288,00. Divergências são corrigidas aqui, antes de seguir.

## Etapa 7 - Download e resumo
- Download definitivo via Blob, nome do arquivo derivado do .xlsx.
- Resumo na tela: tarefas, folhas, dias úteis, custo, avisos.
- Teste: baixar, reabrir a comparação e abrir o XML em editor; opcional abrir no MS Project.

## Etapa 8 - Acabamento e Vercel
- Mensagens de erro em português, estilo simples, aviso de que nada sai do navegador.
- Teste de erros: xlsx sem cabeçalho, arquivo não-xlsx, data inválida.
- Publicar no Vercel como site estático, sem build.

## Critério de pronto
O galpão gera 52 tarefas e custo total R$ 2.522.288,00, igual ao script Python, com a comparação semântica da etapa 6 passando.
