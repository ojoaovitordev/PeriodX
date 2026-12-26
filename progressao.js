// Aba Progressão: lê o catálogo local e mostra a evolução real registrada.
// Sem sessões finalizadas, estados vazios honestos — nenhum número inventado.
(function () {
  const raiz = document.querySelector("#progressao-conteudo");
  if (!raiz) return;

  const el = (tag, classe, texto) => {
    const node = document.createElement(tag);
    if (classe) node.className = classe;
    if (texto != null) node.textContent = texto;
    return node;
  };
  const kg = valor => valor.toLocaleString("pt-BR", { maximumFractionDigits: 1 }) + " kg";
  const numero = valor => valor.toLocaleString("pt-BR", { maximumFractionDigits: 1 });

  let catalogo = null;
  try { catalogo = lerCatalogo(); } catch { catalogo = null; }

  const grupoPorGuia = new Map();
  if (typeof guiasPorId !== "undefined") {
    for (const [id, guia] of guiasPorId) grupoPorGuia.set(id, guia.grupo);
  }
  for (const item of catalogo?.personalizados ?? []) grupoPorGuia.set(item.id, item.grupo);

  const exercicios = evolucaoExercicios(catalogo, grupoPorGuia);
  const tops = topPorGrupo(exercicios);
  let selecionado = tops[0] ?? exercicios[0] ?? null;
  let metrica = "carga";
  let listaAberta = false;

  // Faixa de reps da ficha atual do exercício, para a progressão dupla.
  function faixaDoExercicio(item) {
    for (const ficha of catalogo?.treinos ?? []) {
      const ex = ficha.exercicios.find(e => (e.guiaId ?? e.id) === item.chave);
      if (ex?.repeticoes) return ex.repeticoes;
    }
    return null;
  }

  function grafico(item) {
    const pontos = item.pontos.slice(-8);
    const largura = 340, altura = 150, base = 128, topo = 22;
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", `0 0 ${largura} ${altura}`);
    svg.setAttribute("class", "prog-grafico");
    svg.setAttribute("role", "img");
    svg.setAttribute("aria-label",
      "Gráfico de " + item.nome + ": carga máxima e volume por sessão");
    const criar = (tag, atributos, texto) => {
      const node = document.createElementNS("http://www.w3.org/2000/svg", tag);
      for (const [nome, valor] of Object.entries(atributos)) node.setAttribute(nome, valor);
      if (texto != null) node.textContent = texto;
      svg.append(node);
      return node;
    };
    const maxCarga = Math.max(...pontos.map(p => p.cargaMaxima), 1);
    const maxVolume = Math.max(...pontos.map(p => p.volume), 1);
    const passo = largura / pontos.length;
    const x = i => passo * i + passo / 2;
    const yCarga = v => base - (v / maxCarga) * (base - topo);
    pontos.forEach((ponto, i) => {
      const alturaBarra = Math.max(4, ponto.volume / maxVolume * (base - topo));
      criar("rect", { class: "barra" + (i === pontos.length - 1 ? " ultima" : ""),
        x: x(i) - Math.min(16, passo * .32), y: base - alturaBarra,
        width: Math.min(32, passo * .64), height: alturaBarra, rx: 5 });
      const data = new Date(ponto.fim).toLocaleDateString("pt-BR",
        { day: "2-digit", month: "2-digit" });
      criar("text", { class: "eixo", x: x(i), y: altura - 4, "text-anchor": "middle" },
        i === pontos.length - 1 ? "Última" : data);
    });
    if (pontos.length > 1) {
      criar("polyline", { class: "linha",
        points: pontos.map((p, i) => x(i) + "," + yCarga(p.cargaMaxima)).join(" ") });
    }
    pontos.forEach((ponto, i) => {
      criar("circle", { class: "ponto" + (i === pontos.length - 1 ? " ultima" : ""),
        cx: x(i), cy: yCarga(ponto.cargaMaxima), r: i === pontos.length - 1 ? 5 : 3.5 });
    });
    const ultima = pontos.at(-1);
    criar("text", { class: "valor", x: x(pontos.length - 1),
      y: Math.max(12, yCarga(ultima.cargaMaxima) - 10), "text-anchor": "middle" },
      numero(ultima.cargaMaxima) + " kg");
    return svg;
  }

  function secaoEvolucao() {
    const frag = document.createDocumentFragment();
    const linha = el("div", "prog-secao-linha");
    linha.append(el("h2", "prog-secao", "Evolução por exercício"));
    const botao = el("button", "prog-botao-fichas", "☰ Exercícios das fichas");
    botao.type = "button";
    botao.setAttribute("aria-expanded", String(listaAberta));
    botao.addEventListener("click", () => { listaAberta = !listaAberta; renderizar(); });
    linha.append(botao);
    frag.append(linha);

    if (!exercicios.length) {
      frag.append(el("p", "prog-vazio",
        "Nenhum treino finalizado ainda. Finalize uma sessão na aba Treino e sua evolução aparece aqui."));
      return frag;
    }

    const chips = el("div", "prog-chips");
    for (const item of tops) {
      const chip = el("button", "prog-chip" + (item === selecionado ? " ativo" : ""));
      chip.type = "button";
      chip.append(el("small", null, item.grupo), document.createTextNode(item.nome));
      chip.addEventListener("click", () => { selecionado = item; renderizar(); });
      chips.append(chip);
    }
    frag.append(chips);

    if (listaAberta) {
      const lista = el("div", "prog-cartao prog-lista-fichas");
      for (const ficha of catalogo.treinos) {
        lista.append(el("h3", null, ficha.nome));
        for (const ex of ficha.exercicios) {
          const item = exercicios.find(e => e.chave === (ex.guiaId ?? ex.id));
          const botaoEx = el("button", item && item === selecionado ? "ativo" : null);
          botaoEx.type = "button";
          botaoEx.append(el("span", null, ex.nome),
            el("small", null, item
              ? kg(item.pontos.at(-1).cargaMaxima) + (item === selecionado ? " ✓" : "")
              : "sem registro"));
          botaoEx.disabled = !item;
          if (item) botaoEx.addEventListener("click", () => {
            selecionado = item; listaAberta = false; renderizar();
          });
          lista.append(botaoEx);
        }
      }
      frag.append(lista);
    }

    const item = selecionado;
    const ultima = item.pontos.at(-1);
    const primeira = item.pontos[0];
    const cartao = el("article", "prog-cartao prog-destaque");
    const topo = el("div", "prog-linha-topo");
    const esquerda = el("div");
    esquerda.append(el("p", "prog-rotulo", item.nome));
    const grande = el("p", "prog-grande");
    if (metrica === "carga") {
      grande.append(document.createTextNode(numero(ultima.cargaMaxima) + " "), el("small", null, "kg"));
    } else {
      grande.append(document.createTextNode(numero(ultima.volume) + " "), el("small", null, "kg de volume"));
    }
    esquerda.append(grande);
    const deltaCarga = ultima.cargaMaxima - primeira.cargaMaxima;
    const delta = el("p", "prog-delta");
    if (item.pontos.length > 1) {
      delta.append(el("b", null, (deltaCarga > 0 ? "▲ +" : deltaCarga < 0 ? "▼ −" : "● ") +
        kg(Math.abs(deltaCarga))),
        document.createTextNode(" em " + item.pontos.length + " sessões · volume " + kg(ultima.volume)));
    } else {
      delta.textContent = "Primeira sessão registrada · volume " + kg(ultima.volume);
    }
    esquerda.append(delta);
    const toggle = el("div", "prog-toggle");
    for (const [valor, rotulo] of [["carga", "Carga"], ["volume", "Volume"]]) {
      const botaoToggle = el("button", metrica === valor ? "ativo" : null, rotulo);
      botaoToggle.type = "button";
      botaoToggle.addEventListener("click", () => { metrica = valor; renderizar(); });
      toggle.append(botaoToggle);
    }
    topo.append(esquerda, toggle);
    cartao.append(topo, grafico(item));
    const legenda = el("p", "prog-legenda");
    legenda.append(el("span", "prog-amostra"), document.createTextNode("Carga máxima"),
      el("span", "prog-amostra barra"), document.createTextNode("Volume da sessão"));
    cartao.append(legenda);
    frag.append(cartao);

    const sugestao = sugestaoProximaCarga(item, faixaDoExercicio(item));
    if (sugestao) {
      const cartaoSug = el("article", "prog-cartao prog-sugestao");
      cartaoSug.append(el("p", "prog-rotulo", "Próximo treino · Sugestão"));
      const linhaSug = el("div", "prog-sug-linha");
      const valor = el("p", "prog-sug-valor");
      valor.append(document.createTextNode(numero(sugestao.carga) + " "), el("small", null, "kg"));
      linhaSug.append(valor);
      if (sugestao.subiu) linhaSug.append(el("span", "prog-selo", "+" + numero(sugestao.incremento) + " kg"));
      cartaoSug.append(linhaSug, el("p", "prog-texto", sugestao.motivo));
      frag.append(cartaoSug);
    }

    const recordes = recordesExercicio(item);
    if (recordes) {
      frag.append(el("h2", "prog-secao", "Recordes"));
      const grade = el("div", "prog-prs");
      const cards = [
        { valor: kg(recordes.maiorCarga), nome: "Maior carga", selo: recordes.novoPrCarga },
        { valor: kg(recordes.maiorVolume), nome: "Maior volume num treino" },
        { valor: recordes.maisReps.reps + " reps", nome: "Mais repetições · " + kg(recordes.maisReps.carga) }
      ];
      for (const card of cards) {
        const artigo = el("article", "prog-cartao prog-pr");
        if (card.selo) artigo.append(el("span", "prog-selo", "NOVO PR"));
        artigo.append(el("p", "prog-pr-valor", card.valor), el("p", "prog-pr-nome", card.nome));
        grade.append(artigo);
      }
      frag.append(grade);
    }
    return frag;
  }

  function secaoGrupos() {
    const frag = document.createDocumentFragment();
    frag.append(el("h2", "prog-secao", "Volume da semana por grupo"));
    const grupos = volumeSemanaPorGrupo(catalogo, grupoPorGuia);
    if (!grupos.length) {
      frag.append(el("p", "prog-vazio", "Nenhum treino finalizado nesta semana ainda."));
      return frag;
    }
    const cartao = el("article", "prog-cartao prog-grupos");
    const maior = grupos[0].volume;
    for (const item of grupos) {
      const linha = el("div", "prog-grupo");
      const trilho = el("div", "prog-trilho");
      const preenchimento = el("i");
      preenchimento.style.width = Math.max(4, item.volume / maior * 100) + "%";
      trilho.append(preenchimento);
      linha.append(el("span", null, item.grupo), trilho, el("strong", null, kg(item.volume)));
      cartao.append(linha);
    }
    frag.append(cartao);
    return frag;
  }

  function secaoConsistencia() {
    const frag = document.createDocumentFragment();
    frag.append(el("h2", "prog-secao", "Consistência"));
    const dados = consistencia(catalogo);
    if (!dados.total) {
      frag.append(el("p", "prog-vazio", "Sua sequência começa no primeiro treino finalizado."));
      return frag;
    }
    const cartao = el("article", "prog-cartao prog-consistencia");
    const numeros = el("div", "prog-numeros");
    for (const [valor, rotulo] of [
      [dados.treinosSemana, "treinos na semana"],
      [dados.sequenciaSemanas, dados.sequenciaSemanas === 1 ? "semana seguida" : "semanas seguidas"],
      [dados.treinosMes, "treinos no mês"]
    ]) {
      const bloco = el("div");
      bloco.append(el("strong", null, String(valor)), el("span", null, rotulo));
      numeros.append(bloco);
    }
    const semana = el("div", "prog-semana");
    ["S", "T", "Q", "Q", "S", "S", "D"].forEach((letra, i) => {
      const dia = el("div", "prog-dia" + (dados.diasSemana[i] ? " feito" : ""));
      dia.append(el("i", null, dados.diasSemana[i] ? "✓" : ""), el("span", null, letra));
      semana.append(dia);
    });
    cartao.append(numeros, semana);
    frag.append(cartao);
    return frag;
  }

  function renderizar() {
    raiz.replaceChildren(
      el("p", "prog-subtitulo", "Sua evolução, sessão a sessão."),
      secaoEvolucao(), secaoGrupos(), secaoConsistencia());
  }
  renderizar();
})();
