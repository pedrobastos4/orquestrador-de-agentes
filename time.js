// Modelos e agentes do time. O servidor lê este arquivo como JSON, então mantenha as aspas e as vírgulas.
const TIME = {
  "provedores": {
    "claude": { "nome": "Claude", "cor": "#ff8a5c" },
    "chatgpt": { "nome": "ChatGPT", "cor": "#2ee6a8" },
    "opencode": { "nome": "OpenCode", "cor": "#7391ff" }
  },
  "modelos": {
    "fable": { "nome": "Fable 5.2", "provedor": "claude", "id": "claude-fable-5-2" },
    "opus56": { "nome": "Opus 5.6", "provedor": "claude", "id": "claude-opus-5-6" },
    "opus55": { "nome": "Opus 5.5", "provedor": "claude", "id": "claude-opus-5-5" },
    "sonnet": { "nome": "Sonnet 5.6", "provedor": "claude", "id": "claude-sonnet-5-6" },
    "haiku": { "nome": "Haiku 5.5", "provedor": "claude", "id": "claude-haiku-5-5" },
    "astra": { "nome": "GPT-6.3 Astra", "provedor": "chatgpt" },
    "sol": { "nome": "GPT-6.2 Sol", "provedor": "chatgpt" },
    "terra": { "nome": "GPT-6.1 Terra", "provedor": "chatgpt" },
    "luna": { "nome": "GPT-6 Luna", "provedor": "chatgpt" },
    "deepseek": { "nome": "DeepSeek V4 Pro", "provedor": "opencode" },
    "deepseekflash": { "nome": "DeepSeek V4.1 Flash", "provedor": "opencode" }
  },
  "agentes": {
    "lider": { "nome": "Orquestrador", "modelo": "fable", "funcao": "Conversa com você, divide o trabalho entre os agentes e confere as entregas." },
    "planejador": { "nome": "Planejador", "modelo": "opus56", "funcao": "Organiza ideias, define etapas e estrutura do que vai ser feito." },
    "pesquisador": { "nome": "Pesquisador", "modelo": "astra", "reserva": "sonnet", "busca": true, "funcao": "Procura informações na internet e diz de onde vieram." },
    "redator": { "nome": "Redator", "modelo": "opus55", "funcao": "Escreve textos claros usando só o que foi pesquisado ou pedido." },
    "revisor": { "nome": "Revisor", "modelo": "sonnet", "funcao": "Revisa textos e código e aponta erros com precisão." },
    "designer": { "nome": "Designer", "modelo": "terra", "reserva": "sonnet", "funcao": "Define cores, tipografia e cria artes em SVG." },
    "frontend": { "nome": "Front-end", "modelo": "sol", "reserva": "opus56", "funcao": "Monta páginas e telas em HTML, CSS e JavaScript." },
    "backend": { "nome": "Back-end", "modelo": "deepseek", "reserva": "sonnet", "funcao": "Escreve a lógica, os dados e as integrações." },
    "testador": { "nome": "Testador", "modelo": "haiku", "funcao": "Lê o que foi feito, procura defeitos e lista o que falta corrigir." }
  }
};
