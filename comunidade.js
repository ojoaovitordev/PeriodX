// Aba Comunidade: feed de treinos como centro da tela. Sem backend social
// ainda — amigos, desafio, ranking e posts de amigos são exemplo rotulado;
// os treinos finalizados do usuário entram reais no topo do feed.
(function () {
  const raiz = document.querySelector("#comunidade-conteudo");
  if (!raiz) return;

  const el = (tag, classe, texto) => {
    const node = document.createElement(tag);
    if (classe) node.className = classe;
    if (texto != null) node.textContent = texto;
    return node;
  };
  const numero = valor => valor.toLocaleString("pt-BR", { maximumFractionDigits: 1 });
  const iniciais = nome => nome.trim().split(/\s+/).slice(0, 2)
    .map(parte => parte[0]).join("").toUpperCase() || "EU";

  let catalogo = null;
  try { catalogo = lerCatalogo(); } catch { catalogo = null; }
  const nomePreferido = catalogo?.preferencias?.nomePreferido?.trim() ||
    localStorage.getItem("periodx.nomePreferido")?.trim() || "Você";

  const AMIGOS_EXEMPLO = [
    { nome: "Marcos", iniciais: "MC" }, { nome: "Rafa", iniciais: "RA" },
    { nome: "Lucas", iniciais: "LU" }, { nome: "Pedro", iniciais: "PE" }
  ];
  const POSTS_EXEMPLO = [
    { autor: "Marcos", iniciais: "MC", ficha: "B1 · Quadríceps e panturrilhas",
      quando: "há 2 h", novoPr: true, percentual: 8.4, volume: 9320,
      tempo: "1h12", series: 24, kcal: 640, foto: "",
      exercicios: [["Agachamento livre", "100 kg × 8"], ["Leg press 45°", "220 kg × 10"],
        ["Cadeira extensora", "65 kg × 12"]],
      legenda: "Agachamento bateu 100 kg. Semana que vem tem mais.",
      comentarios: [["Você", "Pesado demais. Amanhã é meu dia de perna."]],
      curtidas: 12, totalComentarios: 3 },
    { autor: "Rafa", iniciais: "RA", ficha: "A · Peito", quando: "há 5 h",
      novoPr: false, percentual: 3.1, volume: 5612, tempo: "58 min",
      series: 20, kcal: 430, foto: "v2",
      exercicios: [["Supino inclinado c/ halteres", "36 kg × 9"],
        ["Supino reto", "80 kg × 8"], ["Crucifixo na polia", "25 kg × 12"]],
      legenda: "Peito fechado sem falhar nenhuma série.",
      comentarios: [], curtidas: 8, totalComentarios: 1 },
    { autor: "Lucas", iniciais: "LU", ficha: "C · Costas", quando: "ontem",
      novoPr: true, percentual: 11.2, volume: 6840, tempo: "1h05",
      series: 22, kcal: 510, foto: "",
      exercicios: [["Puxada alta", "70 kg × 10"], ["Remada curvada", "62 kg × 9"],
        ["Remada baixa", "55 kg × 12"]],
      legenda: "Puxada subiu de novo. Costas respondendo.",
      comentarios: [["Marcos", "Tá voando, irmão."]],
      curtidas: 5, totalComentarios: 2 }
  ];

  const proprios = feedProprio(catalogo).map(post => ({
    autor: nomePreferido, iniciais: iniciais(nomePreferido), proprio: true,
    ficha: post.fichaNome,
    quando: new Date(post.fim).toLocaleDateString("pt-BR",
      { day: "2-digit", month: "short" }),
    novoPr: post.novoPr, percentual: post.percentual, volume: post.volume,
    tempo: typeof formatarTempoCard === "function"
      ? formatarTempoCard(post.duracaoMs) : null,
    series: post.series,
    kcal: typeof estimarKcal === "function" ? estimarKcal(post) : null,
    foto: "v2",
    exercicios: post.exercicios.map(ex =>
      [ex.nome, numero(ex.melhor.carga) + " kg × " + ex.melhor.reps]),
    legenda: "", comentarios: [], curtidas: 0, totalComentarios: 0
  }));

  let aba = "Feed";
  const curtidos = new Set();

  function compartilhar(texto) {
    const dados = { title: "PeriodX", text: texto, url: "https://app.periodx.com.br" };
    if (navigator.share) { navigator.share(dados).catch(() => {}); return; }
    navigator.clipboard?.writeText(texto + " " + dados.url).catch(() => {});
  }

  function postEl(post, indice) {
    const artigo = el("article", "com-cartao com-post");
    const cab = el("div", "com-post-cab");
    cab.append(el("span", "com-avatar", post.iniciais));
    const quem = el("div", "com-post-quem");
    quem.append(el("b", null, post.proprio ? post.autor + " (você)" : post.autor),
      el("small", null, post.ficha + " · " + post.quando));
    cab.append(quem);
    if (post.proprio) cab.append(el("span", "com-selo", "SEU TREINO"));
    artigo.append(cab);

    const foto = el("div", "com-foto " + post.foto);
    if (!post.proprio) foto.append(el("span", "com-selo exemplo", "EXEMPLO"));
    foto.append(el("span", "com-foto-icone", "🏋️"));
    const card = el("div", "com-card-sobreposto");
    const linhaFicha = el("div", "com-card-ficha");
    linhaFicha.append(document.createTextNode(post.ficha));
    if (post.novoPr) linhaFicha.append(el("span", "com-selo", "NOVO PR"));
    if (post.percentual != null) {
      const sinal = post.percentual > 0 ? "▲ +" : post.percentual < 0 ? "▼ −" : "● ";
      linhaFicha.append(el("span", "evolucao",
        sinal + numero(Math.abs(post.percentual)) + "% vs. último"));
    }
    const volume = el("p", "com-card-volume");
    volume.append(document.createTextNode(numero(post.volume)),
      el("small", null, " kg"));
    const numeros = el("div", "com-card-numeros");
    for (const [valor, rotulo] of [[post.tempo, "Tempo"], [post.series, "Séries"],
        [post.kcal == null ? null : "~" + numero(post.kcal), "Kcal"]]) {
      if (valor == null) continue;
      const item = el("div");
      item.append(el("b", null, String(valor)), el("span", null, rotulo));
      numeros.append(item);
    }
    card.append(linhaFicha, el("p", "com-card-rotulo", "Volume total"), volume, numeros);
    foto.append(card);
    artigo.append(foto);

    if (post.exercicios.length) {
      const lista = el("div", "com-exercicios");
      for (const [nome, marca] of post.exercicios) {
        const linha = el("div");
        linha.append(el("span", null, nome), el("b", null, marca));
        lista.append(linha);
      }
      artigo.append(lista);
    }
    if (post.legenda) {
      const legenda = el("p", "com-legenda");
      legenda.append(el("b", null, post.autor), document.createTextNode(post.legenda));
      artigo.append(legenda);
    }
    for (const [autor, texto] of post.comentarios) {
      const comentario = el("p", "com-comentario");
      comentario.append(el("b", null, autor), document.createTextNode(texto));
      artigo.append(comentario);
    }

    const acoes = el("div", "com-acoes");
    const curtir = el("button", "com-acao" + (curtidos.has(indice) ? " curtido" : ""),
      "♥ " + (post.curtidas + (curtidos.has(indice) ? 1 : 0)));
    curtir.type = "button";
    curtir.setAttribute("aria-pressed", String(curtidos.has(indice)));
    curtir.addEventListener("click", () => {
      curtidos.has(indice) ? curtidos.delete(indice) : curtidos.add(indice);
      renderizar();
    });
    const comentar = el("button", "com-acao", "💬 " + post.totalComentarios);
    comentar.type = "button";
    comentar.disabled = true;
    comentar.title = "Comentários chegam com a comunidade aberta";
    const partilhar = el("button", "com-acao", "Compartilhar");
    partilhar.type = "button";
    partilhar.addEventListener("click", () => compartilhar(
      post.ficha + " — " + numero(post.volume) + " kg de volume no PeriodX. " +
      "Registre. Analise. Supere."));
    acoes.append(curtir, comentar, partilhar);
    artigo.append(acoes);
    return artigo;
  }

  function renderizar() {
    raiz.replaceChildren();
    raiz.append(el("p", "com-subtitulo", "Quem treina junto, evolui junto."));

    // Amigos (exemplo) + convidar de verdade.
    const amigos = el("div", "com-amigos");
    const eu = el("button", "com-amigo");
    eu.type = "button";
    eu.append(el("span", "com-avatar", iniciais(nomePreferido)),
      el("span", null, "Você"));
    amigos.append(eu);
    for (const amigo of AMIGOS_EXEMPLO) {
      const item = el("button", "com-amigo");
      item.type = "button";
      item.title = "Exemplo";
      item.append(el("span", "com-avatar", amigo.iniciais),
        el("span", null, amigo.nome));
      amigos.append(item);
    }
    const convidar = el("button", "com-amigo convidar");
    convidar.type = "button";
    convidar.append(el("span", "com-avatar", "+"), el("span", null, "Convidar"));
    convidar.addEventListener("click", () => compartilhar(
      "Treina comigo no PeriodX: registre, analise e supere suas cargas."));
    amigos.append(convidar);
    raiz.append(amigos);

    // Desafio + ranking de exemplo, compactos no topo.
    const apoio = el("article", "com-cartao com-apoio");
    const desafioTopo = el("div", "com-ranking");
    desafioTopo.append(el("p", "com-rotulo", "Desafio da semana · 4 dias"),
      el("span", "com-selo exemplo", "EXEMPLO"));
    const desafioNumero = el("p", "com-desafio-numero");
    desafioNumero.append(document.createTextNode("101.600"),
      el("small", null, " / 120 mil kg"));
    const trilho = el("div", "com-trilho");
    const preenchido = el("i");
    preenchido.style.width = "85%";
    trilho.append(preenchido);
    const ranking = el("div", "com-ranking");
    const rankingTexto = el("p", "com-texto");
    rankingTexto.append(el("b", null, "Ranking da semana · "),
      document.createTextNode("você em 2º · 28.212 kg · 1º Marcos · 31.240 kg"));
    ranking.append(rankingTexto);
    apoio.append(desafioTopo, desafioNumero, trilho,
      el("p", "com-texto", "Faltam 18.400 kg do grupo"), ranking);
    raiz.append(apoio);

    // Abas do feed.
    const abas = el("div", "com-abas");
    abas.setAttribute("role", "tablist");
    for (const nome of ["Feed", "Amigos", "PRs", "Todos"]) {
      const botao = el("button", "com-aba" + (aba === nome ? " ativa" : ""), nome);
      botao.type = "button";
      botao.setAttribute("role", "tab");
      botao.setAttribute("aria-selected", String(aba === nome));
      botao.addEventListener("click", () => { aba = nome; renderizar(); });
      abas.append(botao);
    }
    raiz.append(abas);

    if (!proprios.length && aba !== "Amigos") {
      raiz.append(el("p", "com-vazio",
        "Seus treinos finalizados aparecem aqui, com o card por cima da sua " +
        "foto. Finalize uma sessão na aba Treino para estrear no feed."));
    }

    const todos = [...proprios, ...POSTS_EXEMPLO];
    const visiveis = todos.filter(post =>
      aba === "Amigos" ? !post.proprio :
      aba === "PRs" ? post.novoPr : true);
    visiveis.forEach(post => raiz.append(postEl(post, todos.indexOf(post))));
    if (!visiveis.length) {
      raiz.append(el("p", "com-vazio", "Nada por aqui ainda nesta aba."));
    }
    raiz.append(el("p", "com-fim", "Você viu os treinos recentes dos amigos."));
  }

  renderizar();
})();
