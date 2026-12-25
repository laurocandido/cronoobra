---
name: validar-cronoobra
description: Valida o CronoObra depois de qualquer alteração em index.html, style.css, js/ ou tools/, e antes de commit ou publicação. Confere tarefas, custo, datas, XML e mensagens de erro.
---

# Validar o CronoObra

1. Na raiz do projeto, rode `python tools/validar.py`.
   Se faltar dependência: `python -m pip install playwright openpyxl` e `python -m playwright install chromium`.
2. Confira os valores de referência do galpão fictício (início 04/01/2027, duração 5):

   | Item | Esperado |
   |---|---|
   | Tarefas / folhas | 52 / 41 |
   | Dias úteis | 205 |
   | Término | 15/10/2027 |
   | Custo total | R$ 2.522.288,00 |

3. Se mudou `leitor.js`, `eap.js`, `agenda.js` ou `mspdi.js`, a comparação com o script Python é obrigatória.
   Rode `python tools/validar.py --completo`. O freelance-kit é achado sozinho se estiver na pasta ao lado;
   em outro lugar, defina `FREELANCE_KIT` com o caminho.
   Se a mudança for uma regra nova que o Python não tem, informe a divergência; não a esconda.
4. Relate: comando executado, quantidade de PASS, FAIL e SKIP, e o que não foi verificado.
   SKIP não é aprovação. Sem execução, escreva "não testado".
