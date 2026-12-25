"""Valida o site com um comando: gera as planilhas de teste, sobe o servidor e roda os testes.

Uso: python tools/validar.py [--completo]

--completo: reprova se a comparação com o script Python do freelance-kit for pulada.
O freelance-kit é procurado em FREELANCE_KIT e, sem ela, na pasta ao lado deste projeto.
"""

import os
import socket
import subprocess
import sys
import time
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
PORTA = 8000
KIT = os.environ.get("FREELANCE_KIT") or str(RAIZ.parent / "freelance-kit")


def porta_aberta() -> bool:
    with socket.socket() as s:
        s.settimeout(0.5)
        return s.connect_ex(("127.0.0.1", PORTA)) == 0


def main() -> int:
    if porta_aberta():
        # Outro servidor nessa porta faria o teste avaliar o site errado.
        print(f"ERRO: a porta {PORTA} já está em uso. Feche o outro servidor e rode de novo.")
        return 2
    subprocess.run([sys.executable, "tools/gerar_testes.py"], cwd=RAIZ, check=True)
    servidor = subprocess.Popen(
        [sys.executable, "-m", "http.server", str(PORTA), "--bind", "127.0.0.1"],
        cwd=RAIZ,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )
    try:
        for _ in range(50):
            if porta_aberta():
                break
            time.sleep(0.1)
        else:
            print("ERRO: o servidor local não iniciou.")
            return 2
        teste = subprocess.run(
            [sys.executable, "tools/testar_site.py"],
            cwd=RAIZ,
            env={**os.environ, "PYTHONIOENCODING": "utf-8", "FREELANCE_KIT": KIT},
            stdout=subprocess.PIPE,
            stderr=subprocess.STDOUT,
            encoding="utf-8",
        )
    finally:
        servidor.terminate()
        servidor.wait()

    print(teste.stdout)
    linhas = teste.stdout.splitlines()
    total = {r: sum(linha.startswith(r) for linha in linhas) for r in ("PASS", "FAIL", "SKIP")}
    print(" | ".join(f"{r}: {n}" for r, n in total.items()))
    if teste.returncode:
        print("REPROVADO")
        return 1
    if total["SKIP"]:
        print("PARCIAL: a comparação com o script Python não foi feita (freelance-kit não encontrado).")
        return 1 if "--completo" in sys.argv else 0
    print("APROVADO")
    return 0


if __name__ == "__main__":
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    sys.exit(main())
