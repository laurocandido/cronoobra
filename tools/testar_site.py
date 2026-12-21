"""Testa o site no Chromium headless. Pré-requisito: python -m http.server 8000 na raiz do projeto.

Uso: python tools/testar_site.py
"""

import os
import subprocess
import sys
from pathlib import Path

from playwright.sync_api import sync_playwright

RAIZ = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(RAIZ / "tools"))
from comparar import comparar  # noqa: E402
URL = "http://localhost:8000"
EXEMPLO = RAIZ / "exemplos" / "orcamento_galpao_ficticio.xlsx"
TESTES = RAIZ / "saida" / "testes"
INICIO = "04/01/2027"
DURACAO = "5"

# (nome, arquivo, classe esperada, trecho esperado na mensagem, [(seletor, trecho esperado)])
CASOS = [
    (
        "galpão de exemplo",
        EXEMPLO,
        "ok",
        "52 linhas de orçamento lidas",
        [
            ("#n-tarefas", "52"),
            ("#folhas", "41"),
            ("#custo-total", "R$ 2.522.288,00"),
        ],
    ),
    ("sem cabeçalho", TESTES / "sem_cabecalho.xlsx", "erro", "Cabeçalho não encontrado", []),
    ("item repetido", TESTES / "item_repetido.xlsx", "erro", "Item 1 repetido", []),
    ("item inválido", TESTES / "item_invalido.xlsx", "erro", "Item inválido", []),
    ("sem descrição", TESTES / "sem_descricao.xlsx", "erro", "sem Descrição", []),
    ("planilha vazia", TESTES / "vazia.xlsx", "erro", "Nenhuma linha de orçamento encontrada", []),
    ("número inválido", TESTES / "numero_invalido.xlsx", "erro", "número inválido", []),
    (
        "não é xlsx",
        TESTES / "nao_e_xlsx.xlsx",
        "erro",
        "Erro: Não foi possível ler o arquivo. Ele é um .xlsx válido?",
        [],
    ),
    (
        "item sem grupo",
        TESTES / "sem_grupo.xlsx",
        "erro",
        "Item 1.1 não tem o grupo 1 na planilha",
        [],
    ),
    (
        "centavos exatos",
        TESTES / "centavos.xlsx",
        "ok",
        "4 linhas de orçamento lidas",
        [("#custo-total", "R$ 1.234,86"), ("#n-tarefas", "4")],
    ),
]


# Casos do agendamento: (nome, início, duração, [(seletor, trecho esperado)])
CASOS_AGENDA = [
    (
        "agenda: início 04/01/2027, duração 5",
        "04/01/2027",
        "5",
        [("#dias-uteis", "205"), ("#termino", "15/10/2027")],
    ),
    (
        "agenda: início num sábado vai para a segunda",
        "02/01/2027",
        "5",
        [("#dias-uteis", "205"), ("#termino", "15/10/2027")],
    ),
    (
        "agenda: duração 2",
        "04/01/2027",
        "2",
        [("#dias-uteis", "82")],
    ),
]


FREELANCE_KIT = os.environ.get("FREELANCE_KIT")  # pasta do freelance-kit (referência Python)
SCRIPT_PYTHON = Path(FREELANCE_KIT) / "scripts" / "orcamento_para_mspdi.py" if FREELANCE_KIT else None
SAIDA_SITE = RAIZ / "saida" / "site" / "cronograma_galpao_ficticio.xml"
SAIDA_REF = RAIZ / "saida" / "referencia" / "cronograma_galpao_ficticio.xml"


def gerar_referencia() -> None:
    """Roda o script do freelance-kit (somente leitura) escrevendo em saida/referencia/."""
    SAIDA_REF.parent.mkdir(parents=True, exist_ok=True)
    subprocess.run(
        [sys.executable, str(SCRIPT_PYTHON), "--entrada", str(EXEMPLO), "--saida", str(SAIDA_REF), "--inicio", INICIO],
        check=True,
        capture_output=True,
    )


def garantir_arquivos() -> None:
    sys.path.insert(0, str(RAIZ / "tools"))
    from gerar_testes import gerar

    gerar(TESTES)


def executar_caso(pagina, arquivo: Path, inicio: str, duracao: str) -> tuple[str, str]:
    pagina.reload()
    pagina.set_input_files("#arquivo", str(arquivo))
    pagina.fill("#inicio", inicio)
    pagina.fill("#duracao", duracao)
    pagina.click("button[type=submit]")
    pagina.wait_for_function("document.getElementById('mensagem').textContent.trim() !== ''")
    mensagem = pagina.locator("#mensagem")
    return mensagem.inner_text(), mensagem.get_attribute("class") or ""


def main() -> int:
    garantir_arquivos()
    falhas = 0
    erros_console: list[str] = []

    with sync_playwright() as p:
        navegador = p.chromium.launch()
        pagina = navegador.new_page()
        pagina.on("console", lambda m: erros_console.append(m.text) if m.type == "error" else None)
        pagina.on("pageerror", lambda e: erros_console.append(f"pageerror: {e}"))
        pagina.goto(URL)

        def relatar(nome: str, ok: bool, detalhe: str = "") -> None:
            nonlocal falhas
            falhas += not ok
            print(f"{'PASS' if ok else 'FAIL'}  {nome}" + (f"  -> {detalhe}" if detalhe and not ok else ""))

        relatar("SheetJS carregado", pagina.evaluate("!!window.XLSX"))

        for nome, arquivo, classe, trecho, extras in CASOS:
            texto, classes = executar_caso(pagina, arquivo, INICIO, DURACAO)
            ok = trecho in texto and classe in classes.split()
            relatar(nome, ok, f"mensagem {texto!r} (classe {classes!r}), esperado {trecho!r}")
            for seletor, esperado in extras:
                conteudo = pagina.locator(seletor).inner_text().replace("\xa0", " ")
                relatar(f"  {nome}: {seletor} contém {esperado!r}", esperado in conteudo, f"obtido {conteudo!r}")

        # Tabela do galpão (início 04/01/2027, duração 5)
        executar_caso(pagina, EXEMPLO, INICIO, DURACAO)
        linhas = pagina.locator("#tabela tbody tr")
        relatar("tabela tem 52 linhas", linhas.count() == 52, f"obtido {linhas.count()}")
        primeira = linhas.nth(1).inner_text().replace("\t", " | ")  # 1.1, mobilização
        relatar("tarefa 1.1 vai de 04/01/2027 a 08/01/2027", "04/01/2027" in primeira and "08/01/2027" in primeira, primeira)
        resumo_raiz = linhas.nth(0).inner_text()
        relatar("grupo 1 começa em 04/01/2027", "04/01/2027" in resumo_raiz, resumo_raiz)

        for nome, inicio, duracao, extras in CASOS_AGENDA:
            executar_caso(pagina, EXEMPLO, inicio, duracao)
            for seletor, esperado in extras:
                conteudo = pagina.locator(seletor).inner_text()
                relatar(f"{nome}: {seletor} = {esperado}", esperado in conteudo, f"obtido {conteudo!r}")

        # Resumo da tela e avisos (centavos.xlsx: o grupo declara R$ 999,00 mas a soma dos itens difere)
        executar_caso(pagina, TESTES / "centavos.xlsx", INICIO, DURACAO)
        avisos = pagina.locator("#avisos").inner_text()
        relatar("avisos aparecem na tela", "Item 1: Valor Total R$ 999,00 difere da soma dos subitens R$ 1.234,86" in avisos, avisos)
        executar_caso(pagina, EXEMPLO, INICIO, DURACAO)
        relatar("galpão sem avisos", pagina.locator("#avisos").count() == 0)
        for seletor, esperado in [("#n-tarefas", "52"), ("#folhas", "41"), ("#dias-uteis", "205"),
                                  ("#termino", "15/10/2027"), ("#custo-total", "R$ 2.522.288,00")]:
            valor = pagina.locator(seletor).inner_text().replace("\xa0", " ")
            relatar(f"resumo: {seletor} = {esperado}", valor == esperado, valor)

        # XML: bem formado e com os totais esperados
        executar_caso(pagina, EXEMPLO, INICIO, DURACAO)
        resultado = pagina.evaluate(
            """() => {
                const xml = document.getElementById('xml-previa').value;
                const doc = new DOMParser().parseFromString(xml, 'application/xml');
                const folhas = [...doc.getElementsByTagName('Task')];
                return {
                    erro: doc.getElementsByTagName('parsererror').length,
                    tarefas: folhas.length,
                    custoFolhas: folhas
                        .filter(t => t.getElementsByTagName('Summary')[0].textContent === '0')
                        .reduce((s, t) => s + Number(t.getElementsByTagName('Cost')[0].textContent), 0),
                    inicio: doc.getElementsByTagName('StartDate')[0].textContent,
                    fim: doc.getElementsByTagName('FinishDate')[0].textContent,
                    deslocado: /Z<|[+-]\\d\\d:\\d\\d<\\/(Start|Finish)/.test(xml),
                };
            }"""
        )
        relatar("XML bem formado", resultado["erro"] == 0, str(resultado))
        relatar("XML tem 52 tarefas", resultado["tarefas"] == 52, str(resultado["tarefas"]))
        relatar("XML: custo das folhas = 252228800 centavos", resultado["custoFolhas"] == 252228800, str(resultado["custoFolhas"]))
        relatar("XML: início 2027-01-04T08:00:00", resultado["inicio"] == "2027-01-04T08:00:00", resultado["inicio"])
        relatar("XML: término 2027-10-15T17:00:00", resultado["fim"] == "2027-10-15T17:00:00", resultado["fim"])
        xml_texto = pagina.locator("#xml-previa").input_value()
        relatar("XML: Estimated=0 em todas as tarefas", xml_texto.count("<Estimated>0</Estimated>") == 52 and "<Estimated>1<" not in xml_texto)
        relatar("XML: datas sem fuso (sem Z nem +hh:mm)", not resultado["deslocado"])

        # Comparação semântica com o XML gerado pelo script Python do freelance-kit
        with pagina.expect_download() as download:
            pagina.click("#baixar-xml")
        SAIDA_SITE.parent.mkdir(parents=True, exist_ok=True)
        relatar(
            "download: nome cronograma_galpao_ficticio.xml",
            download.value.suggested_filename == "cronograma_galpao_ficticio.xml",
            download.value.suggested_filename,
        )
        download.value.save_as(SAIDA_SITE)
        if not SCRIPT_PYTHON or not SCRIPT_PYTHON.exists():
            print("SKIP  comparação semântica com o Python (defina FREELANCE_KIT com a pasta do freelance-kit)")
        else:
            gerar_referencia()
            divergencias, r = comparar(SAIDA_SITE, SAIDA_REF)
            print(
                f"      comparação: {r['tarefas']} tarefas, custo {r['custo_centavos']} centavos, "
                f"término {r['termino']}, {len(divergencias)} divergência(s)"
            )
            for d in divergencias[:20]:
                print(f"        - {d}")
            relatar("comparação semântica com o Python: 0 divergências", not divergencias)
            relatar("comparação: 52 tarefas", r["tarefas"] == 52, str(r["tarefas"]))
            relatar("comparação: custo R$ 2.522.288,00", r["custo_centavos"] == 252228800, str(r["custo_centavos"]))
            relatar("comparação: término 15/10/2027", r["termino"].startswith("2027-10-15"), r["termino"])

        # Página inicial (etapa 8)
        pagina.goto(URL)
        relatar("título da aba", pagina.title() == "CronoObra — Orçamento para Cronograma MS Project", pagina.title())
        relatar("h1", pagina.locator("h1").inner_text() == "CronoObra — Orçamento para Cronograma MS Project")
        relatar("aviso do SheetJS oculto quando carrega", not pagina.locator("#status").is_visible())
        corpo = pagina.locator("body").inner_text()
        relatar("colunas obrigatórias na tela", "Colunas obrigatórias: Item, Descrição, Unidade, Quantidade, Valor Total." in corpo)
        relatar("rodapé", "Seus dados não saem do navegador · Lauro — Planejamento de Obras" in corpo)
        relatar("link da planilha de exemplo", pagina.locator("a[href='exemplos/orcamento_galpao_ficticio.xlsx']").count() == 1)

        # Se o SheetJS falhar, o erro precisa aparecer (página separada: o erro de rede não conta no Console)
        pagina_sem_lib = navegador.new_page()
        pagina_sem_lib.route("**/vendor/xlsx.full.min.js", lambda rota: rota.abort())
        pagina_sem_lib.goto(URL)
        relatar("erro do SheetJS visível quando falha", pagina_sem_lib.locator("#status").is_visible() and "SheetJS" in pagina_sem_lib.locator("#status").inner_text())
        pagina_sem_lib.close()

        relatar("sem erros no Console", not erros_console, "; ".join(erros_console))
        navegador.close()

    print(f"\n{'TUDO PASSOU' if not falhas else f'{falhas} FALHA(S)'}")
    return 1 if falhas else 0


if __name__ == "__main__":
    sys.exit(main())
