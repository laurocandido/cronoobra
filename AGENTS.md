# CronoObra: regras para agentes de IA

Site estático que converte orçamento `.xlsx` em cronograma MS Project (XML MSPDI), sem servidor e sem build.
Repositório público; a Vercel publica a partir do GitHub.

## Regras que não podem ser quebradas
- Dinheiro em centavos inteiros em todo o pipeline. Formatar em reais só na exibição.
- Datas sem fuso, no formato `AAAA-MM-DDTHH:MM:SS`. Nunca usar `toISOString()`.
- Nenhum dado da planilha sai do navegador: sem upload, analytics ou CDN.
- Nenhum nome, dado ou arquivo real de cliente ou ex-empregador. Exemplos sempre fictícios.
- Texto vindo da planilha passa por `escaparHtml` (tela) ou `escapar` (XML).
- `vendor/` não se edita. O `freelance-kit` é privado e somente leitura: não copiar código dele para cá.

## Mapa
| Arquivo | Responsabilidade |
|---|---|
| `js/leitor.js` | Ler e validar a planilha |
| `js/eap.js` | EAP, custos e avisos |
| `js/agenda.js` | Calendário, vínculos e datas |
| `js/mspdi.js` | Gerar o XML |
| `js/app.js` | Tela e download |
| `tools/` | Testes (não vão para o site) |

## Como trabalhar
- Alteração pontual, só no que foi pedido. Mudança de regra de cálculo exige caso novo em `tools/testar_site.py`.
- Um agente por vez é o padrão. Usar `/swarm` só para partes independentes, com 2 ou 3 agentes e sem dois editando o mesmo arquivo.
- Antes de dizer que terminou, rodar `python tools/validar.py` e seguir `.agents/skills/validar-cronoobra/SKILL.md`.
- Não alterar um valor esperado só para o teste passar.
- Não fazer commit, push ou deploy sem pedido explícito do Lauro.
- Instruções em português, um passo de cada vez.
