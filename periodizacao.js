// Aba Periodização: mesociclo de exemplo rotulado (ainda sem backend de
// ciclos) com a ficha de hoje e o ciclo de fichas reais do usuário.
(function () {
  const raiz = document.querySelector("#periodizacao-conteudo");
  if (!raiz) return;

  const el = (tag, classe, texto) => {
    const node = document.createElement(tag);
    if (classe) node.className = classe;
    if (texto != null) node.textContent = texto;
    return node;
  };

  let catalogo = null;
  try { catalogo = lerCatalogo(); } catch { catalogo = null; }

  const SEMANA_ATUAL = 3, TOTAL_SEMANAS = 8;
  const faseAtual = faseDaSemana(SEMANA_ATUAL);

  raiz.append(el("p", "per-subtitulo", "Seu ciclo, semana a semana."));

  // Mesociclo atual (exemplo declarado).
  const meso = el("article", "per-cartao per-destaque");
  const topo = el("div", "per-linha-topo");
  const esquerda = el("div");
  esquerda.append(el("p", "per-rotulo", "Mesociclo atual"),
    el("p", "per-grande", "Hipertrofia"));
  const selos = el("div");
  selos.append(el("span", "per-selo", "EM ANDAMENTO"), document.createTextNode(" "),
    el("span", "per-selo exemplo", "EXEMPLO"));
  topo.append(esquerda, selos);
  const detalhe = el("p", "per-detalhe");
  detalhe.append(document.createTextNode(
    "Semana " + SEMANA_ATUAL + " de " + TOTAL_SEMANAS + " · fase de "),
    el("b", null, faseAtual.nome.toLowerCase()),
    document.createTextNode(" · faltam " + (TOTAL_SEMANAS - SEMANA_ATUAL) +
      " semanas · deload na semana 8"));
  const criador = el("div", "per-criador");
  criador.append(el("span", "per-avatar", "RC"));
  const criadorTexto = el("p");
  criadorTexto.append(document.createTextNode("Criado por "),
    el("b", null, "Rafael Costa"),
    document.createTextNode(", personal trainer · exemplo"));
  criador.append(criadorTexto);
  meso.append(topo, detalhe, criador);
  raiz.append(meso);

  // Fases do ciclo.
  raiz.append(el("h2", "per-secao", "Fases do ciclo"));
  const fases = el("div", "per-fases");
  for (const fase of FASES_MESOCICLO) {
    const item = el("div", "per-fase" + (fase === faseAtual ? " atual" : ""));
    item.append(el("b", null, fase.nome), el("small", null, fase.rotulo));
    fases.append(item);
  }
  raiz.append(fases);

  // Volume planejado por semana.
  const volume = el("article", "per-cartao");
  volume.append(el("p", "per-rotulo", "Volume planejado por semana"));
  const chamada = el("p", "per-texto");
  chamada.append(document.createTextNode("Sobe no volume, cai no deload — "),
    el("b", null, "de propósito"), document.createTextNode("."));
  volume.append(chamada);
  const barras = el("div", "per-barras");
  barras.setAttribute("role", "img");
  barras.setAttribute("aria-label",
    "Volume planejado sobe até a semana 5 e cai no deload da semana 8");
  for (const semana of volumePlanejadoSemanas()) {
    const coluna = el("div", "per-coluna" + (semana.semana === SEMANA_ATUAL ? " atual" : ""));
    const barra = el("i");
    barra.style.height = semana.percentual + "%";
    barra.title = "Semana " + semana.semana + " · " + semana.fase;
    coluna.append(barra, el("span", null,
      semana.semana === SEMANA_ATUAL ? "sem. " + semana.semana : String(semana.semana)));
    barras.append(coluna);
  }
  volume.append(barras);
  raiz.append(volume);

  // Calendário do ciclo.
  raiz.append(el("h2", "per-secao", "Calendário do ciclo"));
  const calendario = el("div", "per-calendario");
  for (let semana = 1; semana <= TOTAL_SEMANAS; semana++) {
    const estado = semana < SEMANA_ATUAL ? "feita" : semana === SEMANA_ATUAL ? "atual" : "";
    const item = el("div", "per-semana " + estado);
    item.append(
      el("b", null, semana < SEMANA_ATUAL ? "✓" : String(semana)),
      el("small", null, semana === SEMANA_ATUAL ? "atual"
        : semana === TOTAL_SEMANAS ? "deload" : "sem. " + semana));
    calendario.append(item);
  }
  raiz.append(calendario);

  // Ciclo de fichas e ficha de hoje: dado real do usuário quando existe.
  const ciclo = catalogo ? diaDoCiclo(catalogo) : null;
  const etapas = (catalogo?.treinos ?? []).filter(t => t.etapa).map(t => t.etapa);
  if (etapas.length) {
    raiz.append(el("p", "per-texto",
      "Ciclo das suas fichas: " + etapas.join(" · ")));
  }

  const hoje = el("article", "per-cartao per-hoje");
  const hojeEsquerda = el("div");
  hojeEsquerda.append(el("p", "per-rotulo", "Ficha de hoje no ciclo"));
  if (ciclo?.descanso) {
    hojeEsquerda.append(el("p", "per-grande", "Descanso"));
    hoje.append(hojeEsquerda, el("span", "per-selo", "RECUPERAÇÃO"));
  } else if (ciclo?.treino) {
    hojeEsquerda.append(el("p", "per-grande", ciclo.treino.nome));
    hoje.append(hojeEsquerda, el("span", "per-selo", "VOLUME +5%"));
  } else {
    hojeEsquerda.append(el("p", "per-grande", "C · Costas"));
    hoje.append(hojeEsquerda, el("span", "per-selo exemplo", "EXEMPLO"));
  }
  raiz.append(hoje);

  const meta = el("p", "per-texto");
  meta.append(el("b", null, "Meta da fase: "),
    document.createTextNode(
      "mais volume total que a semana passada, mantendo a faixa de 8–12 reps. " +
      "Na intensidade, a carga sobe e o volume desce."));
  raiz.append(meta);
})();
