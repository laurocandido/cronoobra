"""Compara semanticamente dois XMLs MSPDI (site x script Python do freelance-kit).

Uso: python tools/comparar.py site.xml referencia.xml

Compara cabeçalho do projeto, calendário e, tarefa a tarefa, todos os campos (UID, nome,
OutlineLevel, Start/Finish, Duration, Cost, predecessoras...). Ignora CreationDate, LastSaved,
formatação e espaços. Sai com código 1 se houver qualquer divergência.
"""

import sys
import xml.etree.ElementTree as ET
from pathlib import Path

IGNORAR = {"CreationDate", "LastSaved"}


def local(tag: str) -> str:
    return tag.rsplit("}", 1)[-1]


def texto(no: ET.Element) -> str:
    return (no.text or "").strip()


def canonico(no: ET.Element):
    """Árvore canônica: (tag, texto, [filhos]) sem namespace nem espaços."""
    return (
        local(no.tag),
        texto(no),
        [canonico(f) for f in no if local(f.tag) not in IGNORAR],
    )


def campos_tarefa(tarefa: ET.Element) -> dict:
    campos = {}
    vinculos = []
    for filho in tarefa:
        nome = local(filho.tag)
        if nome in IGNORAR:
            continue
        if nome == "PredecessorLink":
            vinculos.append(tuple((local(c.tag), texto(c)) for c in filho))
        else:
            campos[nome] = texto(filho)
    campos["PredecessorLink"] = vinculos
    return campos


def ler(caminho: Path):
    raiz = ET.parse(caminho).getroot()
    projeto = {
        local(f.tag): texto(f)
        for f in raiz
        if local(f.tag) not in IGNORAR | {"Calendars", "Tasks", "Resources", "Assignments"}
    }
    calendarios = [canonico(f) for f in raiz if local(f.tag) == "Calendars"]
    tarefas = [campos_tarefa(t) for t in raiz.iter() if local(t.tag) == "Task"]
    return projeto, calendarios, tarefas


def comparar(site: Path, referencia: Path) -> tuple[list[str], dict]:
    divergencias: list[str] = []
    p_site, c_site, t_site = ler(site)
    p_ref, c_ref, t_ref = ler(referencia)

    for chave in sorted(set(p_site) | set(p_ref)):
        if p_site.get(chave) != p_ref.get(chave):
            divergencias.append(f"Projeto/{chave}: site={p_site.get(chave)!r} python={p_ref.get(chave)!r}")
    if c_site != c_ref:
        divergencias.append("Calendars: diferentes")
    if len(t_site) != len(t_ref):
        divergencias.append(f"Nº de tarefas: site={len(t_site)} python={len(t_ref)}")

    for a, b in zip(t_site, t_ref):
        for chave in sorted(set(a) | set(b)):
            if a.get(chave) != b.get(chave):
                divergencias.append(
                    f"Tarefa UID {b.get('UID')} ({b.get('Name')}) / {chave}: "
                    f"site={a.get(chave)!r} python={b.get(chave)!r}"
                )

    folhas = [t for t in t_site if t.get("Summary") == "0"]
    resumo = {
        "tarefas": len(t_site),
        "folhas": len(folhas),
        "custo_centavos": sum(int(t["Cost"]) for t in folhas),
        "termino": p_site.get("FinishDate", ""),
    }
    return divergencias, resumo


def main() -> int:
    if len(sys.argv) != 3:
        print(__doc__)
        return 2
    divergencias, r = comparar(Path(sys.argv[1]), Path(sys.argv[2]))
    reais = f"{r['custo_centavos'] // 100:,}".replace(",", ".") + f",{r['custo_centavos'] % 100:02d}"
    print(f"Tarefas: {r['tarefas']} ({r['folhas']} folhas) | custo R$ {reais} | término {r['termino']}")
    if divergencias:
        print(f"DIVERGÊNCIAS ({len(divergencias)}):")
        for d in divergencias[:50]:
            print(f"  - {d}")
        return 1
    print("OK: XML do site é semanticamente idêntico ao do script Python")
    return 0


if __name__ == "__main__":
    sys.exit(main())
