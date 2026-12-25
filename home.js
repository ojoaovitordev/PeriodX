(() => {
  const porId = id => document.getElementById(id);
  const escrever = (id, texto) => { porId(id).textContent = texto; };
  const numero = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 3 });
  const compacto = new Intl.NumberFormat("pt-BR", { notation: "compact", maximumFractionDigits: 1 });
  const cientifico = new Intl.NumberFormat("pt-BR", { notation: "scientific", maximumFractionDigits: 1 });
  const diferenca = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 3, signDisplay: "exceptZero" });
  const dataCurta = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "2-digit" });
  const dataCompleta = new Intl.DateTimeFormat("pt-BR", { dateStyle: "long" });
  const diasDaSemana = ["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"];
  const grafico = porId("grafico-evolucao");
  const indicador = porId("indicador-evolucao");
  const seletorExercicio = porId("exercicio-evolucao");
  const detalhesSemana = porId("detalhes-semana");
  const ritmoHistorico = criarCardTempo(porId("ritmo-historico"));
  let dias;
  let cargas;
  let sessoesSemana = [];
  let viradaDoDia;
  let falhaLeitura;

  function quantidade(valor, singular, plural) {
    return numero.format(valor) + " " + (valor === 1 ? singular : plural);
  }

  function formatoAbreviado(valor) {
    return valor >= 1e15 ? cientifico : compacto;
  }

  function quilogramas(volume, abreviar = false) {
    if (!Number.isFinite(volume)) return "Indisponível";
    const formato = abreviar && volume >= 100000 ? formatoAbreviado(volume) : numero;
    return formato.format(volume) + " kg";
  }

  function duracaoCurta(ms) {
    if (!Number.isSafeInteger(ms)) return "—";
    const minutos = Math.floor(ms / 60000);
    if (minutos >= 60) {
      const resto = minutos % 60;
      return Math.floor(minutos / 60) + "h" + (resto ? String(resto).padStart(2, "0") : "");
    }
    return minutos || !ms ? minutos + " min" : Math.floor(ms / 1000) + " s";
  }

  function dataRelativa(fim, agora) {
    const hoje = new Date(agora).setHours(0, 0, 0, 0);
    const dia = new Date(fim).setHours(0, 0, 0, 0);
    const distancia = Math.round((hoje - dia) / 86400000);
    if (distancia < 2) return distancia === 0 ? "Hoje" : "Ontem";
    return distancia < 7 ? "Há " + distancia + " dias" : dataCurta.format(fim);
  }

  function mostrarFicha(ficha, descanso) {
    const plano = planoDaFicha(ficha);
    document.querySelector(".home-treino-nome").textContent = plano?.nome ?? "Ficha indisponível";
    escrever("exercicios-do-dia", plano ? quantidade(plano.exercicios.length, "exercício", "exercícios") : "");
    porId("plano-agendado").hidden = !ficha?.proximoPlano;
    const iniciar = porId("iniciar-treino-home");
    if (!ficha && !falhaLeitura) {
      escrever("nome-treino-home", "Nenhuma ficha cadastrada");
      escrever("exercicios-do-dia", "0 exercícios");
      iniciar.querySelector("span").textContent = "Criar minha ficha";
      iniciar.href = "treino.html#criar";
      iniciar.removeAttribute("aria-disabled");
      return;
    }
    if (descanso) {
      escrever("nome-treino-home", "Descanso");
      escrever("exercicios-do-dia", "Amanhã · " + plano.nome);
      iniciar.querySelector("span").textContent = "Ver ciclo";
      iniciar.href = "treino.html";
      iniciar.removeAttribute("aria-disabled");
      return;
    }
    iniciar.querySelector("span").textContent = ficha?.atual ? "Continuar treino" : "Iniciar treino";
    if (falhaLeitura) {
      iniciar.removeAttribute("href");
      iniciar.setAttribute("aria-disabled", "true");
    } else {
      iniciar.href = "treino.html#iniciar";
      iniciar.removeAttribute("aria-disabled");
    }
  }

  function mostrarSemana(semana, agora) {
    const { treinos, volume, duracaoMs, comDuracao, series, sessoes } = semana;
    porId("metricas-semana").hidden = falhaLeitura;
    porId("abrir-semana").disabled = falhaLeitura;
    escrever("total-treinos-semana", numero.format(treinos));
    escrever("volume-semana", quilogramas(volume, true));
    porId("volume-semana").title = quilogramas(volume);
    escrever("tempo-semana", treinos && !comDuracao ? "—" : duracaoCurta(duracaoMs));
    let aviso = "";
    if (falhaLeitura) aviso = "Resumo semanal indisponível.";
    else if (!treinos) aviso = "Nenhum treino finalizado nesta semana.";
    else if (comDuracao < treinos) aviso = comDuracao
      ? "Tempo registrado em " + comDuracao + " de " + treinos + " treinos."
      : "Os treinos desta semana foram salvos sem duração.";
    escrever("aviso-semana", aviso);
    const periodo = dataCurta.format(inicioDaSemana(agora)) + " a " + dataCurta.format(agora);
    escrever("periodo-semana", falhaLeitura ? aviso
      : periodo + " · " + quantidade(series, "série concluída", "séries concluídas"));
    sessoesSemana = sessoes;
    if (detalhesSemana.open) preencherDetalhesSemana();
    if (!treinos && !falhaLeitura) escrever("periodo-semana", periodo + " · " + aviso);
  }

  function preencherDetalhesSemana() {
    const lista = document.createDocumentFragment();
    for (let indice = sessoesSemana.length - 1; indice >= 0; indice--) {
      const sessao = sessoesSemana[indice];
      const item = document.createElement("li");
      const nome = document.createElement("strong");
      nome.textContent = sessao.nome;
      const dados = document.createElement("span");
      dados.textContent = [dataCurta.format(Date.parse(sessao.fim)), quilogramas(sessao.volume),
        sessao.duracaoMs === undefined ? "Duração não registrada" : duracaoCurta(sessao.duracaoMs)].join(" · ");
      item.append(nome, dados);
      lista.append(item);
    }
    porId("sessoes-semana").replaceChildren(lista);
  }

  function mostrarHistorico(sessao, agora, ficha) {
    mostrarSessaoHistorica(sessao, ficha);
    porId("aviso-historico").hidden = Boolean(sessao);
    const data = porId("data-ultimo-treino");
    data.hidden = !sessao;
    if (!sessao) {
      data.removeAttribute("datetime");
      data.removeAttribute("title");
      data.textContent = "";
      for (const id of ["nome-ultimo-treino", "exercicios-ultimo-treino", "series-ultimo-treino", "volume-ultimo-treino"]) escrever(id, "");
      porId("detalhes-historico").querySelector("summary").setAttribute("aria-label", "Ver cargas da sessão");
      escrever("aviso-historico", falhaLeitura
        ? "Não foi possível ler os dados locais. Seus registros não foram alterados."
        : "Nenhum treino finalizado neste navegador.");
      porId("detalhes-historico").open = false;
      return;
    }
    const fim = Date.parse(sessao.fim);
    data.dateTime = sessao.fim;
    data.title = dataCompleta.format(fim);
    data.textContent = dataRelativa(fim, agora);
    escrever("nome-ultimo-treino", sessao.nome);
    escrever("exercicios-ultimo-treino", quantidade(sessao.exercicios.length, "exercício", "exercícios"));
    escrever("series-ultimo-treino", quantidade(contarSeriesRegistradas(sessao), "série", "séries"));
    escrever("volume-ultimo-treino", quilogramas(sessao.volume, true));
    porId("detalhes-historico").querySelector("summary").setAttribute("aria-label", "Ver cargas da sessão de " + sessao.nome);
  }

  function desenharGrafico() {
    const volume = indicador.value === "volume";
    const pontos = volume ? dias : cargas.get(seletorExercicio.value)?.pontos ?? [];
    const valores = pontos.map(ponto => volume ? ponto.volume : ponto.carga);
    const temDados = pontos.length > 0 && valores.every(Number.isFinite);
    porId("filtro-carga").hidden = volume;
    porId("dados-evolucao").hidden = !temDados;
    porId("aviso-evolucao").hidden = temDados;
    indicador.disabled = falhaLeitura;
    grafico.replaceChildren();
    porId("eixo-evolucao").replaceChildren();
    escrever("variacao-evolucao", "");
    if (!temDados) {
      escrever("aviso-evolucao", falhaLeitura || pontos.length ? "Evolução indisponível."
        : volume ? "Finalize seu primeiro treino para ver o volume por dia."
          : "Finalize um treino desta ficha para ver a evolução de carga.");
      return;
    }
    escrever("descricao-evolucao", volume
      ? "Volume diário (kg) · " + dataCurta.format(dias[0].fim) + " a " + dataCurta.format(dias[6].fim)
      : "Maior carga (kg) em até quatro sessões.");
    const maximo = Math.max(...valores) || 1;
    for (const marco of [maximo, maximo / 2, 0]) {
      const rotulo = document.createElement("span");
      rotulo.textContent = marco >= 10000 ? formatoAbreviado(marco).format(marco) : numero.format(marco);
      porId("eixo-evolucao").append(rotulo);
    }
    pontos.forEach((ponto, indice) => {
      const valor = valores[indice];
      const item = document.createElement("li");
      item.title = dataCompleta.format(ponto.fim) + " · " + (volume && !ponto.treinos ? "Sem treino" : quilogramas(valor));
      const leitura = document.createElement("strong");
      leitura.className = "sr-only";
      leitura.textContent = item.title;
      const barra = document.createElement("span");
      barra.className = "home-barra";
      barra.setAttribute("aria-hidden", "true");
      barra.style.height = (valor / maximo * 100) + "%";
      if (!volume || ponto.treinos) barra.style.minHeight = "2px";
      const data = document.createElement("time");
      data.dateTime = new Date(ponto.fim).toISOString();
      data.textContent = volume ? diasDaSemana[indice] : dataCurta.format(ponto.fim);
      data.setAttribute("aria-hidden", "true");
      item.append(leitura, barra, data);
      grafico.append(item);
    });
    if (!volume) escrever("variacao-evolucao", pontos.length < 2
      ? "Registre outra sessão para comparar as cargas."
      : diferenca.format(valores.at(-1) - valores[0]) + " kg entre a primeira e a última sessão exibidas.");
  }

  function prepararComparacoes(catalogo, agora) {
    const painel = porId("evolucao-series");
    const seletor = porId("sessao-evolucao");
    const lista = painel.querySelector("ul");
    const sessoes = (catalogo?.treinos ?? []).flatMap(ficha =>
      (ficha.historico ?? []).map((sessao, indice) => ({ ficha, sessao, indice })))
      .filter(({ sessao }) => Date.parse(sessao.fim) <= agora)
      .reverse().sort((a, b) => Date.parse(b.sessao.fim) - Date.parse(a.sessao.fim));
    painel.hidden = !sessoes.length;
    lista.replaceChildren();
    escrever("identificacao-sessao", "");
    seletor.replaceChildren(...sessoes.map(({ sessao, indice }, i) => {
      const opcao = new Option(dataCurta.format(Date.parse(sessao.fim)) + " · #" + (indice + 1) + " · " + sessao.nome, String(i));
      opcao.title = identificarSessao(sessao, indice);
      return opcao;
    }));
    function exibir() {
      const escolha = sessoes[seletor.selectedIndex];
      lista.replaceChildren();
      if (!painel.open || !escolha) return;
      const { ficha, sessao } = escolha;
      const data = new Date(sessao.fim).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });
      escrever("identificacao-sessao", [data, quantidade(contarSeriesRegistradas(sessao), "série", "séries"),
        quilogramas(sessao.volume)].join(" · "));
      ritmoHistorico.mostrar(sessao);
      ritmoHistorico.expandir(true);
      preencherComparacoes(lista, ficha, sessao);
    }
    seletor.onchange = exibir;
    painel.ontoggle = exibir;
    exibir();
  }

  function atualizarHome() {
    let catalogo;
    falhaLeitura = false;
    try {
      catalogo = lerCatalogo();
    } catch {
      falhaLeitura = true;
    }
    const agora = new Date();
    const amanha = new Date(agora);
    amanha.setHours(24, 0, 0, 0);
    clearTimeout(viradaDoDia);
    viradaDoDia = setTimeout(atualizarHome, amanha - agora);
    const nomePreferido = catalogo?.preferencias?.nomePreferido?.trim() || localStorage.getItem("periodx.nomePreferido")?.trim();
    porId("saudacao").innerHTML = "";
    porId("saudacao").append(nomePreferido ? `Fala, ${nomePreferido}! ` : "Fala! ");
    const punho = document.createElement("span");
    punho.setAttribute("aria-hidden", "true");
    punho.textContent = "👊";
    porId("saudacao").append(punho);
    const dia = catalogo && diaDoCiclo(catalogo, agora);
    const ficha = falhaLeitura ? null : dia?.treino;
    const historico = consultarHistorico(catalogo, agora);
    mostrarFicha(ficha, dia?.descanso);
    mostrarSemana(historico.semana, agora);
    const dona = catalogo?.treinos.find(t => t.historico?.includes(historico.ultimaSessao));
    mostrarHistorico(historico.ultimaSessao, agora, dona);
    prepararComparacoes(catalogo, agora);
    dias = historico.dias;
    cargas = agruparCargas(ficha, agora);
    const selecionado = seletorExercicio.value;
    seletorExercicio.replaceChildren(...Array.from(cargas, ([id, { nome }]) => new Option(nome, id)));
    if (cargas.has(selecionado)) seletorExercicio.value = selecionado;
    desenharGrafico();
  }

  porId("abrir-semana").addEventListener("click", () => {
    preencherDetalhesSemana();
    detalhesSemana.showModal();
  });
  detalhesSemana.addEventListener("close", () => porId("sessoes-semana").replaceChildren());
  indicador.addEventListener("change", desenharGrafico);
  seletorExercicio.addEventListener("change", desenharGrafico);
  window.addEventListener("pageshow", evento => {
    if (evento.persisted) atualizarHome();
  });
  window.addEventListener("storage", evento => {
    if (evento.key === chaveFicha || evento.key === null) atualizarHome();
  });
  window.addEventListener("periodx:catalogo-restaurado", atualizarHome);
  const dialogoPerfil = porId("perfil");
  function abrirPerfil(secao) {
    let nome = "";
    try { nome = lerCatalogo()?.preferencias?.nomePreferido ?? ""; } catch { /* mantém o reserva abaixo */ }
    porId("nome-preferido").value = nome || localStorage.getItem("periodx.nomePreferido") || "";
    dialogoPerfil.showModal();
    if (secao) porId(secao).scrollIntoView();
    else dialogoPerfil.scrollTop = 0;
  }
  // Menu flutuante do usuário: Perfil/Login, Backup, Tema e Configurações.
  const botaoUsuario = porId("abrir-perfil");
  const menuUsuario = porId("menu-usuario");
  function atualizarMenuUsuario() {
    const sessao = typeof lerSessaoConta === "function" ? lerSessaoConta() : null;
    let nome = "";
    try { nome = lerCatalogo()?.preferencias?.nomePreferido ?? ""; } catch { /* usa a reserva */ }
    nome = nome || localStorage.getItem("periodx.nomePreferido") || "";
    porId("menu-perfil-rotulo").textContent = sessao ? "Perfil" : "Login";
    porId("menu-perfil-nome").textContent = sessao ? nome : "";
    porId("menu-tema-atual").textContent = temaAtual() === "claro" ? "Claro" : "Escuro";
  }
  function fecharMenuUsuario() {
    menuUsuario.hidden = true;
    botaoUsuario.setAttribute("aria-expanded", "false");
  }
  botaoUsuario.addEventListener("click", evento => {
    evento.stopPropagation();
    if (!menuUsuario.hidden) { fecharMenuUsuario(); return; }
    atualizarMenuUsuario();
    menuUsuario.hidden = false;
    botaoUsuario.setAttribute("aria-expanded", "true");
  });
  document.addEventListener("click", evento => {
    if (!menuUsuario.hidden && !menuUsuario.contains(evento.target)) fecharMenuUsuario();
  });
  document.addEventListener("keydown", evento => {
    if (evento.key === "Escape" && !menuUsuario.hidden) {
      fecharMenuUsuario();
      botaoUsuario.focus();
    }
  });
  porId("menu-perfil").addEventListener("click", () => {
    fecharMenuUsuario();
    const sessao = typeof lerSessaoConta === "function" ? lerSessaoConta() : null;
    if (sessao) abrirPerfil();
    else porId("abrir-conta").click();
  });
  porId("menu-backup").addEventListener("click", () => {
    fecharMenuUsuario();
    abrirPerfil("backup-local");
  });
  porId("menu-configuracoes").addEventListener("click", () => {
    fecharMenuUsuario();
    abrirPerfil();
  });
  porId("menu-tema").addEventListener("click", () => {
    alternarTema();
    atualizarMenuUsuario();
  });
  window.addEventListener("periodx:tema", atualizarMenuUsuario);
  // Cancelar e o X fecham sem salvar o nome digitado.
  const fecharPerfilSemSalvar = () => {
    sessionStorage.setItem("periodx.nomePreferidoAdiado", "1");
    dialogoPerfil.close();
  };
  porId("fechar-perfil").addEventListener("click", fecharPerfilSemSalvar);
  porId("fechar-perfil-x").addEventListener("click", fecharPerfilSemSalvar);
  porId("form-perfil").addEventListener("submit", () => {
    const nome = porId("nome-preferido").value.trim().slice(0, 40);
    if (nome) localStorage.setItem("periodx.nomePreferido", nome);
    else localStorage.removeItem("periodx.nomePreferido");
    try {
      const catalogo = lerCatalogo();
      if (catalogo) {
        const preferencias = { modo: "manual", duracaoMs: descansoPadraoMs, ...catalogo.preferencias };
        if (nome) preferencias.nomePreferido = nome; else delete preferencias.nomePreferido;
        localStorage.setItem(chaveFicha, JSON.stringify(validarCatalogo({ ...catalogo, preferencias })));
      }
    } catch { /* o nome já ficou salvo localmente */ }
    atualizarHome();
  });
  atualizarHome();
  // Primeira abertura sem nome preferido: pergunta antes de qualquer outra coisa.
  let nomeSalvo = localStorage.getItem("periodx.nomePreferido")?.trim();
  try { nomeSalvo = lerCatalogo()?.preferencias?.nomePreferido?.trim() || nomeSalvo; } catch { /* segue sem nome */ }
  if (location.hash === "#backup-local") {
    // Links antigos de backup abrem direto nas configurações, na seção certa.
    dialogoPerfil.showModal();
    porId("backup-local").scrollIntoView();
  } else if (!nomeSalvo && !sessionStorage.getItem("periodx.nomePreferidoAdiado")) {
    porId("nome-preferido").value = "";
    dialogoPerfil.showModal();
  }
})();
