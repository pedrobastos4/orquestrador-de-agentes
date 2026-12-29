// Tela de uso: plano, quanto já foi usado e quando renova, para cada IA. Os números vêm da conta de cada uma.
const PLANOS = { free: "Grátis", go: "Go", pro: "Pro", max: "Max", plus: "Plus", prolite: "Pro Lite", team: "Team", business: "Business", enterprise: "Enterprise", edu: "Edu", api: "Chave de API, paga por uso", saldo: "Saldo pré-pago" };
const doisDigitos = (n) => String(n).padStart(2, "0");
const agoraS = () => Date.now() / 1000;

function quandoRenova(s) {
  const d = new Date(s * 1000), hoje = new Date(), dias = Math.round((new Date(d).setHours(0, 0, 0, 0) - new Date(hoje).setHours(0, 0, 0, 0)) / 864e5);
  const dia = dias === 0 ? "hoje" : dias === 1 ? "amanhã" : dias < 7 ? d.toLocaleDateString("pt-BR", { weekday: "long" }).replace("-feira", "") : `dia ${doisDigitos(d.getDate())}/${doisDigitos(d.getMonth() + 1)}`;
  return `${dia} às ${doisDigitos(d.getHours())}:${doisDigitos(d.getMinutes())}`;
}
function faltaQuanto(s) {
  const min = Math.max(1, Math.round((s - agoraS()) / 60)), h = Math.floor(min / 60), d = Math.floor(h / 24);
  return d ? `${d} d ${h % 24} h` : h ? `${h} h ${doisDigitos(min % 60)} min` : `${min} min`;
}
// Se a hora de renovar já passou, o número antigo não vale mais.
const renovou = (j) => !!j.renova && j.renova < agoraS();
const porcento = (j) => (renovou(j) ? 0 : Math.round(j.usado * 100));
const nivel = (p) => (p >= 100 ? " cheio" : p >= 80 ? " alto" : "");
const dinheiro = (s) => s.valor.toLocaleString("pt-BR", { style: "currency", currency: s.moeda });

function medidor(j) {
  const p = porcento(j), d = el("div", "medidor" + nivel(p)), volta = 2 * Math.PI * 52;
  d.innerHTML = `<svg viewBox="0 0 130 130" aria-hidden="true"><circle class="riscos" cx="65" cy="65" r="61" pathLength="120"/><circle class="trilho" cx="65" cy="65" r="52"/><circle class="valor" cx="65" cy="65" r="52" stroke-dasharray="${(volta * Math.min(p, 100)) / 100} ${volta}" transform="rotate(-90 65 65)"/></svg>`;
  const centro = el("p", "medida"), texto = el("div");
  centro.append(el("b", "", p + "%"), "usado");
  texto.append(el("h3", "", j.nome));
  if (renovou(j)) texto.append(el("p", "", "Já renovou"));
  else if (j.renova) texto.append(el("p", "", `Renova ${quandoRenova(j.renova)}`), el("p", "fraco", `Faltam ${faltaQuanto(j.renova)}`));
  else texto.append(el("p", "fraco", p ? "Horário ainda não informado" : "Ainda sem uso"));
  d.append(centro, texto);
  return d;
}
const botaoEntrar = (ia) => {
  const b = botao(`Entrar no ${TIME.provedores[ia].nome}`, async () => {
    if (await agir("entrar", { ia }, b)) dizer("Abri a janela de login. Termine no navegador e eu continuo daqui.");
  }, "principal");
  return b;
};
function cartaoDeUso(ia) {
  const u = estado.uso[ia], c = el("section", `ia ${ia}`), topo = el("header"), nomes = el("div");
  const titulo = ia === "opencode" ? "DeepSeek, pelo OpenCode" : TIME.provedores[ia].nome;
  nomes.append(el("h2", "", titulo), el("p", "plano", u.situacao === "ligada" ? `Plano: ${PLANOS[u.plano] || u.plano || "não informado"}` : u.situacao === "lendo" ? "Lendo a conta" : "Conta não ligada"));
  topo.append(simbolo(ia), nomes);
  c.append(topo);
  if (u.situacao === "entrar") c.append(el("p", "", "Entre na sua conta para ver o plano, o uso e a hora de renovar."), botaoEntrar(ia));
  if (u.situacao === "instalar") c.append(el("p", "", ia === "claude" ? "Falta instalar o Claude Code neste computador." : "Falta instalar o Codex, o programa do ChatGPT que informa o uso."));
  if (u.situacao === "chave") c.append(el("p", "", "O DeepSeek cobra pelo que você usa: não tem mensalidade nem hora de renovar. Com a sua chave na variável DEEPSEEK_API_KEY, o saldo aparece aqui."));
  if (u.situacao === "erro") c.append(el("p", "", u.erro));
  if (u.situacao === "ligada") {
    if (u.cheio_ate > agoraS()) c.append(el("p", "esgotado", `Limite atingido. As tarefas esperam e continuam sozinhas ${quandoRenova(u.cheio_ate)}.`));
    if (u.janelas.length) { const m = el("div", "medidores"); m.append(...u.janelas.map(medidor)); c.append(m); }
    for (const s of u.saldos || []) { const p = el("p", "saldo"); p.append(el("b", "", dinheiro(s)), "de saldo"); c.append(p); }
    if (u.saldos) c.append(el("p", "fraco", "Pago pelo que usar, sem hora de renovar."));
    else if (!u.janelas.length) c.append(el("p", "fraco", u.plano === "api" ? "Com chave de API não existe limite por horário." : "A conta ainda não informou o uso. Ele aparece depois da primeira resposta."));
  }
  const quem = Object.values(estado.agentes).filter((a) => TIME.modelos[a.modelo].provedor === ia), fim = el("footer");
  fim.append(el("h3", "", "Quem usa"));
  if (quem.length) {
    const l = el("ul", "quem-usa");
    l.append(...quem.map((a) => { const i = el("li", "", a.nome); i.append(el("span", "", TIME.modelos[a.modelo].nome)); return i; }));
    fim.append(l);
  } else fim.append(el("p", "fraco", "Nenhum agente trabalha nesta IA ainda."));
  if (u.lido && estado.modo === "real") fim.append(el("p", "fraco", `${u.erro ? u.erro + " Última leitura" : "Lido"} às ${new Date(u.lido * 1000).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}`));
  c.append(fim);
  return c;
}
// Voz do orquestrador: roda neste computador. Até ser baixada, vale a voz do navegador.
function cartaoDaVoz() {
  const f = estado.fala, c = el("section", "ia voz"), topo = el("header"), nomes = el("div"), marca = el("span", "ico");
  marca.innerHTML = '<svg class="icone" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M2 6.5v3M5 4v8M8 1.5v13M11 4v8M14 6.5v3"/></svg>';
  nomes.append(el("h2", "", "Voz do orquestrador"), el("p", "plano", f.situacao === "pronta" ? "Grátis, roda neste computador" : "Voz do navegador"));
  topo.append(marca, nomes);
  c.append(topo);
  if (f.situacao === "baixando") {
    const barra = el("i", "barra");
    barra.style.setProperty("--p", f.progresso + "%");
    c.append(el("p", "", `Baixando a voz: ${f.progresso}%`), barra, el("p", "fraco", "Pode continuar usando. Ela entra sozinha quando terminar."));
    return c;
  }
  if (f.situacao !== "pronta") {
    if (f.erro) c.append(el("p", "esgotado", f.erro));
    const b = botao("Baixar voz natural", () => agir("voz_baixar", {}, b));
    b.classList.add("principal");
    c.append(el("p", "", "Uma voz bem mais humana, grátis, sem conta e sem chave."), b, el("p", "fraco", "Baixa cerca de 450 MB uma vez só. Depois funciona até sem internet."));
    return c;
  }
  const s = el("select");
  s.append(...Object.entries(f.vozes).map(([id, nome]) => new Option(nome, id)));
  s.value = f.voz;
  s.onchange = async () => { if (await agir("voz_escolher", { voz: s.value }, s)) dizer("Oi! Esta é a minha voz agora."); else s.value = f.voz; };
  c.append(rotulo("Voz", s), botao("Ouvir", () => dizer("Oi! Esta é a minha voz. O time está pronto quando você quiser.")), el("p", "fraco", "Voz gerada por IA (Supertonic 3). Nada do que ele fala sai deste computador."));
  return c;
}
const minuto = () => Math.floor(Date.now() / 60000);
function desenharUso() {
  const s = $("uso"), r = $("resumo-uso"), chave = JSON.stringify([estado.uso, estado.agentes, estado.modo, estado.fala, minuto()]);
  // Não redesenha com a lista de vozes aberta.
  const mexendo = s.contains(document.activeElement) && document.activeElement.tagName === "SELECT" && !document.activeElement.disabled;
  if (visao === "uso" && !mexendo && mudou(s, chave)) {
    const topo = el("header", "topo-uso"), grade = el("div", "ias");
    topo.append(el("p", "fraco", estado.modo === "demo" ? "Números de exemplo. Instalado no computador, eles vêm das suas contas." : "Lido direto das suas contas. Conta também o que você usa fora daqui."));
    if (estado.modo === "real") { const b = botao("Atualizar", () => agir("atualizar_uso", {}, b)); topo.append(b); }
    grade.append(...Object.keys(TIME.provedores).map(cartaoDeUso));
    if (estado.fala) grade.append(cartaoDaVoz());
    s.replaceChildren(topo, grade);
  }
  if (!mudou(r, chave)) return;
  // Resumo na Central: a janela mais apertada de cada conta ligada.
  r.replaceChildren(...Object.keys(TIME.provedores).filter((ia) => estado.uso[ia].situacao === "ligada").map((ia) => {
    const u = estado.uso[ia], j = [...u.janelas].sort((a, b) => porcento(b) - porcento(a))[0], l = el("span", `linha-uso ${ia}`);
    if (!j && !u.saldos?.length) return null;
    const p = j && porcento(j), barra = el("i", "barra" + (j ? nivel(p) : ""));
    barra.style.setProperty("--p", Math.min(p || 0, 100) + "%");
    l.append(simbolo(ia), el("b", "", j ? p + "%" : dinheiro(u.saldos[0])), ...(j ? [barra] : []), el("span", "", j ? (renovou(j) ? "Já renovou" : j.renova ? `Renova ${quandoRenova(j.renova)}` : j.nome) : "de saldo"));
    return l;
  }).filter(Boolean));
  r.hidden = !r.children.length;
}
// Frase para quem pergunta por voz ou texto.
function falarUso() {
  const partes = Object.keys(TIME.provedores).flatMap((ia) => {
    const u = estado.uso[ia], j = u.situacao === "ligada" && [...u.janelas].sort((a, b) => porcento(b) - porcento(a))[0];
    return j ? [`${TIME.provedores[ia].nome}: ${porcento(j)}% usado${j.renova && !renovou(j) ? `, renova ${quandoRenova(j.renova)}` : ""}.`] : [];
  });
  return partes.join(" ") || "Ainda não tenho o uso de nenhuma conta.";
}
setInterval(desenharUso, 20000); // o tempo que falta anda sozinho
