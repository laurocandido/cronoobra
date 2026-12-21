"""Testa o site no Chromium headless. Pré-requisito: python -m http.server 8000 na raiz do projeto.

Uso: python tools/testar_site.py
"""

import sys
from pathlib import Path

from playwright.sync_api import sync_playwright

RAIZ = Path(__file__).resolve().parent.parent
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
            ("#resumo", "52 tarefas"),
            ("#resumo", "41 folhas"),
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
        [("#custo-total", "R$ 1.234,86"), ("#resumo", "4 tarefas")],
    ),
]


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

        relatar("sem erros no Console", not erros_console, "; ".join(erros_console))
        navegador.close()

    print(f"\n{'TUDO PASSOU' if not falhas else f'{falhas} FALHA(S)'}")
    return 1 if falhas else 0


if __name__ == "__main__":
    sys.exit(main())
