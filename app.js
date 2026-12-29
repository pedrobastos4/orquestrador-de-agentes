// Tela do Time de agentes. Mostra o estado que vem do servidor (ou da demonstração) e envia as ações da pessoa.
const $ = (id) => document.getElementById(id);
const modeloDe = (id) => TIME.modelos[estado.agentes[id].modelo];
const provedorDe = (id) => (estado.agentes[id] ? modeloDe(id).provedor : "");
const nomeDe = (id) => (id === "você" ? "Você" : estado.agentes[id]?.nome || "Agente removido");

function el(tag, classe, texto) {
  const n = document.createElement(tag);
  if (classe) n.className = classe;
  if (texto !== undefined) n.textContent = texto;
  return n;
}
function botao(texto, acao, classe) {
  const b = el("button", classe, texto);
  b.type = "button";
  b.onclick = acao;
  return b;
}

// Símbolos próprios para reconhecer cada IA de longe. Não são os logotipos oficiais.
const SIMBOLOS = {
  claude: '<path d="M8 1v14M1 8h14M3 3l10 10M13 3 3 13" stroke-width="2"/>',
  chatgpt: '<path d="m8 1.5 5.7 3.25v6.5L8 14.5l-5.7-3.25v-6.5Z" stroke-width="2"/><circle cx="8" cy="8" r="1.8" fill="currentColor"/>',
  opencode: '<path d="M5.5 2h-4v12h4M10.5 2h4v12h-4M6.5 8h3" stroke-width="2"/>',
};
function simbolo(provedor) {
  const s = el("span", `ico ${provedor}`);
  s.innerHTML = `<svg class="icone" viewBox="0 0 16 16" fill="none" stroke="currentColor" aria-hidden="true">${SIMBOLOS[provedor]}</svg>`;
  return s;
}

/* ---------- estado ---------- */
let estado = { modo: "demo", falta: null, agentes: TIME.agentes, tarefas: [], conversa: [], pensando: false, versao: 0,
  uso: Object.fromEntries(Object.keys(TIME.provedores).map((ia) => [ia, { situacao: "lendo", janelas: [] }])) };
let visao = "central"; // central | tarefas | uso
let aba = null; // painel aberto: conversa | novo | agente:ID | tarefa:ID
let backend;
let jaFalado = null; // última mensagem que o orquestrador já disse em voz alta

const ABERTAS = ["fila", "fazendo", "conferindo"];
const tarefasEm = (...nomes) => estado.tarefas.filter((t) => nomes.includes(t.estado));
const suaVez = () => tarefasEm("proposta", "aprovar").length;
const atualDe = (id) => estado.tarefas.find((t) => t.agente === id && ["fazendo", "conferindo"].includes(t.estado));
const trabalhando = () => estado.pensando || tarefasEm(...ABERTAS).length > 0;

const Servidor = {
  async acao(tipo, dados = {}) {
    const r = await fetch("/api/acao", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ tipo, ...dados }) });
    if (!r.ok) throw new Error((await r.json()).erro);
  },
  async arquivo(id, i) {
    const r = await fetch(`/api/arquivo?id=${encodeURIComponent(id)}&n=${i}`);
    if (!r.ok) throw new Error((await r.json()).erro);
    return r.text();
  },
  async previa(quadro, id, i) { quadro.src = `/api/previa?id=${encodeURIComponent(id)}&n=${i}&v=${estado.versao}`; },
};
async function acompanhar() {
  let caiu = false;
  while (true) {
    try {
      const r = await fetch(`/api/estado?v=${caiu ? 0 : estado.versao}`);
      if (r.status === 403) return location.reload(); // o servidor foi reaberto
      if (!r.ok) throw new Error();
      receber(await r.json());
      caiu = false;
    } catch {
      if (!caiu) $("legenda").textContent = "Perdi a ligação com o servidor. Abra o programa de novo.";
      caiu = true;
      await new Promise((ok) => setTimeout(ok, 2000));
    }
  }
}
// Com o servidor local, tudo é real. Aberta sozinha (GitHub Pages ou arquivo), a página vira demonstração.
async function conectar() {
  try {
    if (!location.protocol.startsWith("http")) throw new Error();
    const r = await fetch("/api/estado?v=0");
    if (!r.ok || !r.headers.get("Content-Type")?.includes("json")) throw new Error();
    backend = Servidor;
    receber(await r.json());
    acompanhar();
  } catch {
    if (backend) return;
    backend = criarDemo(receber);
    document.head.append(Object.assign(document.createElement("script"), { src: "audios/frases.js", onload: mostrarSom }));
  }
}
function receber(novo) {
  const antes = estado;
  estado = novo;
  const falas = novo.conversa.filter((c) => c.de === "lider" && c.para === "você"), ultima = falas.at(-1);
  if (jaFalado === null) jaFalado = ultima?.id || 0;
  else if (ultima && ultima.id > jaFalado) {
    // Várias novidades de uma vez viram uma frase só, para a voz não atropelar.
    const novas = falas.filter((c) => c.id > jaFalado);
    jaFalado = ultima.id;
    if (ligado()) dizer(novas.length > 2 ? `Tenho ${novas.length} novidades para você. Dá uma olhada nas tarefas.` : novas.map((c) => c.texto).join(" "));
  }
  // Um plano novo leva direto para a tela onde ele é liberado.
  const conhecidas = new Set(antes.tarefas.map((t) => t.id));
  if (antes.versao && novo.tarefas.some((t) => t.estado === "proposta" && !conhecidas.has(t.id))) { visao = "tarefas"; aba = null; }
  desenhar();
}
const ligado = () => !document.body.classList.contains("desligado");
async function agir(tipo, dados, botaoUsado) {
  if (botaoUsado) botaoUsado.disabled = true;
  try {
    await backend.acao(tipo, dados);
    return true;
  } catch (x) {
    dizer(x.message === "Failed to fetch" ? "Não consegui falar com o servidor." : x.message);
    return false;
  } finally {
    if (botaoUsado) botaoUsado.disabled = false;
  }
}

/* ---------- quadro: posição, zoom e arrasto ---------- */
const LARG = 250, ALT = 128, VAO = 20, NUCLEO = 330, LADO_DIR = 830;
const tamanho = (id) => (id === "lider" ? { w: NUCLEO, h: NUCLEO } : id === "quadro" ? { w: 250, h: 150 } : { w: LARG, h: ALT });
// As janelas do meio ficam mais afastadas, formando um arco em volta do núcleo.
const lugar = (lado, lin) => ({ x: lado * LADO_DIR + ([1, 2].includes(lin) ? 0 : 46) * (lado ? -1 : 1), y: lin * (ALT + VAO) });
const meio = (LADO_DIR + LARG - NUCLEO) / 2;
const pos = { lider: { x: meio, y: 14 }, quadro: { x: meio + (NUCLEO - 250) / 2, y: 422 } };
const vista = { x: 0, y: 0, z: 1 };

function aplicarVista() {
  $("mundo").style.transform = `translate(${vista.x}px, ${vista.y}px) scale(${vista.z})`;
  $("ajustar").hidden = false;
}
function verTudo() {
  if (visao !== "central") return;
  const q = $("quadro"), topo = 24, borda = 22;
  const cs = Object.entries(pos).map(([id, p]) => ({ ...p, x2: p.x + tamanho(id).w, y2: p.y + tamanho(id).h }));
  const x0 = Math.min(...cs.map((c) => c.x)), y0 = Math.min(...cs.map((c) => c.y));
  const w = Math.max(...cs.map((c) => c.x2)) - x0, h = Math.max(...cs.map((c) => c.y2)) - y0;
  const livreX = q.clientWidth - borda * 2, livreY = q.clientHeight - topo - borda;
  vista.z = Math.max(0.35, Math.min(1.25, livreX / w, livreY / h));
  vista.x = borda + (livreX - w * vista.z) / 2 - x0 * vista.z;
  vista.y = topo + (livreY - h * vista.z) / 2 - y0 * vista.z;
  aplicarVista();
  $("ajustar").hidden = true;
}
function zoom(fator, cx = $("quadro").clientWidth / 2, cy = $("quadro").clientHeight / 2) {
  const z = Math.max(0.35, Math.min(2, vista.z * fator));
  vista.x = cx - (cx - vista.x) * (z / vista.z);
  vista.y = cy - (cy - vista.y) * (z / vista.z);
  vista.z = z;
  aplicarVista();
}
const emLista = matchMedia("(max-width: 820px)"); // no celular as janelas viram uma lista

$("quadro").addEventListener("wheel", (ev) => {
  if (emLista.matches) return;
  ev.preventDefault();
  const r = $("quadro").getBoundingClientRect();
  zoom(Math.exp(-ev.deltaY * 0.0012), ev.clientX - r.left, ev.clientY - r.top);
}, { passive: false });

let arrastou = false;
$("quadro").addEventListener("pointerdown", (ev) => {
  arrastou = false;
  if (emLista.matches || ev.button !== 0) return;
  const janela = ev.target.closest(".janela"), id = janela?.dataset.id;
  const alvo = id ? pos[id] : vista, escala = id ? vista.z : 1;
  const ini = { x: ev.clientX, y: ev.clientY, ax: alvo.x, ay: alvo.y };
  const mover = (m) => {
    const dx = m.clientX - ini.x, dy = m.clientY - ini.y;
    if (!arrastou && Math.hypot(dx, dy) < 5) return;
    arrastou = true;
    $("quadro").classList.add("movendo");
    alvo.x = ini.ax + dx / escala;
    alvo.y = ini.ay + dy / escala;
    if (id) { posicionar(id); desenharFios(); $("ajustar").hidden = false; } else aplicarVista();
  };
  const soltar = () => {
    removeEventListener("pointermove", mover);
    removeEventListener("pointerup", soltar);
    removeEventListener("pointercancel", soltar);
    $("quadro").classList.remove("movendo");
    // O clique que o navegador dispara ao soltar não deve abrir a janela; os próximos, sim.
    setTimeout(() => (arrastou = false));
  };
  addEventListener("pointermove", mover);
  addEventListener("pointerup", soltar);
  addEventListener("pointercancel", soltar);
});

/* ---------- central ---------- */
function posicionar(id) {
  const j = $("j-" + id);
  // Cada janela vira de leve para o núcleo, presa pela borda onde o fio chega.
  if (!["lider", "quadro"].includes(id)) j.dataset.lado = pos[id].x + LARG / 2 < pos.lider.x + NUCLEO / 2 ? "esq" : "dir";
  j.style.left = pos[id].x + "px";
  j.style.top = pos[id].y + "px";
}
function abrir(qual) {
  aba = aba === qual ? null : qual;
  desenhar();
  if (aba && emLista.matches) document.querySelector(".lateral").scrollIntoView();
}
function irPara(qual) {
  visao = qual;
  if (visao !== "tarefas" && aba?.startsWith("tarefa:")) aba = null;
  desenhar();
}
function criarJanela(id) {
  const j = el("div", "janela"), cabeca = el("div", "cabeca");
  j.id = "j-" + id;
  j.dataset.id = id;
  j.style.setProperty("--ordem", Object.keys(pos).length);
  j.onclick = () => { if (!arrastou) id === "quadro" ? irPara("tarefas") : abrir("agente:" + id); };
  const nome = botao(id === "quadro" ? "Tarefas" : nomeDe(id));
  if (id === "lider") {
    j.classList.add("nucleo");
    const centro = el("div", "centro");
    centro.append(nome, el("p", "modelo"), el("p", "contagem"), el("span", "sinal"));
    j.insertAdjacentHTML("afterbegin", '<svg class="aneis" viewBox="0 0 240 240" aria-hidden="true"></svg><canvas id="holo" width="640" height="640" aria-hidden="true"></canvas>');
    j.append(centro);
  } else if (id === "quadro") {
    j.classList.add("site");
    cabeca.append(nome);
    j.append(cabeca, el("div", "miolo"));
  } else {
    cabeca.append(el("span", "marca"), nome, el("span", "sinal"));
    j.append(cabeca, el("p", "modelo"), el("ol", "linhas"));
  }
  $("janelas").insertBefore(j, id === "quadro" ? null : $("j-quadro"));
  posicionar(id);
}
// Cria e remove janelas conforme os agentes que existem.
function ajustarJanelas() {
  let mexeu = false;
  for (const id of ["quadro", ...Object.keys(estado.agentes)]) {
    if ($("j-" + id)) continue;
    if (!pos[id]) {
      let n = 0, p;
      do { p = lugar(n % 2, Math.floor(n / 2)); n++; } while (Object.entries(pos).some(([, o]) => Math.abs(o.x - p.x) < LARG && Math.abs(o.y - p.y) < ALT));
      pos[id] = p;
    }
    criarJanela(id);
    mexeu = true;
  }
  for (const id of Object.keys(pos)) {
    if (id === "quadro" || estado.agentes[id]) continue;
    delete pos[id];
    $("j-" + id)?.remove();
    mexeu = true;
  }
  if (mexeu) verTudo();
}

function classeDaLinha(l) {
  if (/^\s*(#|<h\d)/.test(l)) return "cmd";
  return /^\s*[<{}.@]/.test(l) ? "mais" : "";
}
function pintarLinhas(ol, linhas, vazio, escrevendo) {
  ol.replaceChildren(...(linhas.length ? linhas.map((l) => el("li", classeDaLinha(l), l)) : [el("li", "vazia", vazio)]));
  ol.classList.toggle("escrevendo", escrevendo);
}
const linhasDe = (texto) => texto.split("\n").filter((l) => l.trim() && !/^<\/?arquivo/.test(l));

// O estado chega várias vezes por segundo, então só mexe no que mudou.
function mudou(no, chave) {
  if (no.dataset.chave === chave) return false;
  no.dataset.chave = chave;
  return true;
}
function situacaoDe(id) {
  const minhas = estado.tarefas.filter((t) => t.agente === id), tem = (s) => minhas.some((t) => t.estado === s);
  const atual = atualDe(id);
  if (atual) return atual.estado === "conferindo" ? "Em conferência" : "Trabalhando";
  return tem("aprovar") ? "Sua vez" : tem("erro") ? "Parou" : tem("fila") ? "Na fila" : tem("proposta") ? "Sua vez" : tem("concluida") ? "Terminou" : "Livre";
}
function desenharJanelas() {
  desenharNucleo();
  for (const [id, a] of Object.entries(estado.agentes)) {
    if (id === "lider") continue;
    const j = $("j-" + id), m = modeloDe(id), t = atualDe(id), sinal = situacaoDe(id), escolhida = aba === "agente:" + id;
    const ultima = estado.tarefas.filter((x) => x.agente === id).at(-1);
    if (!mudou(j, [a.modelo, sinal, escolhida, t?.parcial.length, ultima?.id, ultima?.estado].join("|"))) continue;
    j.className = `janela ${m.provedor}${t ? " ativa" : ""}${sinal === "Sua vez" ? " espera" : ""}${escolhida ? " escolhida" : ""}`;
    j.querySelector(".marca").replaceChildren(simbolo(m.provedor));
    j.querySelector(".sinal").textContent = sinal;
    j.querySelector(".modelo").textContent = m.nome;
    pintarLinhas(j.querySelector(".linhas"), t?.parcial ? linhasDe(t.parcial).slice(-3) : [], t ? t.titulo : ultima ? ultima.titulo : a.funcao, !!t?.parcial);
  }
  const q = $("j-quadro"), liberar = tarefasEm("proposta").length, aprovar = tarefasEm("aprovar").length;
  if (!mudou(q, [liberar, aprovar, estado.tarefas.length].join("|"))) return;
  q.classList.toggle("espera", liberar + aprovar > 0);
  const miolo = q.querySelector(".miolo");
  miolo.classList.toggle("vazio", !(liberar + aprovar));
  if (liberar + aprovar) {
    const linha = (n, texto) => { const p = el("p", "conta"); p.append(el("b", "", n), texto); return p; };
    miolo.replaceChildren(...[liberar && linha(liberar, "para liberar"), aprovar && linha(aprovar, "para aprovar")].filter(Boolean));
  } else miolo.replaceChildren(estado.tarefas.length ? "Nada esperando você agora." : "O que precisar do seu OK aparece aqui.");
}

function desenharNucleo() {
  const j = $("j-lider"), m = modeloDe("lider"), ts = estado.tarefas.filter((t) => t.estado !== "recusada");
  const prontas = tarefasEm("concluida").length, conferindo = tarefasEm("conferindo").length > 0, pensa = estado.pensando || conferindo;
  if (!mudou(j, [m.nome, pensa, conferindo, aba === "agente:lider", ts.map((t) => t.id + t.estado), suaVez(), trabalhando()].join("|"))) return;
  j.className = `janela nucleo ${m.provedor}${pensa ? " ativa" : ""}${aba === "agente:lider" ? " escolhida" : ""}`;
  j.querySelector(".modelo").textContent = m.nome;
  j.querySelector(".contagem").textContent = ts.length ? `${prontas}/${ts.length}` : "";
  j.querySelector(".sinal").textContent = estado.pensando ? "Pensando" : conferindo ? "Conferindo" : suaVez() ? "Esperando você" : trabalhando() ? "Coordenando" : ts.length && prontas === ts.length ? "Tudo aprovado" : "Pronto";
  // Cada arco é uma tarefa e acende na cor da IA quando você aprova.
  const n = ts.length || 1, folga = ts.length ? Math.min(4, 60 / n) : 0;
  const ponto = (g) => { const a = ((g - 90) * Math.PI) / 180; return `${120 + 108 * Math.cos(a)} ${120 + 108 * Math.sin(a)}`; };
  const arcos = ts.map((t, i) => {
    const de = (i * 360) / n + folga, ate = ((i + 1) * 360) / n - folga;
    const classe = t.estado === "concluida" ? "pronta" : ["proposta", "fila"].includes(t.estado) ? "" : "andando";
    return `<path class="arco ${classe}" style="--ia:${TIME.provedores[provedorDe(t.agente)]?.cor || "#68dcff"}" d="M${ponto(de)}A108 108 0 ${ate - de > 180 ? 1 : 0} 1 ${ponto(ate)}"/>`;
  }).join("");
  j.querySelector(".aneis").innerHTML = `<circle class="fundo" cx="120" cy="120" r="118"/>${arcos || '<circle class="arco" cx="120" cy="120" r="108"/>'}`;
}

// Fio entre uma janela e o núcleo. Devolve o caminho no sentido janela -> núcleo ou o contrário.
function caminho(id, saindoDoNucleo) {
  const a = pos[id], t = tamanho(id), cx = pos.lider.x + NUCLEO / 2, cy = pos.lider.y + NUCLEO / 2, r = NUCLEO / 2;
  const ax = a.x + t.w / 2, ay = a.y + t.h / 2;
  let p, q, c1, c2;
  if (Math.abs(ax - cx) > r) {
    const s = Math.sign(cx - ax), dy = Math.max(-120, Math.min(120, (ay - cy) * 0.36));
    p = [ax + (s * t.w) / 2, ay];
    q = [cx - s * Math.sqrt(r * r - dy * dy), cy + dy];
    const c = Math.max(30, Math.abs(q[0] - p[0]) * 0.55);
    c1 = [p[0] + s * c, p[1]];
    c2 = [q[0] - s * c, q[1]];
  } else {
    const s = Math.sign(cy - ay) || 1;
    p = [ax, ay + (s * t.h) / 2];
    q = [cx, cy - s * r];
    const c = Math.max(20, Math.abs(q[1] - p[1]) / 2);
    c1 = [p[0], p[1] + s * c];
    c2 = [q[0], q[1] - s * c];
  }
  return saindoDoNucleo ? `M${q}C${c2} ${c1} ${p}` : `M${p}C${c1} ${c2} ${q}`;
}
function desenharFios() {
  const itens = [...Object.keys(estado.agentes).filter((id) => id !== "lider"), "quadro"];
  const partes = itens.map((id) => {
    const t = atualDe(id), espera = id === "quadro" && suaVez();
    let s = `<path class="fio ${provedorDe(id)} ${t || espera ? "ligado" : ""}" d="${caminho(id)}"/>`;
    // A tarefa desce do núcleo para o agente; a entrega volta para ser conferida.
    if (t) s += `<path class="pulso ${provedorDe(id)}" pathLength="100" d="${caminho(id, t.estado === "fazendo")}"/>`;
    return s;
  });
  const html = partes.join("");
  if (mudou($("fios"), html)) $("fios").innerHTML = html;
  const ativo = Object.keys(estado.agentes).find((id) => atualDe(id));
  $("mundo").style.setProperty("--aura", ativo ? TIME.provedores[provedorDe(ativo)].cor : "#4fc3ea");
  const aura = document.querySelector(".aura");
  aura.style.left = pos.lider.x + NUCLEO / 2 + "px";
  aura.style.top = pos.lider.y + NUCLEO / 2 + "px";
}

/* ---------- tela de tarefas ---------- */
const COLUNAS = [
  { nome: "Para liberar", estados: ["proposta"], sua: true, vazio: "As tarefas que o orquestrador propõe esperam o seu OK aqui." },
  { nome: "Em andamento", estados: ["fila", "fazendo", "conferindo", "erro"], vazio: "Nenhum agente trabalhando agora." },
  { nome: "Para aprovar", estados: ["aprovar"], sua: true, vazio: "As entregas conferidas aparecem aqui para você decidir." },
  { nome: "Aprovadas", estados: ["concluida", "recusada"], vazio: "O que você aprovar fica guardado aqui." },
];
function situacaoDaTarefa(t) {
  if (t.estado === "fila") {
    const cheio = estado.uso.claude.cheio_ate;
    if (estado.modo === "real" && cheio > Date.now() / 1000) return `Sem limite agora. Continua sozinha ${quandoRenova(cheio)}`;
    const faltam = t.depende.map((d) => estado.tarefas.find((x) => x.id === d)).filter((x) => x && !["concluida", "recusada"].includes(x.estado));
    return faltam.length ? `Espera: ${faltam.map((x) => x.titulo).join(", ")}` : "Na fila";
  }
  return { proposta: "", fazendo: t.pedidos.length ? "Refazendo" : "Trabalhando", conferindo: "O orquestrador está conferindo", erro: t.erro, aprovar: t.parecer?.ok === false ? "O orquestrador viu um problema" : "Conferida pelo orquestrador", concluida: "", recusada: "Recusada" }[t.estado];
}
function cartao(t) {
  const c = el("article", `cartao ${provedorDe(t.agente)} ${t.estado}${aba === "tarefa:" + t.id ? " escolhida" : ""}`);
  c.onclick = () => abrir("tarefa:" + t.id);
  const quem = el("p", "quem");
  if (provedorDe(t.agente)) quem.append(simbolo(provedorDe(t.agente)));
  quem.append(nomeDe(t.agente));
  c.append(quem, botao(t.titulo, null, "titulo"));
  const s = situacaoDaTarefa(t);
  if (s) c.append(el("p", "situacao", s));
  if (t.estado === "fazendo" && t.parcial) c.append(el("p", "ao-vivo", linhasDe(t.parcial).at(-1) || ""));
  if (t.estado === "proposta") {
    const antes = t.depende.map((d) => estado.tarefas.find((x) => x.id === d)?.titulo).filter(Boolean);
    if (antes.length) c.append(el("p", "situacao", `Depois de: ${antes.join(", ")}`));
    const b = botao("Liberar", (ev) => { ev.stopPropagation(); agir("liberar", { id: t.id }, b); });
    c.append(b);
  }
  if (t.estado === "aprovar") c.append(botao("Ver entrega", (ev) => { ev.stopPropagation(); aba = "tarefa:" + t.id; desenhar(); }, "principal"));
  return c;
}
function desenharTarefas() {
  const s = $("tarefas");
  if (visao !== "tarefas") return;
  if (!mudou(s, JSON.stringify([estado.tarefas.map((t) => [t.id, t.estado, t.titulo, t.agente, t.erro, t.parecer, estado.uso.claude.cheio_ate, t.estado === "fazendo" && linhasDe(t.parcial).at(-1)]), aba, estado.agentes]))) return;
  const rolagem = [...s.querySelectorAll(".lista")].map((l) => l.scrollTop);
  s.replaceChildren(...COLUNAS.map((c) => {
    const ts = tarefasEm(...c.estados), col = el("section", "coluna" + (c.sua && ts.length ? " sua" : "")), topo = el("header"), lista = el("div", "lista");
    topo.append(el("h2", "", c.nome), el("span", "conta", ts.length || ""));
    if (c.estados[0] === "proposta" && ts.length > 1) {
      const b = botao("Liberar todas", () => agir("liberar_todas", { ids: ts.map((t) => t.id) }, b));
      topo.append(b);
    }
    if (c.estados[0] === "fila" && ts.some((t) => ABERTAS.includes(t.estado))) {
      const b = botao("Parar", () => agir("parar", {}, b));
      topo.append(b);
    }
    lista.append(...(ts.length ? ts.map(cartao) : [el("p", "fraco", c.vazio)]));
    col.append(topo, lista);
    return col;
  }));
  s.querySelectorAll(".lista").forEach((l, i) => (l.scrollTop = rolagem[i] || 0));
}

/* ---------- lateral ---------- */
function painelConversa() {
  if (!estado.conversa.length) return [el("p", "fraco", "Aqui fica a sua conversa com o orquestrador e o que ele combina com os agentes.")];
  return estado.conversa.map((f) => {
    const d = el("div", "fala " + (f.tipo || "")), corpo = el("div"), quem = el("div", "quem");
    quem.append(el("b", "", nomeDe(f.de)), ` para ${nomeDe(f.para)}`);
    corpo.append(quem, el("p", "", f.texto));
    d.append(provedorDe(f.de) ? simbolo(provedorDe(f.de)) : el("span"), corpo);
    return d;
  });
}
function seletorDeModelo(valor) {
  const s = el("select");
  for (const [chave, pv] of Object.entries(TIME.provedores)) {
    const g = document.createElement("optgroup");
    const ligado = estado.modo === "demo" || chave === "claude";
    g.label = ligado ? pv.nome : `${pv.nome} (ainda não ligado)`;
    g.disabled = !ligado;
    g.append(...Object.entries(TIME.modelos).filter(([, m]) => m.provedor === chave).map(([id, m]) => new Option(m.nome, id)));
    s.append(g);
  }
  s.value = valor;
  return s;
}
function rotulo(texto, campo) { const l = el("label", "", texto); l.append(campo); return l; }


function painelAgente(id) {
  const a = estado.agentes[id], m = modeloDe(id), d = el("div", "ficha"), ocupado = !!atualDe(id);
  const seletor = seletorDeModelo(a.modelo);
  seletor.disabled = ocupado;
  seletor.onchange = () => agir("modelo", { agente: id, modelo: seletor.value }, seletor);
  d.append(el("h2", "", a.nome), el("p", "fraco", a.funcao), rotulo("Modelo", seletor));
  if (a.queria) d.append(el("p", "fraco", `Era para ser o ${TIME.modelos[a.queria].nome}, mas essa IA ainda não está ligada. Por enquanto trabalha com o ${m.nome}.`));
  const minhas = estado.tarefas.filter((t) => t.agente === id);
  if (minhas.length) d.append(el("h3", "", "Tarefas dele"), ...minhas.map(cartao));
  if (a.extra && !minhas.some((t) => !["concluida", "recusada"].includes(t.estado))) d.append(botao("Remover agente", () => { aba = null; agir("agente_remover", { agente: id }); }));
  return [d];
}
function painelNovo() {
  const f = el("form", "ficha"), nome = el("input"), funcao = el("textarea"), modelo = seletorDeModelo("haiku"), erro = el("p", "erro");
  nome.maxLength = 22;
  funcao.maxLength = 300;
  nome.placeholder = "Ex.: Tradutor";
  funcao.placeholder = "Ex.: Traduz textos para inglês sem mudar o sentido.";
  erro.setAttribute("aria-live", "polite");
  nome.oninput = funcao.oninput = () => (erro.textContent = "");
  const ok = el("button", "principal", "Adicionar ao time");
  f.append(el("h2", "", "Novo agente"), rotulo("Nome", nome), rotulo("Modelo", modelo), rotulo("O que ele faz", funcao), erro, ok,
    el("p", "fraco", estado.modo === "demo" ? "Na demonstração ele entra no time, mas não recebe tarefas." : "O orquestrador usa essa descrição para decidir quando chamar este agente."));
  f.onsubmit = async (ev) => {
    ev.preventDefault();
    if (!nome.value.trim() || !funcao.value.trim()) {
      erro.textContent = "Preencha o nome e o que ele faz.";
      return (nome.value.trim() ? funcao : nome).focus();
    }
    if (await agir("agente_novo", { nome: nome.value.trim(), modelo: modelo.value, funcao: funcao.value.trim() }, ok)) { aba = null; visao = "central"; desenhar(); }
  };
  return [f];
}

function painelTarefa(t) {
  const d = el("div", "ficha entrega"), quem = el("p", "quem");
  if (provedorDe(t.agente)) quem.append(simbolo(provedorDe(t.agente)));
  quem.append(estado.agentes[t.agente] ? `${nomeDe(t.agente)}, ${modeloDe(t.agente).nome}` : nomeDe(t.agente));
  d.append(quem, el("h2", "", t.titulo));

  if (t.estado === "proposta") {
    const campo = el("textarea");
    campo.value = t.descricao;
    campo.rows = 9;
    const ok = botao("Liberar tarefa", () => agir("liberar", { id: t.id, descricao: campo.value }, ok), "principal"), nao = botao("Recusar", () => agir("recusar", { id: t.id }, nao));
    const acoes = el("div", "decisao");
    acoes.append(ok, nao);
    d.append(rotulo("O que o agente vai fazer (você pode mudar)", campo), acoes);
    return [d];
  }
  if (t.estado === "fazendo" || t.estado === "conferindo" || t.estado === "fila") {
    d.append(el("p", "situacao", situacaoDaTarefa(t)), el("p", "texto", t.descricao));
    if (t.parcial) {
      const caixa = el("div", "terminal " + provedorDe(t.agente)), ol = el("ol", "linhas");
      pintarLinhas(ol, linhasDe(t.parcial).slice(-60), "", true);
      caixa.append(ol);
      d.append(caixa);
    }
    return [d];
  }
  if (t.estado === "erro") {
    const de = botao("Tentar de novo", () => agir("refazer", { id: t.id }, de), "principal"), nao = botao("Recusar", () => agir("recusar", { id: t.id }, nao)), acoes = el("div", "decisao");
    acoes.append(de, nao);
    d.append(el("p", "erro", t.erro), el("p", "texto", t.descricao), acoes);
    return [d];
  }

  if (t.parecer) {
    const p = el("div", "parecer" + (t.parecer.ok ? "" : " alerta"));
    p.append(el("b", "", "Orquestrador"), el("p", "", t.parecer.texto));
    d.append(p);
  }
  if (t.texto) d.append(el("p", "texto", t.texto));
  t.arquivos.forEach((a, i) => {
    if (/\.(html|svg)$/i.test(a.nome)) {
      const q = el("iframe");
      q.title = `Prévia de ${a.nome}`;
      q.setAttribute("sandbox", "allow-scripts");
      backend.previa(q, t.id, i);
      d.append(q);
    }
    const caixa = el("details", "arquivo"), codigo = el("pre");
    caixa.append(el("summary", "", a.nome), codigo);
    caixa.ontoggle = async () => { if (caixa.open && !codigo.textContent) codigo.textContent = await backend.arquivo(t.id, i).catch((x) => x.message); };
    // Texto curto já aparece aberto: é o que a pessoa precisa ler para decidir.
    if (/\.(md|txt)$/i.test(a.nome)) caixa.open = true;
    d.append(caixa);
  });
  if (t.estado === "concluida" && t.arquivos.length && estado.modo === "real") d.append(el("p", "fraco", `Salvo em ${estado.pasta}`));
  if (t.estado === "aprovar") {
    const acoes = el("div", "decisao fixa"), campo = el("textarea");
    campo.placeholder = "O que precisa mudar?";
    campo.setAttribute("aria-label", "O que precisa mudar?");
    const ok = botao("Aprovar", () => agir("aprovar", { id: t.id }, ok), "principal");
    const mudar = botao("Pedir mudança", () => (campo.value.trim() ? agir("mudar", { id: t.id, texto: campo.value }, mudar) : campo.focus()));
    const nao = botao("Recusar", () => agir("recusar", { id: t.id }, nao));
    acoes.append(campo, ok, mudar, nao);
    d.append(acoes);
  }
  return [d];
}

function desenharPainel() {
  const [tipo, id] = (aba || "").split(":");
  const t = tipo === "tarefa" && estado.tarefas.find((x) => x.id === id);
  if ((tipo === "tarefa" && !t) || (tipo === "agente" && !estado.agentes[id])) aba = null;
  document.body.classList.toggle("painel-largo", !!aba && tipo === "tarefa");
  if (!aba) return;
  const p = $("painel");
  const chave = t ? [aba, t.estado, t.pedidos.length, t.parcial.length, t.erro]
    : tipo === "agente" ? [aba, JSON.stringify(estado.agentes[id]), !!atualDe(id), estado.tarefas.filter((x) => x.agente === id).map((x) => x.id + x.estado)]
      : tipo === "conversa" ? [aba, estado.conversa.at(-1)?.id] : [aba];
  if (!mudou(p, chave.join("|"))) return;
  $("titulo-painel").textContent = { tarefa: "Tarefa", agente: "Agente", conversa: "Conversa", novo: "Time" }[tipo];
  const noFim = p.scrollHeight - p.scrollTop - p.clientHeight < 60;
  p.replaceChildren(...(t ? painelTarefa(t) : tipo === "agente" ? painelAgente(id) : tipo === "conversa" ? painelConversa() : painelNovo()));
  if (tipo === "conversa" || (t && t.estado === "fazendo" && noFim)) p.scrollTop = p.scrollHeight;
  else if (!t || t.estado !== "fazendo") p.scrollTop = 0;
}

/* ---------- comando ---------- */
const EXEMPLOS = ["Criar um site para uma cafeteria", "Criar o site de um curso de Python", "Criar um site para uma barbearia"];
let exemplo = 0;
const convite = () => (estado.pensando ? "Pensando no seu pedido" : estado.tarefas.length ? "Fale com o orquestrador" : EXEMPLOS[exemplo]);
setInterval(() => {
  exemplo = (exemplo + 1) % EXEMPLOS.length;
  if (!document.body.classList.contains("ouvindo")) $("ordem").placeholder = convite();
}, 5000);

function desenharFalta() {
  const f = $("falta");
  if (!mudou(f, String(estado.falta))) return;
  f.hidden = !estado.falta;
  if (!estado.falta) return;
  f.replaceChildren(el("b", "", estado.falta === "instalar" ? "Falta instalar o Claude Code" : "Falta entrar na sua conta do Claude"),
    el("span", "", estado.falta === "instalar" ? "O time trabalha por ele. Instale e esta tela libera sozinha." : "Clique, siga o navegador, e esta tela libera sozinha."));
  if (estado.falta === "entrar") f.append(botaoEntrar("claude"));
}

function desenhar() {
  desenharPainel();
  const antes = document.body.classList.contains("com-lateral") + visaoAtual;
  document.body.classList.toggle("com-lateral", !!aba);
  document.body.classList.toggle("vista-tarefas", visao === "tarefas");
  document.body.classList.toggle("vista-uso", visao === "uso");
  document.body.classList.toggle("demo", estado.modo === "demo");
  visaoAtual = visao;
  ajustarJanelas();
  if (antes !== !!aba + visao) verTudo(); // o quadro mudou de tamanho
  $("aviso").hidden = estado.modo !== "demo";
  $("ver-central").setAttribute("aria-pressed", visao === "central");
  $("ver-tarefas").setAttribute("aria-pressed", visao === "tarefas");
  $("ver-uso").setAttribute("aria-pressed", visao === "uso");
  $("pendentes").hidden = !suaVez();
  $("pendentes").textContent = suaVez();
  $("projeto-novo").hidden = !estado.tarefas.length || trabalhando();
  if (!ligado()) $("nota-abertura").textContent = estado.modo === "demo" ? "Demonstração com respostas prontas. Nenhuma IA real está rodando." : "Os agentes trabalham com a sua conta do Claude, neste computador.";
  $("ordem").placeholder = convite();
  desenharJanelas();
  desenharFios();
  desenharTarefas();
  desenharUso();
  if (estado.fala) mostrarSom();
  desenharFalta();
}
let visaoAtual = visao;

/* ---------- início ---------- */
$("ver-central").onclick = () => irPara("central");
$("ver-tarefas").onclick = () => irPara("tarefas");
$("ver-uso").onclick = $("resumo-uso").onclick = () => irPara("uso");
$("novo").onclick = () => abrir("novo");
$("ver-conversa").onclick = () => abrir("conversa");
$("fechar-painel").onclick = () => { aba = null; desenhar(); };
$("projeto-novo").onclick = () => {
  if (suaVez() && !confirm("Ainda tem tarefas esperando você. Começar um projeto novo mesmo assim?")) return;
  aba = null;
  visao = "central";
  agir("novo_projeto", {}, $("projeto-novo"));
};
$("ajustar").onclick = verTudo;
document.querySelector(".aura").innerHTML = `<svg viewBox="-650 -650 1300 1300">${[[300, "2 13"], [430, "150 40 20 40"], [446, "1 9"], [590, "300 90"]]
  .map(([r, d], i) => `<circle class="volta${i % 2}" r="${r}" stroke-dasharray="${d}"/>`).join("")}</svg>`;
addEventListener("resize", verTudo);
