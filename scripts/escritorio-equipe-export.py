#!/usr/bin/env python3
"""Exporta id, nome e estado dos agentes do OpenBot para o escritório online (ala B).

Uso: escritorio-equipe-export.py <saida.json>   |   --teste
Banco aberto só para leitura (OPENBOT_DB); lê só id, nome e status das entregas.
"""
import json, os, sqlite3, sys, tempfile
from datetime import datetime, timezone

DB = os.environ.get("OPENBOT_DB", "/home/orq/.config/OpenBot/openbot.db")


def estado(rodando, esperando):
    return "trabalhando" if rodando else "esperando" if esperando else "parado"


def ler():
    con = sqlite3.connect(f"file:{DB}?mode=ro", uri=True)
    try:
        rodando = {r[0] for r in con.execute(
            "select recipient_agent_id from projection_deliveries where status='running'")}
        esperando = {r[0] for r in con.execute("select agent_id from agent_waits where woken_at is null")}
        return [{"id": aid, "nome": nome, "estado": estado(aid in rodando, aid in esperando)}
                for aid, nome in con.execute("select agent_id, agent_json->>'name' from projection_agents")]
    finally:
        con.close()


def main():
    if sys.argv[1:] == ["--teste"]:
        assert estado(False, False) == "parado"
        assert estado(False, True) == "esperando"
        assert estado(True, True) == "trabalhando"
        print("ok")
        return
    if sys.argv[1:] in (["--help"], ["-h"]):
        print(__doc__)
        return
    if len(sys.argv) != 2 or sys.argv[1].startswith("-"):
        print(__doc__, file=sys.stderr)
        sys.exit(2)
    saida = os.path.abspath(sys.argv[1])
    os.makedirs(os.path.dirname(saida), exist_ok=True)
    doc = {"em": datetime.now(timezone.utc).isoformat(timespec="seconds"), "agentes": ler()}
    fd, tmp = tempfile.mkstemp(dir=os.path.dirname(saida), suffix=".tmp")
    with os.fdopen(fd, "w") as f:
        json.dump(doc, f, ensure_ascii=False)
    os.chmod(tmp, 0o644)
    os.replace(tmp, saida)


main()
