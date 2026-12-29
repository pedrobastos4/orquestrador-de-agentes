// Voz do assistente, holograma do núcleo e comandos. Os comandos são reconhecidos por palavras-chave, sem IA.

/* ---------- fala ---------- */
let som = true, falandoAte = 0;
// As vozes antigas do Windows soam robóticas: melhor só a legenda do que elas.
const ROBOTICA = /^microsoft(?!.*(natural|online))|espeak/i;
const PREFERIDAS = [/ant[oô]nio.*natural/i, /natural/i, /google/i, /luciana|felipe|enhanced|premium/i];
function melhorVoz() {
  const boas = (window.speechSynthesis?.getVoices() || []).filter((v) => /^pt[-_]br/i.test(v.lang) && !ROBOTICA.test(v.name));
  for (const re of PREFERIDAS) { const v = boas.find((b) => re.test(b.name)); if (v) return v; }
  return boas[0];
}
let naFila = null; // frase esperando a lista de vozes carregar
let vez = 0, tocando = null; // a frase mais nova sempre vence as anteriores
// Na demonstração publicada, as frases já vêm gravadas com a mesma voz do programa.
const gravadas = () => window.GRAVADAS;
const vozBoa = () => estado.fala?.situacao === "pronta";
function calar() {
  vez++;
  naFila = null;
  window.speechSynthesis?.cancel();
  if (tocando) { tocando.pause(); tocando = null; }
}
function dizer(texto) {
  $("legenda").textContent = texto;
  calar();
  const minha = vez;
  falandoAte = performance.now() + Math.min(9000, 500 + texto.length * 62); // move o holograma mesmo sem som
  if (!som) return;
  const frases = emFrases(texto);
  const buscar = vozBoa() ? gerar : gravadas() && frases.every((f) => gravadas()[f]) ? async (f) => "audios/" + gravadas()[f] : null;
  if (!buscar) return dizerNoNavegador(texto);
  falandoAte = 0;
  dizerNatural(frases, minha, buscar).catch((resto) => {
    if (minha !== vez || !som) return;
    calar();
    texto = Array.isArray(resto) ? resto.join(" ") : texto;
    falandoAte = performance.now() + Math.min(9000, 500 + texto.length * 62);
    dizerNoNavegador(texto);
  });
}
// Uma frase de cada vez: a primeira toca logo, enquanto a próxima é preparada.
const emFrases = (texto) => texto.slice(0, 900).split(/(?<=[.!?:])\s+/).flatMap((f) => f.match(/.{1,180}(?:\s|$)|\S{1,180}/gsu) || []).map((f) => f.trim()).filter((f) => /[\p{L}\d]/u.test(f));
async function gerar(texto) {
  const r = await fetch("/api/fala", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ texto }), signal: AbortSignal.timeout(30000) });
  if (!r.ok) throw new Error();
  return URL.createObjectURL(await r.blob());
}
async function dizerNatural(frases, minha, buscar) {
  let proxima = buscar(frases[0]);
  for (let i = 0; i < frases.length; i++) {
    let url;
    try {
      url = await proxima;
      if (minha !== vez || !som) return;
      if (i + 1 < frases.length) { proxima = buscar(frases[i + 1]); proxima.catch(() => {}); }
      await tocar(url);
    } catch { throw frases.slice(i); } // o navegador termina do ponto em que parou
    finally { if (url?.startsWith("blob:")) URL.revokeObjectURL(url); }
    if (minha !== vez || !som) return;
  }
  tocando = null;
  falandoAte = 0;
}
function tocar(url) {
  const audio = (tocando = new Audio(url));
  return new Promise((ok, falhou) => {
    audio.onplaying = () => (falandoAte = performance.now() + (Number.isFinite(audio.duration) ? audio.duration * 1000 : 9000));
    audio.onended = audio.onpause = ok;
    audio.onerror = falhou;
    audio.play().catch(falhou);
  });
}
function dizerNoNavegador(texto) {
  if (!window.speechSynthesis) return;
  const voz = melhorVoz();
  if (!voz) { naFila = { texto, quando: performance.now() }; return; }
  const f = new SpeechSynthesisUtterance(texto);
  f.lang = "pt-BR";
  f.voice = voz;
  f.rate = 1.06;
  let comecou = false;
  f.onstart = () => (comecou = true);
  f.onend = () => { if (comecou) falandoAte = 0; }; // se o som falhar, o holograma ainda acompanha a legenda
  speechSynthesis.speak(f);
}
function mostrarSom() {
  const semVoz = !vozBoa() && !gravadas() && (!window.speechSynthesis || (speechSynthesis.getVoices().length > 0 && !melhorVoz()));
  $("som").textContent = semVoz ? "Sem voz neste navegador" : som ? "Com voz" : "Sem voz";
  $("som").title = semVoz ? "Este navegador não tem uma voz natural em português. No Edge ou no Chrome tem." : "";
  $("som").disabled = semVoz;
  $("som").setAttribute("aria-pressed", som && !semVoz);
}
function trocarSom() {
  som = !som;
  if (!som) calar();
  mostrarSom();
}
window.speechSynthesis?.addEventListener?.("voiceschanged", () => {
  mostrarSom();
  if (naFila && melhorVoz() && performance.now() - naFila.quando < 3000) dizer(naFila.texto);
});

/* ---------- escuta ---------- */
const Escuta = window.SpeechRecognition || window.webkitSpeechRecognition;
let ouvindo = null;
function ouvir() {
  if (ouvindo) return ouvindo.stop();
  calar();
  falandoAte = 0;
  const r = (ouvindo = new Escuta());
  r.lang = "pt-BR";
  r.interimResults = true;
  r.onresult = (ev) => {
    const res = ev.results[ev.results.length - 1];
    $("ordem").value = res[0].transcript;
    if (res.isFinal) { $("ordem").value = ""; obedecer(res[0].transcript); }
  };
  r.onerror = (ev) => {
    if (ev.error === "not-allowed") dizer("O microfone está bloqueado. Libere no navegador ou digite a ordem.");
    else if (ev.error === "no-speech") dizer("Não ouvi nada. Pode repetir?");
    else if (ev.error !== "aborted") dizer("Não consegui usar o microfone. Pode digitar a ordem.");
  };
  r.onend = () => { ouvindo = null; marcarEscuta(); };
  try { r.start(); } catch { ouvindo = null; }
  marcarEscuta();
}
function marcarEscuta() {
  document.body.classList.toggle("ouvindo", !!ouvindo);
  $("falar").setAttribute("aria-label", ouvindo ? "Parar de ouvir" : "Falar");
  $("ordem").placeholder = ouvindo ? "Ouvindo..." : convite();
}

/* ---------- ordens ---------- */
const simples = (t) => t.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
// Só mexer na tela é resolvido aqui. Todo o resto vai para o orquestrador.
function obedecer(texto) {
  const o = simples(texto);
  if (!o) return;
  const m = o.match(/^(?:abr[ae]r?|abrir|mostr[ae]r?|me mostra|ver|ir para|volt[ae]r?)(?: (?:para|pra))?(?: (?:o|a|as|os))? (.+)$/), alvo = m ? m[1] : o;
  if (/^(tela de |quadro de )?tarefas$/.test(alvo)) return irPara("tarefas"), dizer(suaVez() ? "Estas aqui dependem de você." : "Aqui estão as tarefas.");
  if (/^(central|inicio)$/.test(alvo)) return irPara("central"), dizer("Certo.");
  if (/^(uso|limites?|planos?)( das ias)?$/.test(alvo) || /^(quanto|quando) .*\b(uso|usei|limite|renova)\b/.test(o)) return irPara("uso"), dizer(falarUso());
  if (alvo === "conversa") { aba = "conversa"; return desenhar(), dizer("Aqui está a conversa."); }
  if (/^fechar?( painel)?$/.test(o)) { aba = null; return desenhar(); }
  if (/^(parar?|pare)( tudo| o time)?$/.test(o)) return agir("parar");
  // Aprovar é sempre no clique: um microfone que ouviu errado não pode decidir por você.
  if (/^(eu )?(aprov|liber)/.test(o)) return irPara("tarefas"), dizer("Isso é só no seu clique. Abri as tarefas para você decidir.");
  if (m) {
    const id = Object.keys(estado.agentes).find((i) => simples(estado.agentes[i].nome).replaceAll(" ", "") === alvo.replaceAll(" ", ""));
    if (id) { aba = "agente:" + id; return irPara("central"), dizer(`${nomeDe(id)}, no ${modeloDe(id).nome}.`); }
  }
  falandoAte = 0;
  $("legenda").textContent = `Você: ${texto.length > 120 ? texto.slice(0, 120) + "..." : texto}`;
  agir("ordem", { texto });
}
function saudacao() {
  const h = new Date().getHours();
  return h < 5 || h >= 18 ? "Boa noite" : h < 12 ? "Bom dia" : "Boa tarde";
}

/* ---------- holograma ---------- */
const PONTOS = Array.from({ length: 620 }, (_, i) => {
  const y = 1 - (2 * (i + 0.5)) / 620, r = Math.sqrt(1 - y * y), a = i * 2.39996;
  return [Math.cos(a) * r, y, Math.sin(a) * r];
});
const semMovimento = matchMedia("(prefers-reduced-motion: reduce)");
let forca = 0;
function holograma(t) {
  const c = $("holo"), g = c.getContext("2d"), T = 640, m = T / 2, seg = t / 1000;
  const falando = t < falandoAte;
  const alvo = ouvindo ? 0.45 + 0.2 * Math.sin(seg * 5) : falando ? 0.45 + 0.55 * Math.abs(Math.sin(seg * 9) * Math.sin(seg * 5.3 + 1)) : estado.pensando ? 0.4 + 0.15 * Math.sin(seg * 3) : trabalhando() ? 0.16 : 0.05;
  forca += (alvo - forca) * 0.2;
  const cor = ouvindo ? "255,190,92" : "104,220,255";
  g.clearRect(0, 0, T, T);
  g.globalCompositeOperation = "lighter";

  // Barras em volta: acompanham a voz.
  g.lineWidth = 3;
  for (let i = 0; i < 120; i++) {
    const a = (i / 120) * Math.PI * 2, onda = Math.abs(Math.sin(i * 0.55 + seg * 4) * Math.sin(i * 0.21 - seg * 2.6));
    const r1 = 238, r2 = r1 + 5 + forca * 30 * onda;
    g.strokeStyle = `rgba(${cor},${0.3 + forca * onda})`;
    g.beginPath();
    g.moveTo(m + Math.cos(a) * r1, m + Math.sin(a) * r1);
    g.lineTo(m + Math.cos(a) * r2, m + Math.sin(a) * r2);
    g.stroke();
  }
  // Esfera de pontos: a borda brilha mais, para o texto do meio continuar legível.
  const gy = seg * 0.35, gx = 0.42, R = 186 + forca * 16;
  for (const [x, y, z] of PONTOS) {
    const x1 = x * Math.cos(gy) + z * Math.sin(gy), z1 = z * Math.cos(gy) - x * Math.sin(gy);
    const y2 = y * Math.cos(gx) - z1 * Math.sin(gx), z2 = y * Math.sin(gx) + z1 * Math.cos(gx);
    const borda = Math.hypot(x1, y2), k = 1 + z2 * 0.14, tam = 2 + (z2 + 1) * 1.4;
    g.fillStyle = `rgba(${cor},${0.07 + borda ** 3 * (0.6 + z2 * 0.35) + forca * 0.16})`;
    g.fillRect(m + x1 * R * k - tam / 2, m + y2 * R * k - tam / 2, tam, tam);
  }
  // Órbitas inclinadas, com um ponto correndo em cada uma.
  [[0.3, 0.5, 0.7], [-0.55, 0.36, -0.5], [1.25, 0.42, 0.4]].forEach(([ang, achat, vel], i) => {
    const r = 214;
    g.strokeStyle = `rgba(${cor},${0.32 + forca * 0.3})`;
    g.lineWidth = 1.6;
    g.beginPath();
    g.ellipse(m, m, r, r * achat, ang, 0, Math.PI * 2);
    g.stroke();
    const a = seg * vel + i * 2, ex = Math.cos(a) * r, ey = Math.sin(a) * r * achat;
    g.fillStyle = "rgba(235,250,255,.95)";
    g.beginPath();
    g.arc(m + ex * Math.cos(ang) - ey * Math.sin(ang), m + ex * Math.sin(ang) + ey * Math.cos(ang), 4.5, 0, Math.PI * 2);
    g.fill();
  });
  g.globalCompositeOperation = "source-over";
}
function animar(t) {
  holograma(t);
  if (!semMovimento.matches) requestAnimationFrame(animar);
}

/* ---------- ligar o sistema ---------- */
function ligar(comVoz) {
  if (!comVoz) trocarSom();
  $("abertura").remove();
  document.body.classList.remove("desligado");
  dizer(`${saudacao()}! ${estado.falta ? "Antes de começar, falta entrar na sua conta do Claude." : suaVez() ? "Tem tarefas esperando você." : "O time está pronto. O que vamos criar?"}`);
  verTudo();
  if (!emLista.matches) $("ordem").focus();
}
$("ligar").onclick = () => ligar(true);
$("ligar-mudo").onclick = () => ligar(false);
$("som").onclick = trocarSom;
$("falar").hidden = !Escuta;
$("falar").onclick = ouvir;
// Com o campo vazio e nenhuma tarefa, enviar usa o exemplo que está aparecendo.
$("ordens").onsubmit = (ev) => {
  ev.preventDefault();
  const t = $("ordem").value.trim() || (estado.tarefas.length || estado.pensando ? "" : EXEMPLOS[exemplo]);
  $("ordem").value = "";
  obedecer(t);
};
mostrarSom();
window.speechSynthesis?.getVoices(); // alguns navegadores só carregam as vozes depois do primeiro pedido
addEventListener("pagehide", calar);
requestAnimationFrame(animar);
