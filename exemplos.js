// Conteúdo pronto do modo demonstração. Nada aqui vem de uma IA.
const MISSOES = [
  {
    id: "cafe", titulo: "Cafeteria",
    objetivo: "Criar uma página que explique o que é café especial e convide a pessoa a provar.",
    fatos: ["nota mínima de 80 pontos", "grãos selecionados", "moagem na hora"],
    manchete: "Café especial não é frescura", botao: "Quero provar", cor: "#a8431f",
    paragrafos: [
      "Café especial é o que tira 80 pontos ou mais, de 100, numa prova feita por avaliadores.",
      "Os grãos passam por seleção, então sobra doçura e some aquele amargo queimado.",
      "Aqui a gente mói só na hora de passar. O cheiro já muda tudo.",
    ],
    erro: { p: 1, texto: "Ele tem o dobro de cafeína do café comum e deixa você acordado o dia todo." },
    problema: "Esse \"dobro de cafeína\" não está na pesquisa. Devolvi.",
    correcao: "Tirei a cafeína e usei a seleção dos grãos, que está na pesquisa.",
    curto: ["80 pontos ou mais, de 100: isso é café especial.", "Moído na hora, na sua frente."],
    informal: [
      "Sabe aquele café que nem precisa de açúcar? Provavelmente é especial.",
      "Pra ganhar esse nome, ele tem que tirar 80 de 100 numa prova. Passou raspando não vale.",
      "A gente mói na hora. Vem sentir o cheiro.",
    ],
  },
  {
    id: "python", titulo: "Curso de Python",
    objetivo: "Criar uma página que anime iniciantes a começar a programar.",
    fatos: ["Python é gratuito", "roda no navegador", "projeto pequeno ajuda a fixar"],
    manchete: "Seu primeiro programa cabe em uma linha", botao: "Quero começar", cor: "#2b4a8b",
    paragrafos: [
      "Python é gratuito, e dá para testar direto no navegador, sem instalar nada.",
      "Você começa com um print. Depois pede um nome com input e responde com ele.",
      "No fim, faz um projeto pequeno e seu, como uma lista de gastos.",
    ],
    erro: { p: 2, texto: "Em duas semanas você já consegue o seu primeiro emprego na área." },
    problema: "Prometer emprego em duas semanas não tem base nenhuma. Devolvi.",
    correcao: "Troquei a promessa por um projeto pequeno, que está na pesquisa.",
    curto: ["Abra o navegador e escreva um print.", "Pronto, você programou. O resto a gente faz junto."],
    informal: [
      "Bora programar? É de graça e nem precisa instalar nada.",
      "Escreve um print com o seu nome e roda. Já é um programa, sério.",
      "Depois você inventa um projetinho seu. Lista de gastos é um ótimo começo.",
    ],
  },
  {
    id: "barbearia", titulo: "Barbearia",
    objetivo: "Criar uma página para uma barbearia atrair clientes do bairro.",
    fatos: ["mostrar antes e depois", "deixar o bairro claro", "um convite só"],
    manchete: "Entrou assim, saiu assim", botao: "Marcar meu horário", cor: "#24457f",
    paragrafos: [
      "Corte, barba e navalha, com hora marcada.",
      "Veja o antes e depois de quem já passou pela cadeira.",
      "Fica aqui no bairro. Escolha o horário e venha a pé.",
    ],
    erro: { p: 2, texto: "Somos a barbearia número 1 da cidade, eleita pelos clientes." },
    problema: "Não existe eleição nenhuma na pesquisa. Não dá para dizer \"número 1\". Devolvi.",
    correcao: "Troquei o \"número 1\" pelo bairro, que está na pesquisa.",
    curto: ["Corte e barba com hora marcada.", "Aqui no bairro, dá para vir a pé."],
    informal: [
      "Chegou de boné, saiu sem querer usar boné. É mais ou menos isso.",
      "Corte, barba e navalha, com hora marcada pra ninguém mofar esperando.",
      "É aqui no bairro mesmo. Marca e cola.",
    ],
  },
];

// Artes das páginas de exemplo.
const moldura = (nome, fundo, dentro) => `<svg viewBox="0 0 200 200" role="img" aria-label="${nome}"><rect width="200" height="200" fill="${fundo}"/>${dentro}</svg>`;
const ARTES = {
  cafe: moldura("Xícara de café vista de cima", "#d9643a",
    `<circle cx="100" cy="100" r="78" fill="#f6e9d8"/><rect x="152" y="88" width="42" height="24" rx="12" fill="#fffaf2"/><circle cx="100" cy="100" r="56" fill="#fffaf2"/><circle cx="100" cy="100" r="47" fill="#4a2616"/><path d="M100 126C76 108 74 92 86 87c7-3 12 2 14 7 2-5 7-10 14-7 12 5 10 21-14 39Z" fill="#e8c49a"/>`),
  python: moldura("Janela de código com uma linha escrita", "#2b4a8b",
    `<rect x="24" y="44" width="152" height="112" rx="6" fill="#101a30"/><path d="M24 62H176" stroke="#2f4064" stroke-width="2"/><text x="36" y="96" font-family="monospace" font-size="15" fill="#ffd23f">print<tspan fill="#fff">("oi!")</tspan></text><text x="36" y="126" font-family="monospace" font-size="15" fill="#8fd6b0">oi!</text><rect x="36" y="136" width="8" height="3" fill="#fff"/>`),
  barbearia: moldura("Poste listrado de barbearia", "#f0e6d2",
    `<defs><clipPath id="poste"><rect x="76" y="42" width="48" height="116"/></clipPath></defs><rect x="76" y="42" width="48" height="116" fill="#fff"/><g clip-path="url(#poste)" stroke-width="13"><path d="M60 80 140 40M60 140 140 100M60 200 140 160" stroke="#c23b34"/><path d="M60 110 140 70M60 170 140 130" stroke="#24457f"/></g><rect x="68" y="30" width="64" height="14" rx="4" fill="#1b2430"/><rect x="68" y="156" width="64" height="14" rx="4" fill="#1b2430"/><circle cx="100" cy="24" r="10" fill="#1b2430"/>`),
};
