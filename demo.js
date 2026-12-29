// Modo demonstração: imita o servidor com respostas prontas, para a página funcionar sem instalar nada.
// Usa as mesmas ações e o mesmo formato de estado do servidor.py.
function criarDemo(receber) {
  let n = 0, versao = 1, missao = MISSOES[0];
  const e = { modo: "demo", falta: null, projeto: "demonstracao", pasta: "", agentes: structuredClone(TIME.agentes), tarefas: [], conversa: [], pensando: false };
  // Números de exemplo, sempre com horários no futuro.
  const daqui = (h) => Math.floor(Date.now() / 1000 + h * 3600);
  const janela = (nome, usado, h) => ({ chave: nome, nome, usado, renova: daqui(h) });
  e.uso = {
    claude: { situacao: "ligada", plano: "max", janelas: [janela("Janela de 5 horas", 0.42, 2.2), janela("Semana", 0.27, 78)] },
    chatgpt: { situacao: "ligada", plano: "plus", janelas: [janela("Janela de 5 horas", 0.83, 0.7), janela("Semana", 0.55, 101)] },
    opencode: { situacao: "ligada", plano: "saldo", janelas: [], saldos: [{ moeda: "USD", valor: 7.4 }] },
  };
  const avisar = () => receber({ ...structuredClone(e), versao: ++versao });
  const falar = (de, para, texto, tipo = "") => e.conversa.push({ id: ++n, de, para, texto, tipo });
  const espera = (ms) => new Promise((r) => setTimeout(r, ms));
  const nome = (id) => e.agentes[id]?.nome;

  const pagina = (paragrafos) => `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${missao.manchete}</title>
<style>
  body { margin: 0; font: 18px/1.6 system-ui, sans-serif; color: #1d1a18; background: #fff; }
  main { max-width: 620px; margin: auto; padding: 24px; }
  svg { width: 100%; max-height: 300px; border-radius: 14px; display: block; }
  h1 { color: ${missao.cor}; font-size: 2.1em; line-height: 1.1; }
  a { display: block; text-align: center; padding: 15px; border-radius: 10px; background: ${missao.cor}; color: #fff; font-weight: 700; text-decoration: none; }
</style>
</head>
<body>
<main>
  ${ARTES[missao.id]}
  <h1>${missao.manchete}</h1>
${paragrafos.map((p) => `  <p>${p}</p>`).join("\n")}
  <a href="#">${missao.botao}</a>
</main>
</body>
</html>`;
  const textoMd = (ps) => `# ${missao.manchete}\n\n${ps.join("\n\n")}\n\nBotão: ${missao.botao}\n`;
  const versaoDoTexto = (t) => {
    const p = (t.pedidos.at(-1) || "").toLowerCase();
    return /curt|menor/.test(p) ? missao.curto : /informal|leve|divertid/.test(p) ? missao.informal : missao.paragrafos;
  };
  const roteiro = {
    pesquisador: () => ({ texto: "Separei três fatos que o time pode usar com segurança.", arquivos: [{ nome: "pesquisa.md", conteudo: missao.fatos.map((f) => `- ${f}`).join("\n") }] }),
    redator: (t) => ({ texto: "Texto da página, com manchete, três blocos e um botão.", arquivos: [{ nome: "texto.md", conteudo: textoMd(t.pedidos.length ? versaoDoTexto(t) : missao.paragrafos.map((p, i) => (i === missao.erro.p ? missao.erro.texto : p))) }] }),
    designer: () => ({ texto: `Arte pronta. A cor principal é ${missao.cor}.`, arquivos: [{ nome: "arte.svg", conteudo: ARTES[missao.id] }] }),
    frontend: (t) => {
      const r = e.tarefas.find((x) => x.agente === "redator");
      return { texto: "Página montada em um arquivo só, pronta para celular e computador.", arquivos: [{ nome: "index.html", conteudo: pagina(t.pedidos.length ? versaoDoTexto(t) : r ? versaoDoTexto(r) : missao.paragrafos) }] };
    },
  };
  const pareceres = { pesquisador: "Os três fatos estão claros.", redator: "O texto agora só usa o que está na pesquisa.", designer: "A arte combina com o tema e lê bem em tela pequena.", frontend: "A página usa o texto e a arte que você aprovou." };

  async function planejar(texto) {
    e.pensando = true;
    avisar();
    await espera(1300);
    e.pensando = false;
    const t = texto.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    const achou = /cafe/.test(t) ? 0 : /python/.test(t) ? 1 : /barb/.test(t) ? 2 : -1;
    if (achou < 0) {
      falar("lider", "você", "Aqui na demonstração eu só tenho três exemplos prontos: cafeteria, curso de Python e barbearia. Instalado no seu computador, eu atendo qualquer pedido.");
      return avisar();
    }
    if (e.tarefas.some((x) => !["concluida", "recusada"].includes(x.estado))) {
      falar("lider", "você", "Ainda temos tarefas abertas. Termine essas, ou comece um projeto novo.");
      return avisar();
    }
    missao = MISSOES[achou];
    e.tarefas = [];
    const nova = (titulo, agente, descricao, depende = []) => {
      const id = "T" + ++n;
      e.tarefas.push({ id, titulo, agente, descricao, depende, estado: "proposta", texto: "", arquivos: [], parecer: null, pedidos: [], erro: "", parcial: "", voltas: 0 });
      return id;
    };
    const a = nova("Pesquisar o tema", "pesquisador", `${missao.objetivo} Levante três fatos simples e confiáveis para usar no texto.`);
    const b = nova("Escrever o texto", "redator", "Escreva a manchete, três blocos curtos e a frase do botão, usando só os fatos da pesquisa.", [a]);
    const c = nova("Criar a arte", "designer", "Crie uma ilustração simples em SVG e escolha a cor principal da página.");
    nova("Montar a página", "frontend", "Monte a página em um HTML só, com o texto e a arte aprovados. Precisa funcionar bem no celular.", [b, c]);
    falar("lider", "você", "Montei quatro tarefas para o time. Dá uma olhada e libera as que você quiser.");
    avisar();
  }

  async function trabalhar(t) {
    while (true) {
      const r = roteiro[t.agente](t), tudo = r.texto + "\n" + r.arquivos.map((a) => a.conteudo).join("\n");
      const desistiu = () => !e.tarefas.includes(t) || t.estado !== "fazendo";
      for (let i = 1; i <= 24; i++) {
        await espera(120);
        if (desistiu()) return distribuir();
        t.parcial = tudo.slice(0, Math.ceil((tudo.length * i) / 24));
        avisar();
      }
      const pedido = t.pedidos.at(-1);
      if (pedido && pedido !== missao.problema && !(["redator", "frontend"].includes(t.agente) && /curt|menor|informal|leve|divertid/i.test(pedido)))
        r.texto += " Na demonstração, só os pedidos de texto mais curto ou mais informal mudam a entrega.";
      Object.assign(t, r, { parcial: "", estado: "conferindo" });
      falar(t.agente, "lider", `Terminei: ${t.titulo}.`);
      avisar();
      await espera(1500);
      if (!e.tarefas.includes(t) || t.estado !== "conferindo") return distribuir();
      if (t.agente === "redator" && !t.pedidos.length) {
        t.pedidos.push(missao.problema);
        t.estado = "fazendo";
        falar("lider", t.agente, missao.problema, "devolvida");
        avisar();
        continue;
      }
      t.parecer = { ok: true, texto: pareceres[t.agente] };
      t.estado = "aprovar";
      falar("lider", "você", `O ${nome(t.agente)} terminou: ${t.titulo}. Está esperando a sua aprovação.`);
      return distribuir();
    }
  }
  function distribuir() {
    const estado = (id) => e.tarefas.find((t) => t.id === id)?.estado;
    for (const t of e.tarefas) {
      if (t.estado !== "fila" || t.depende.some((d) => !["concluida", "recusada"].includes(estado(d)))) continue;
      t.estado = "fazendo";
      falar("lider", t.agente, `Pode começar: ${t.titulo}.`);
      trabalhar(t);
    }
    avisar();
  }
  const acoes = {
    ordem(d) { falar("você", "lider", d.texto); planejar(d.texto); },
    liberar(d, t) { if (d.descricao) t.descricao = d.descricao; t.estado = "fila"; },
    liberar_todas(d) { for (const t of e.tarefas) if (t.estado === "proposta" && d.ids.includes(t.id)) t.estado = "fila"; },
    aprovar(d, t) {
      t.estado = "concluida";
      falar("você", "lider", `Aprovei: ${t.titulo}.`);
      if (e.tarefas.every((x) => ["concluida", "recusada"].includes(x.estado))) falar("lider", "você", "Tudo aprovado. O projeto está pronto.");
    },
    mudar(d, t) { t.pedidos.push(d.texto); t.estado = "fila"; t.parecer = null; falar("você", t.agente, d.texto, "devolvida"); },
    recusar(d, t) { t.estado = "recusada"; },
    refazer(d, t) { t.estado = "fila"; t.erro = ""; },
    parar() { for (const t of e.tarefas) if (["fila", "fazendo", "conferindo"].includes(t.estado)) Object.assign(t, { estado: "erro", erro: "Você parou esta tarefa.", parcial: "" }); },
    modelo(d) { e.agentes[d.agente].modelo = d.modelo; },
    agente_novo(d) { e.agentes["extra" + ++n] = { nome: d.nome, funcao: d.funcao, modelo: d.modelo, extra: true }; },
    agente_remover(d) { delete e.agentes[d.agente]; },
    novo_projeto() { e.tarefas = []; e.conversa = []; },
  };
  setTimeout(avisar);
  return {
    async acao(tipo, d = {}) { acoes[tipo](d, e.tarefas.find((t) => t.id === d.id)); distribuir(); },
    async arquivo(id, i) { return e.tarefas.find((t) => t.id === id).arquivos[i].conteudo; },
    async previa(quadro, id, i) { quadro.srcdoc = await this.arquivo(id, i); },
  };
}
