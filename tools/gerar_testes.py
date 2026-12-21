"""Gera as planilhas de teste com erro em saida/testes/ (pasta ignorada pelo git)."""

import sys
from pathlib import Path

from openpyxl import Workbook

CABECALHO = ["Item", "Descrição", "Unidade", "Quantidade", "Valor Total"]


def salvar(pasta: Path, nome: str, linhas: list[list]) -> None:
    livro = Workbook()
    for linha in linhas:
        livro.active.append(linha)
    livro.save(pasta / nome)


def gerar(pasta: Path) -> None:
    pasta.mkdir(parents=True, exist_ok=True)
    salvar(pasta, "sem_cabecalho.xlsx", [["a", "b"], ["1", "x"]])
    salvar(pasta, "item_repetido.xlsx", [CABECALHO, ["1", "Grupo", None, None, 10], ["1", "Outro", None, None, 20]])
    salvar(pasta, "item_invalido.xlsx", [CABECALHO, ["1", "Grupo", None, None, 10], ["1.x", "Ruim", "m", 1, 10]])
    salvar(pasta, "sem_descricao.xlsx", [CABECALHO, ["1", None, None, None, 10]])
    salvar(pasta, "vazia.xlsx", [CABECALHO])
    salvar(pasta, "numero_invalido.xlsx", [CABECALHO, ["1", "Grupo", "vb", 1, "abc"]])
    (pasta / "nao_e_xlsx.xlsx").write_text("isto nao e um xlsx", encoding="utf-8")


if __name__ == "__main__":
    gerar(Path(sys.argv[1]) if len(sys.argv) > 1 else Path("saida/testes"))
