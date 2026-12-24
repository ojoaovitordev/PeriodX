const imersao = (() => {
  const normal = document.querySelector(".sessao-treino");
  const tela = document.querySelector("#imersao");
  const abrir = document.querySelector("#modo-imersao");
  const opcoes = document.querySelector("#opcoes-imersao");
  const titulo = document.querySelector("#nome-imersao");
  const balao = tela.querySelector(".balao-imersao");
  const serie = document.querySelector("#serie-imersao");
  const descanso = document.querySelector("#descanso-imersao");
  const saldo = document.querySelector("#saldo-imersao");
  const relogioSerie = document.querySelector("#relogio-serie");
  const tempoSerie = document.querySelector("#tempo-serie");
  const proxima = document.querySelector("#proxima-imersao");
  const iniciar = document.querySelector("#iniciar-imersao");
  const concluir = document.querySelector("#concluir-imersao");
  const pausar = document.querySelector("#pausa-imersao");
  const erro = document.querySelector("#erro-imersao");
  const campos = {
    carga: document.querySelector("#carga-imersao"),
    reps: document.querySelector("#reps-imersao")
  };
  const modo = () => preferenciasAtuais().imersao ?? "desativado";
  const habilitada = () => modo() !== "desativado";
  const visivel = () => !tela.hidden;
  const tema = document.querySelector('meta[name="theme-color"]');
  const corNormal = tema.content;
  let ultimaTroca = -Infinity;

  function ocultar() {
    if (tela.hidden) return;
    tela.hidden = true;
    normal.hidden = false;
    document.body.classList.remove("em-imersao");
    tema.content = corNormal;
    erro.textContent = "";
    abrir.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }

  function atualizar(escolhaImediata = false) {
    abrir.classList.toggle("ativo", habilitada());
    const { fase } = estado.cronometros;
    const ativa = fase === "atividade";
    // Ao escolher o modo antes da primeira série, permite preparar os valores
    // sem iniciar o relógio de atividade pelo usuário.
    const preparando = fase === "aguardando" && (escolhaImediata || visivel());
    const pausa = fase === "descanso-pausado";
    const intervalo = fase === "descanso" || pausa || fase === "pronta";
    const mostrarSerie = ativa || preparando;
    if (!habilitada() || (!mostrarSerie && !(intervalo && modo() === "completo"))) return ocultar();
    const destino = proximaSerie();
    if (!destino || (mostrarSerie && exercicios[indiceAtual].series[serieAtual].concluida)) return ocultar();

    const exercicio = exercicios[destino.exercicio];
    const novaEtapa = tela.hidden || tela.dataset.etapa !== fase || tela.dataset.exercicio !== exercicio.id;
    tela.dataset.exercicio = exercicio.id;
    balao.classList.toggle("nome-longo", exercicio.nome.length > 36);
    const posicao = `Série ${destino.serie + 1} de ${exercicio.series.length}`;
    normal.hidden = true;
    tela.hidden = false;
    tela.dataset.etapa = fase;
    document.body.classList.add("em-imersao");
    tema.content = "#000000";
    serie.hidden = !mostrarSerie;
    descanso.hidden = mostrarSerie;
    concluir.hidden = !ativa;
    relogioSerie.hidden = !ativa;
    iniciar.hidden = ativa;
    iniciar.querySelector("span").textContent = botaoIniciarSerie.querySelector("span").textContent;
    pausar.hidden = mostrarSerie || fase === "pronta";
    if (mostrarSerie) {
      titulo.textContent = exercicio.nome;
      document.querySelector("#posicao-imersao").textContent = posicao;
      for (const [nome, campo] of Object.entries(campos)) {
        const valor = exercicio.series[serieAtual][nome];
        if (campo.value !== valor) campo.value = valor;
        campo.classList.toggle("longo", valor.replace(/[.,]/, "").length > 3);
        campo.setAttribute("aria-invalid", String(valor !== "" && !campoValido(nome, valor)));
      }
    } else {
      titulo.textContent = fase === "pronta" ? "Descanso concluído" : "Descanso";
      proxima.textContent = `${exercicio.nome} · ${posicao}`;
      pausar.replaceChildren(icone(pausa ? "play" : "pause"), pausa ? "Retomar" : "Pausar");
    }
    if (novaEtapa) {
      erro.textContent = "";
      if (ativa || pausar.hidden || document.activeElement !== pausar) {
        balao.focus({ preventScroll: true });
        window.scrollTo(0, 0);
      }
    }
  }

  function mostrarTempo(segundos, agora) {
    if (tela.hidden) return;
    if (!relogioSerie.hidden) {
      const decorrido = tempoDecorridoMs(estado.cronometros.trechoInicioMs, agora);
      exibirTempo(tempoSerie, Math.floor(decorrido / 1000));
    }
    if (descanso.hidden) return;
    exibirTempo(saldo, segundos);
    saldo.classList.toggle("longo", saldo.textContent.length > 5);
  }

  function escolher(valor) {
    opcoes.close();
    // Consultar uma linha já concluída na tabela não deve reabrir o registro.
    if (valor !== "desativado" && estado.cronometros.fase === "atividade") selecionarPendente();
    if (modo() !== valor) {
      const preferencias = { ...preferenciasAtuais(), imersao: valor };
      if (!salvar(estado, preferencias)) {
        // A saída continua disponível mesmo sem espaço para gravar a preferência.
        if (valor === "desativado") catalogo.preferencias = preferencias;
        ocultar();
        abrir.classList.toggle("ativo", habilitada());
        irAte(avisoSave);
        return;
      }
    }
    atualizar(true);
    atualizarCronometros();
  }

  abrir.addEventListener("click", () => {
    opcoesSessao.open = false;
    for (const botao of opcoes.querySelectorAll("[data-modo]")) {
      botao.setAttribute("aria-pressed", String(botao.dataset.modo === modo()));
    }
    opcoes.showModal();
    opcoes.querySelector('[aria-pressed="true"]').focus();
  });
  document.querySelector("#fechar-imersao").onclick = () => opcoes.close();
  for (const botao of opcoes.querySelectorAll("[data-modo]")) {
    botao.onclick = () => escolher(botao.dataset.modo);
  }
  document.querySelector("#sair-imersao").onclick = () => escolher("desativado");

  // A tabela continua responsável pela validação, pelo rascunho e pelo salvamento.
  for (const [nome, campo] of Object.entries(campos)) {
    campo.addEventListener("input", () => {
      ultimaTroca = -Infinity;
      const original = corpoSeries.rows[serieAtual].querySelector(`[data-campo="${nome}"]`);
      original.value = campo.value;
      original.dispatchEvent(new Event("input", { bubbles: true }));
      erro.textContent = avisoSave.hidden ? "" : avisoSave.textContent;
    });
  }

  function mostrarErro(nome, texto) {
    erro.textContent = texto;
    campos[nome].setAttribute("aria-invalid", "true");
    campos[nome].focus();
  }

  // No celular o segundo toque pode atingir o novo botão na mesma posição.
  const repetido = evento => evento.detail > 0 && evento.timeStamp - ultimaTroca < 400;
  concluir.onclick = evento => {
    if (concluir.hidden || tela.hidden || repetido(evento) || botaoConcluirSerie.disabled) return;
    const atual = exercicios[indiceAtual].series[serieAtual];
    registrarConclusao(serieAtual);
    if (atual.concluida) ultimaTroca = evento.timeStamp;
  };
  iniciar.onclick = evento => {
    if (iniciar.hidden || tela.hidden || repetido(evento)) return;
    iniciarSerieAtual(evento);
    if (estado.cronometros.fase === "atividade") ultimaTroca = evento.timeStamp;
  };
  pausar.onclick = evento => {
    if (!pausar.hidden && visivel()) acionarDescanso(evento);
  };

  return { atualizar, ocultar, mostrarTempo, mostrarErro, visivel };
})();
