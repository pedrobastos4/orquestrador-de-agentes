"""Plano, uso e horário de renovação de cada IA, lidos da conta de quem está usando. Nada aqui é estimado."""
import json
import os
import re
import shutil
import subprocess
import sys
import threading
import time
import urllib.request
from datetime import datetime, timedelta

SEM_JANELA = getattr(subprocess, "CREATE_NO_WINDOW", 0)
MESES = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"]
NOMES = {"five_hour": "Janela de 5 horas", "seven_day": "Semana", "seven_day_opus": "Semana, só Opus", "seven_day_sonnet": "Semana, só Sonnet"}


def janela(chave, nome, usado, renova):
    return {"chave": chave, "nome": nome, "usado": max(0.0, min(1.0, float(usado))), "renova": int(renova) if renova else None}


# ---------- Claude ----------
def janelas_do_evento(info):
    """O Claude Code manda isto junto de cada resposta. "utilization" vai de 0 a 1 e "resetsAt" é em segundos."""
    todas = info.get("unifiedWindows")
    if not isinstance(todas, dict):
        return []
    return [janela(k, NOMES[k], v["utilization"], v.get("resetsAt")) for k, v in todas.items()
            if k in NOMES and isinstance(v, dict) and isinstance(v.get("utilization"), (int, float))]


def horario(texto, agora=None):
    """Lê "Dec 29 at 5pm", "Dec 29, 5:30pm" ou "5pm", no horário deste computador."""
    agora = agora or datetime.now()
    h = re.search(r"\b(\d{1,2})(?::(\d\d))?\s*([ap])m\b", texto, re.I)
    if not h:
        return None
    hora, minuto = int(h[1]) % 12 + (12 if h[3].lower() == "p" else 0), int(h[2] or 0)
    d = re.search(r"\b([A-Z][a-z]{2})[a-z]*\s+(\d{1,2})\b", texto)
    try:
        if d and d[1].lower() in MESES:
            r = datetime(agora.year, MESES.index(d[1].lower()) + 1, int(d[2]), hora, minuto)
            if r < agora - timedelta(days=60):
                r = r.replace(year=r.year + 1)
        else:
            r = agora.replace(hour=hora, minute=minuto, second=0, microsecond=0)
            if r < agora:
                r += timedelta(days=1)
    except ValueError:
        return None
    return int(r.timestamp())


def janelas_do_texto(texto):
    """Resposta do comando /usage, que não gasta uso. É texto para gente ler, então o que não for reconhecido fica de fora."""
    r = []
    for nome, pct, resto in re.findall(r"^\W*(Current [^:\n]+?):?\s+(\d+(?:\.\d+)?)% used(.*)$", texto, re.M):
        n = nome.lower()
        k = "five_hour" if "session" in n else "seven_day_opus" if "opus" in n else "seven_day_sonnet" if "sonnet" in n else "seven_day" if "all models" in n else None
        if k:
            r.append(janela(k, NOMES[k], float(pct) / 100, horario(resto)))
    return r


def ler_claude(comando, ambiente, pasta):
    try:
        p = subprocess.run(comando + ["-p", "/usage", "--safe-mode", "--strict-mcp-config", "--no-session-persistence"], cwd=pasta, env=ambiente,
                           capture_output=True, text=True, encoding="utf-8", errors="replace", timeout=40, creationflags=SEM_JANELA, stdin=subprocess.DEVNULL)
        return janelas_do_texto(p.stdout)
    except (OSError, subprocess.TimeoutExpired):
        return []


# ---------- ChatGPT, pelo Codex ----------
_codex = None


def comando_codex():
    global _codex
    if _codex:
        return _codex
    c = os.environ.get("TIME_CODEX")
    if c:
        _codex = [sys.executable, c] if c.endswith(".py") else [c]
        return _codex
    c = shutil.which("codex")
    if not c and os.name == "nt":  # o aplicativo da Microsoft Store traz o programa dentro dele
        try:
            r = subprocess.run(["powershell", "-NoProfile", "-Command", "(Get-AppxPackage OpenAI.Codex).InstallLocation"],
                               capture_output=True, text=True, timeout=30, creationflags=SEM_JANELA, stdin=subprocess.DEVNULL)
            achado = os.path.join(r.stdout.strip(), "app", "resources", "codex.exe") if r.stdout.strip() else ""
            c = achado if os.path.isfile(achado) else None
        except (OSError, subprocess.TimeoutExpired):
            c = None
    _codex = [c] if c else None
    return _codex


def nome_da_janela(minutos):
    if not minutos:
        return "Limite"
    for total, nome in ((10080, "Semana"), (1440, "Dia")):
        if minutos == total:
            return nome
    if minutos >= 40000:
        return "Mês"
    return f"Janela de {minutos // 60} horas" if minutos >= 120 else f"Janela de {minutos} minutos"


def ler_chatgpt(ambiente):
    c = comando_codex()
    if not c:
        return {"situacao": "instalar", "plano": None, "janelas": []}
    pedidos = [{"method": "initialize", "id": 0, "params": {"clientInfo": {"name": "time_de_agentes", "title": "Time de agentes", "version": "1.0.0"}}},
               {"method": "initialized", "params": {}}, {"method": "account/read", "id": 1, "params": {"refreshToken": False}},
               {"method": "account/rateLimits/read", "id": 2}]
    p = subprocess.Popen(c + ["app-server"], env=ambiente, stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL,
                         text=True, encoding="utf-8", errors="replace", creationflags=SEM_JANELA)
    relogio = threading.Timer(25, p.kill)
    relogio.start()
    respostas = {}
    try:
        p.stdin.write("".join(json.dumps(x) + "\n" for x in pedidos))
        p.stdin.flush()
        for linha in p.stdout:
            try:
                d = json.loads(linha)
            except ValueError:
                continue
            if d.get("id") in (1, 2) and ("result" in d or "error" in d):
                respostas[d["id"]] = d.get("result") or {}
                if len(respostas) == 2:
                    break
    finally:
        relogio.cancel()
        p.kill()
        p.wait()
    if 1 not in respostas:
        raise RuntimeError("O Codex não respondeu.")
    conta = respostas[1].get("account")
    if not conta:
        return {"situacao": "entrar", "plano": None, "janelas": []}
    limites = respostas.get(2, {})
    principal = limites.get("rateLimits") or {}
    r = []
    for parte in ("primary", "secondary"):
        j = principal.get(parte)
        if j and isinstance(j.get("usedPercent"), (int, float)):
            r.append(janela(parte, nome_da_janela(j.get("windowDurationMins")), j["usedPercent"] / 100, j.get("resetsAt")))
    # Só o plano sai daqui: o e-mail da conta não vai para a página nem para o disco.
    return {"situacao": "ligada", "plano": conta.get("planType") or ("api" if conta.get("type") == "apiKey" else None), "janelas": r}


# ---------- DeepSeek ----------
def ler_deepseek():
    """O DeepSeek não tem plano nem renovação: é saldo pré-pago."""
    chave = os.environ.get("DEEPSEEK_API_KEY")
    if not chave:
        return {"situacao": "chave", "plano": None, "janelas": [], "saldos": []}
    endereco = os.environ.get("TIME_DEEPSEEK", "https://api.deepseek.com") + "/user/balance"
    with urllib.request.urlopen(urllib.request.Request(endereco, headers={"Authorization": f"Bearer {chave}"}), timeout=20) as r:
        d = json.load(r)
    return {"situacao": "ligada", "plano": "saldo", "janelas": [],
            "saldos": [{"moeda": s["currency"], "valor": float(s["total_balance"])} for s in d.get("balance_infos", [])]}


def quando(segundos):
    """Hora de renovação por extenso, para as mensagens."""
    d, hoje = datetime.fromtimestamp(segundos), datetime.now().date()
    dia = "hoje" if d.date() == hoje else "amanhã" if d.date() == hoje + timedelta(days=1) else d.strftime("dia %d/%m")
    return f"{dia} às {d:%H:%M}"


def agora():
    return int(time.time())
