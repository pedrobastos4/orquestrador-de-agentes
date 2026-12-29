"""Grava as frases fixas da demonstração em audios/, com a voz do programa. Rode de novo se mudar algum texto falado."""
import hashlib
import io
import json
import re
import shutil
from pathlib import Path

from fala import PADRAO, Fala, para_falar

AQUI = Path(__file__).resolve().parent
SAIDA = AQUI / "audios"


def ler(nome):
    return (AQUI / nome).read_text(encoding="utf-8")


def textos():
    """Tudo que o orquestrador pode dizer na demonstração. Horários e porcentagens mudam, então ficam de fora."""
    linhas = [x for nome in ("voz.js", "app.js", "uso.js") for x in ler(nome).splitlines() if "dizer(" in x]
    linhas += [x for x in ler("demo.js").splitlines() if 'falar("lider", "você"' in x]
    r = [t for x in linhas for t in re.findall(r'"([^"]*[.!?])"', x)]
    r += ["Bom dia!", "Boa tarde!", "Boa noite!"] + [f"Tenho {n} novidades para você. Dá uma olhada nas tarefas." for n in (3, 4)]
    texto = ler("time.js")
    time = json.loads(texto[texto.index("{"):texto.rindex("}") + 1])
    agentes = time["agentes"]
    r += [f"{a['nome']}, no {time['modelos'][a['modelo']]['nome']}." for a in agentes.values()]
    for titulo, agente in re.findall(r'nova\("([^"]+)", "(\w+)"', ler("demo.js")):
        r.append(f"O {agentes[agente]['nome']} terminou: {titulo}. Está esperando a sua aprovação.")
    return r


def main():
    # Mesma divisão em frases da função emFrases, do voz.js.
    frases = dict.fromkeys(f for t in textos() for f in re.split(r"(?<=[.!?:])\s+", t) if re.search(r"\w", f))
    fala = Fala(AQUI / "dados", lambda: None)
    if fala.estado["situacao"] != "pronta":
        raise SystemExit("Antes, baixe a voz pela tela Uso do programa.")
    fala._ligar()
    import soundfile
    shutil.rmtree(SAIDA, ignore_errors=True)
    SAIDA.mkdir()
    indice = {}
    fala.estado["voz"] = PADRAO
    for f in frases:
        som, taxa = soundfile.read(io.BytesIO(fala.audio(f)))
        nome = hashlib.sha256(para_falar(f).encode()).hexdigest()[:12] + ".mp3"
        soundfile.write(SAIDA / nome, som, taxa, format="MP3")
        indice[f] = nome
    (SAIDA / "frases.js").write_text("window.GRAVADAS = " + json.dumps(indice, ensure_ascii=False, indent=1) + ";\n", encoding="utf-8", newline="\n")
    print(len(indice), "frases gravadas")


if __name__ == "__main__":
    main()
