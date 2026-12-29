"""Voz do orquestrador: Supertonic 3, de código aberto. Roda neste computador, sem conta, sem chave e sem internet."""
import hashlib
import io
import json
import os
import re
import shutil
import subprocess
import sys
import threading
import urllib.request
import wave
from pathlib import Path

PASTA = Path(os.environ.get("TIME_VOZ", Path.home() / ".orquestrador-de-agentes" / "voz"))
PACOTE = "supertonic==1.3.1"
# Versão fixa do modelo: o que foi testado é exatamente o que é baixado.
ORIGEM = "https://huggingface.co/Supertone/supertonic-3/resolve/3cadd1ee6394adea1bd021217a0e650ede09a323/"
GRANDES = {
    "onnx/duration_predictor.onnx": ("c3eb91414d5ff8a7a239b7fe9e34e7e2bf8a8140d8375ffb14718b1c639325db", 3700147),
    "onnx/text_encoder.onnx": ("c7befd5ea8c3119769e8a6c1486c4edc6a3bc8365c67621c881bbb774b9902ff", 36416150),
    "onnx/vector_estimator.onnx": ("883ac868ea0275ef0e991524dc64f16b3c0376efd7c320af6b53f5b780d7c61c", 256534781),
    "onnx/vocoder.onnx": ("085de76dd8e8d5836d6ca66826601f615939218f90e519f70ee8a36ed2a4c4ba", 101424195),
}
VOZES = {
    "M2": "Masculina 1 (bem grave)", "M5": "Masculina 2 (bem grave)", "M3": "Masculina 3 (grave)", "M4": "Masculina 4 (média)", "M1": "Masculina 5 (mais aguda)",
    "F5": "Feminina 1 (grave)", "F3": "Feminina 2 (grave)", "F1": "Feminina 3 (média)", "F4": "Feminina 4 (média)", "F2": "Feminina 5 (mais aguda)",
}
PADRAO = "M1"
PEQUENOS = ["LICENSE", "config.json", "onnx/tts.json", "onnx/unicode_indexer.json", *(f"voice_styles/{v}.json" for v in VOZES)]
GUARDADOS = 100  # frases repetidas saem do disco, na hora


# ---------- texto para fala ----------
UNIDADES = ("zero um dois três quatro cinco seis sete oito nove dez onze doze treze quatorze quinze "
            "dezesseis dezessete dezoito dezenove").split()
DEZENAS = "vinte trinta quarenta cinquenta sessenta setenta oitenta noventa".split()
CENTENAS = "cento duzentos trezentos quatrocentos quinhentos seiscentos setecentos oitocentos novecentos".split()
MESES = "janeiro fevereiro março abril maio junho julho agosto setembro outubro novembro dezembro".split()


def por_extenso(n):
    if n < 20:
        return UNIDADES[n]
    if n < 100:
        return DEZENAS[n // 10 - 2] + (f" e {UNIDADES[n % 10]}" if n % 10 else "")
    if n == 100:
        return "cem"
    if n < 1000:
        return CENTENAS[n // 100 - 1] + (f" e {por_extenso(n % 100)}" if n % 100 else "")
    if n < 1_000_000:
        mil, resto = divmod(n, 1000)
        liga = " e " if resto <= 100 or resto % 100 == 0 else " "
        return ("mil" if mil == 1 else por_extenso(mil) + " mil") + (liga + por_extenso(resto) if resto else "")
    return " ".join(UNIDADES[int(d)] for d in str(n))


def _hora(m):
    h, minutos = int(m[1]), int(m[2])
    if h > 23 or minutos > 59:
        return m[0]
    horas = re.sub(r"um$", "uma", re.sub(r"dois$", "duas", por_extenso(h)))
    return horas + (f" e {por_extenso(minutos)}" if minutos else " hora" if h < 2 else " horas")


def _data(m):
    d, mes = int(m[1]), int(m[2])
    return f"{'primeiro' if d == 1 else por_extenso(d)} de {MESES[mes - 1]}" if 1 <= d <= 31 and 1 <= mes <= 12 else m[0]


def para_falar(t):
    """Números, horas e siglas por extenso: assim a voz não erra a leitura."""
    t = re.sub(r"https?://\S+", "o link", t)
    t = re.sub(r"[*_`#<>|~]+", " ", t)
    t = re.sub(r"\b(\d{1,2}):(\d{2})\b", _hora, t)
    t = re.sub(r"\b(\d{1,2})/(\d{1,2})\b", _data, t)
    t = re.sub(r"GPT-?", " gê pê tê ", t)
    t = re.sub(r"(\d)\s*%", r"\1 por cento", t)
    t = re.sub(r"(?<=\d)\.(?=\d{3}\b)", "", t)
    t = re.sub(r"(\d+)([.,])(\d+)", lambda m: f"{por_extenso(int(m[1]))} {'ponto' if m[2] == '.' else 'vírgula'} {por_extenso(int(m[3]))}", t)
    t = re.sub(r"\d+", lambda m: f" {por_extenso(int(m[0]))} ", t)
    return re.sub(r"\s+([.,;:!?])", r"\1", re.sub(r"\s+", " ", t)).strip()


# ---------- voz ----------
class Fala:
    def __init__(self, dados, avisar):
        self.arquivo, self.audios, self.avisar = dados / "voz.json", dados / "audios", avisar
        self.trava, self.baixando = threading.Lock(), threading.Lock()  # uma fala por vez, um download por vez
        self.motor = None
        voz = PADRAO
        try:
            voz = json.loads(self.arquivo.read_text(encoding="utf-8"))["voz"]
        except (OSError, ValueError, KeyError, TypeError):
            pass
        self.estado = {"situacao": "pronta" if (PASTA / "pronta").is_file() else "falta", "progresso": 0,
                       "voz": voz if voz in VOZES else PADRAO, "vozes": VOZES, "erro": None}

    def _mudar(self, **novo):
        if any(self.estado.get(k) != v for k, v in novo.items()):
            self.estado = {**self.estado, **novo}
            self.avisar()

    def _ligar(self):
        """Carrega o modelo na primeira vez. Os pacotes ficam em uma pasta só dele, fora do Python da pessoa."""
        if not self.motor:
            pacotes = str(PASTA / "pacotes")
            if pacotes not in sys.path:
                sys.path.append(pacotes)
            from supertonic import TTS
            self.motor = TTS(model_dir=PASTA / "modelo", auto_download=False)
        return self.motor

    def preparar(self):
        """Ao abrir o programa, deixa a voz carregada para a primeira frase sair rápido."""
        if self.estado["situacao"] != "pronta":
            return
        try:
            with self.trava:
                self._ligar()
        except Exception:  # pacote ou modelo estragado: oferece baixar de novo
            self._mudar(situacao="falta", erro="A voz não abriu. Baixe de novo.")

    def escolher(self, voz):
        if not isinstance(voz, str) or voz not in VOZES:
            raise ValueError("Essa voz não existe.")
        self.arquivo.parent.mkdir(parents=True, exist_ok=True)
        self.arquivo.write_text(json.dumps({"voz": voz}), encoding="utf-8")
        self._mudar(voz=voz)

    def audio(self, texto):
        """WAV da frase. Qualquer erro aqui faz a página usar a voz do navegador."""
        if self.estado["situacao"] != "pronta":
            raise ValueError("A voz ainda não foi baixada.")
        texto, voz = para_falar(texto), self.estado["voz"]
        if not re.search(r"\w", texto):
            raise ValueError("Não há nada para falar.")
        arq = self.audios / (hashlib.sha256(f"{PACOTE}|{voz}|{texto}".encode()).hexdigest()[:32] + ".wav")
        with self.trava:
            if arq.is_file():
                os.utime(arq)
                return arq.read_bytes()
            try:
                motor = self._ligar()
                som, _ = motor.synthesize(texto, voice_style=motor.get_voice_style(voice_name=voz), lang="pt")
            except Exception as x:
                raise ValueError("A voz não conseguiu falar esta frase.") from x
            saida = io.BytesIO()
            with wave.open(saida, "wb") as w:
                w.setnchannels(1)
                w.setsampwidth(2)
                w.setframerate(motor.sample_rate)
                w.writeframes((som.squeeze().clip(-1, 1) * 32767).astype("<i2").tobytes())
            self.audios.mkdir(parents=True, exist_ok=True)
            arq.write_bytes(saida.getvalue())
            for velho in sorted(self.audios.glob("*.wav"), key=lambda a: a.stat().st_mtime)[:-GUARDADOS]:
                velho.unlink(missing_ok=True)
        return saida.getvalue()

    # ---------- download ----------
    def baixar(self):
        if self.estado["situacao"] == "pronta" or not self.baixando.acquire(blocking=False):
            return
        self._mudar(situacao="baixando", progresso=0, erro=None)
        threading.Thread(target=self._baixar, daemon=True).start()

    def _baixar(self):
        try:
            modelo, total, feito = PASTA / "modelo", sum(t for _, t in GRANDES.values()), 0
            for nome in [*PEQUENOS, *GRANDES]:
                destino, (certo, _) = modelo / nome, GRANDES.get(nome, (None, 0))
                destino.parent.mkdir(parents=True, exist_ok=True)
                temp, conta = destino.with_name(destino.name + ".parte"), hashlib.sha256()
                with urllib.request.urlopen(ORIGEM + nome, timeout=60) as r, temp.open("wb") as f:
                    while pedaco := r.read(1 << 20):
                        f.write(pedaco)
                        conta.update(pedaco)
                        if certo:
                            feito += len(pedaco)
                            self._mudar(progresso=int(feito / total * 85))
                if certo and conta.hexdigest() != certo:
                    temp.unlink()
                    raise OSError("arquivo diferente do esperado")
                os.replace(temp, destino)
            shutil.rmtree(PASTA / "pacotes", ignore_errors=True)
            subprocess.run([sys.executable, "-m", "pip", "install", "--disable-pip-version-check", "-q", "--only-binary=:all:",
                            "--target", str(PASTA / "pacotes"), PACOTE], check=True, capture_output=True, timeout=900)
            self._mudar(progresso=95)
            with self.trava:
                self._ligar()
            (PASTA / "pronta").touch()
            self._mudar(situacao="pronta", progresso=100)
        except Exception as x:
            print(f"Voz: {x}", file=sys.stderr, flush=True)
            self._mudar(situacao="falta", erro="Não consegui baixar a voz. Confira a internet e tente de novo.")
        finally:
            self.baixando.release()
