const ficha = document.querySelector("#treino-do-dia");
const lista = ficha.querySelector(".lista-exercicios");

function novoId() {
  return Array.from(crypto.getRandomValues(new Uint32Array(4))).join("-");
}

function criarExercicio(nome) {
  return { id: novoId(), nome, series: Array.from({ length: 3 }, criarSerie) };
}


const avisoSave = document.querySelector("#aviso-save");
let catalogo = { treinoDiaId: modeloFichaInicial.id, treinos: modelosDeTreino.map(fichaDoModelo) };
let ultimoSalvo;
let leituraBloqueada = false;
try {
  ultimoSalvo = localStorage.getItem(chaveFicha);
  catalogo = lerCatalogo(ultimoSalvo) || catalogo;
} catch {
  leituraBloqueada = true;
  mostrarFalha("Não foi possível abrir os dados salvos. A ficha padrão é temporária e o salvamento está bloqueado para preservar seus registros. Recarregue após corrigir o armazenamento.");
}
let estado = catalogo.treinos.find(t => t.id === catalogo.treinoDiaId);
let exercicios = estado.exercicios;

function mostrarFalha(texto) {
  avisoSave.hidden = false;
  avisoSave.textContent = texto;
}

function salvar(dados = estado, preferencias = catalogo.preferencias, treinoDiaId = catalogo.treinoDiaId,
    personalizados = catalogo.personalizados) {
  if (leituraBloqueada) {
    document.querySelector("#aviso-series").textContent = avisoSave.textContent;
    return false;
  }
  try {
    if (ultimoSalvo !== localStorage.getItem(chaveFicha)) {
      mostrarFalha("A ficha salva mudou em outra aba. Recarregue a página para usar a versão mais recente.");
      document.querySelector("#aviso-series").textContent = avisoSave.textContent;
      return false;
    }
    const treinos = [...catalogo.treinos];
    const indice = treinos.findIndex(t => t.id === dados.id);
    if (indice < 0) treinos.push(dados);
    else treinos[indice] = dados;
    return persistirCatalogo({ ...catalogo, preferencias, treinoDiaId, treinos, personalizados });
  } catch {
    const erro = "Falha ao salvar. Mantenha esta página aberta para preservar suas alterações.";
    mostrarFalha(erro);
    document.querySelector("#aviso-series").textContent = erro;
    return false;
  }
}

function persistirCatalogo(atualizado) {
  if (leituraBloqueada) return false;
  try {
    if (ultimoSalvo !== localStorage.getItem(chaveFicha)) {
      mostrarFalha("A ficha salva mudou em outra aba. Recarregue a página para usar a versão mais recente.");
      return false;
    }
    const versao = JSON.stringify(atualizado);
    lerCatalogo(versao);
    localStorage.setItem(chaveFicha, versao);
    catalogo = atualizado;
    ultimoSalvo = versao;
    avisoSave.hidden = true;
    document.querySelector("#aviso-series").textContent =
      "Cargas e repetições são salvas automaticamente neste navegador.";
    return true;
  } catch {
    mostrarFalha("Falha ao salvar. Mantenha esta página aberta para preservar suas alterações.");
    return false;
  }
}

const botaoIniciar = document.querySelector("#iniciar-treino");
const areaSessao = document.querySelector("#area-sessao");
const tituloSessao = document.querySelector("#titulo-sessao");
const tituloFicha = document.querySelector("#resumo-ficha");
const nomeAtual = document.querySelector("#titulo-exercicio");
const posicao = document.querySelector("#posicao-exercicio");
const corpoSeries = document.querySelector("#corpo-series");
const mensagem = document.querySelector("#mensagem-series");
const botaoProximo = document.querySelector("#proximo-exercicio");
const botaoAnterior = document.querySelector("#anterior-exercicio");
const botaoVoltar = document.querySelector("#voltar-ficha");
const botaoAdicionar = document.querySelector("#adicionar-serie");
const botaoDuplicar = document.querySelector("#duplicar-serie");
const volumeTotal = document.querySelector("#volume-total");
const botaoFinalizar = document.querySelector("#finalizar-treino");
const formatoKg = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 3 });
const preparacao = document.querySelector("#preparacao");
const tempoAtivo = document.querySelector("#tempo-ativo");
const valorDescanso = document.querySelector("#valor-descanso");
const estadoSerie = document.querySelector("#estado-serie");
const botaoIniciarSerie = document.querySelector("#iniciar-serie");
const botaoConcluirSerie = document.querySelector("#concluir-serie");
const duracaoDescanso = document.querySelector("#duracao-descanso");
const campoPersonalizado = document.querySelector("#campo-personalizado");
const segundosPersonalizados = document.querySelector("#segundos-personalizados");
const modoTolerancia = document.querySelector("#modo-tolerancia");
const valorTolerancia = document.querySelector("#valor-tolerancia");
const previaTolerancia = document.querySelector("#previa-tolerancia");
const avisoPreferencias = document.querySelector("#aviso-preferencias");
const tempoTotal = document.querySelector("#tempo-total");
const controleDescanso = document.querySelector("#controle-descanso");
const reiniciarDescanso = document.querySelector("#reiniciar-descanso");
const opcoesSessao = document.querySelector("#opcoes-sessao");
const dialogoPreferencias = document.querySelector("#preferencias-sessao");
const concluirPreferencias = document.querySelector("#fechar-preferencias");
const finalizarUltimo = document.querySelector("#finalizar-ultimo");
const preferenciasPadrao = { modo: "manual", duracaoMs: descansoPadraoMs };
const rotulosFase = {
  aguardando: "Aguardando a primeira série.",
  atividade: "Série em atividade.",
  descanso: "Descanso em andamento.",
  "descanso-pausado": "Descanso pausado.",
  pronta: "Descanso concluído.",
  finalizada: "Sessão finalizada."
};
let intervaloCronometros;
let serieAtual = 0;
let referenciaAtual;

function preferenciasAtuais() {
  return catalogo.preferencias ?? preferenciasPadrao;
}

function seriesDoTreino() {
  return estado.cronometros?.seriesPrevistas ?? exercicios.reduce((soma, ex) => soma + ex.series.length, 0);
}

function lerTolerancia() {
  const valor = valorTolerancia.value;
  return { tipo: modoTolerancia.value, valor: /^\d+$/.test(valor) ? Number(valor) : NaN };
}

function visualizarReserva() {
  const t = lerTolerancia();
  const auto = t.tipo === "serie";
  document.querySelector("#unidade-tolerancia").textContent = auto ? "Segundos por série prevista" : "Minutos por treino";
  valorTolerancia.max = auto ? "3600" : "1440";
  const valida = toleranciaValida(t);
  valorTolerancia.setAttribute("aria-invalid", String(!valida));
  concluirPreferencias.disabled = !valida || segundosPersonalizados.getAttribute("aria-invalid") === "true";
  if (!valida) {
    previaTolerancia.textContent = "Informe um inteiro entre 0 e " + valorTolerancia.max + ".";
    return;
  }
  const series = seriesDoTreino();
  const { limiteMs } = distribuirPausas(0, series, t);
  previaTolerancia.textContent = (auto ? series + (series === 1 ? " série × " : " séries × ") + t.valor + " s = " : "") +
    formatarTempo(limiteMs / 1000) + " de tolerância no treino.";
}

modoTolerancia.addEventListener("change", () => {
  const salva = preferenciasAtuais().tolerancia;
  valorTolerancia.value = salva?.tipo === modoTolerancia.value ? salva.valor : modoTolerancia.value === "serie" ? 30 : 15;
  visualizarReserva();
});
valorTolerancia.addEventListener("input", visualizarReserva);

function mostrarPreferencias() {
  const { duracaoMs } = preferenciasAtuais();
  const segundos = String(duracaoMs / 1000);
  const predefinido = Array.from(duracaoDescanso.options).some(opcao => opcao.value === segundos);
  duracaoDescanso.value = predefinido ? segundos : "personalizado";
  segundosPersonalizados.value = predefinido ? "" : segundos;
  campoPersonalizado.hidden = predefinido;

  segundosPersonalizados.removeAttribute("aria-invalid");
  avisoPreferencias.textContent = "";
  const t = preferenciasAtuais().tolerancia ?? toleranciaPadrao;
  modoTolerancia.value = t.tipo;
  valorTolerancia.value = t.valor;
  visualizarReserva();
}

function escolherDuracao() {
  const personalizada = duracaoDescanso.value === "personalizado";
  campoPersonalizado.hidden = !personalizada;
  const duracaoMs = duracaoPersonalizadaMs(personalizada ? segundosPersonalizados.value : duracaoDescanso.value);
  const invalida = duracaoMs === null;
  segundosPersonalizados.setAttribute("aria-invalid", String(invalida));
  visualizarReserva();
  avisoPreferencias.textContent = invalida ? "Informe um número inteiro de segundos maior que zero." : "";
  if (!invalida && duracaoMs !== preferenciasAtuais().duracaoMs &&
      !salvar(estado, { ...preferenciasAtuais(), duracaoMs })) mostrarPreferencias();
  atualizarControlesSerie();
}

duracaoDescanso.addEventListener("change", () => {
  escolherDuracao();
  if (!campoPersonalizado.hidden) segundosPersonalizados.focus();
});
segundosPersonalizados.addEventListener("input", escolherDuracao);


function exibirTempo(elemento, segundos, incluirHoras = false) {
  const texto = formatarTempo(segundos, incluirHoras);
  if (elemento.textContent !== texto) {
    elemento.textContent = texto;
    elemento.dateTime = `PT${segundos}S`;
  }
}

function sincronizarFase(agora) {
  const anterior = estado.cronometros;
  estado.cronometros = atualizarFase(anterior, agora, preferenciasAtuais().modo);
  return anterior !== estado.cronometros;
}

function atualizarControlesSerie() {
  if (areaSessao.hidden) return;
  const { fase } = estado.cronometros;
  const emAtividade = fase === "atividade";
  const invalida = segundosPersonalizados.getAttribute("aria-invalid") === "true";
  botaoIniciarSerie.hidden = emAtividade;
  botaoIniciarSerie.disabled = emAtividade || !proximaSerie();
  botaoIniciarSerie.querySelector("span").textContent = fase === "aguardando" ? "Iniciar primeira série" : "Iniciar próxima série";
  botaoConcluirSerie.hidden = !emAtividade;
  const series = exercicios[indiceAtual].series;
  botaoConcluirSerie.disabled = !emAtividade || invalida || series[serieAtual]?.concluida;
  corpoSeries.querySelectorAll(".status-serie").forEach((botao, i) => {
    botao.disabled = !series[i].concluida && (!emAtividade || invalida);
  });
  if (estadoSerie.textContent !== rotulosFase[fase]) estadoSerie.textContent = rotulosFase[fase];
  const acao = fase === "descanso" ? "pausar" : fase === "descanso-pausado" ? "retomar" : "iniciar";
  if (controleDescanso.dataset.acao !== acao) {
    const rotulo = { pausar: "Pausar descanso", retomar: "Retomar descanso", iniciar: "Iniciar descanso" }[acao];
    controleDescanso.dataset.acao = acao;
    controleDescanso.title = rotulo;
    controleDescanso.setAttribute("aria-label", rotulo);
    controleDescanso.replaceChildren(icone(acao === "pausar" ? "pause" : "play"));
  }
  reiniciarDescanso.disabled = acao === "iniciar";
  imersao.atualizar();
}

function atualizarCronometros() {
  if (areaSessao.hidden || document.hidden) return;
  const agora = Date.now();
  if (sincronizarFase(agora)) {
    salvar();
    atualizarControlesSerie();
  }
  const { ativoMs, descansoMs, restanteMs } = medirTempos(estado.cronometros, agora);
  const { pausasMs, limiteMs, ociosoMs } = distribuirPausas(
    medirOciosidade(estado.cronometros, agora), seriesDoTreino(), preferenciasAtuais().tolerancia);
  exibirTempo(document.querySelector("#tempo-pausas"), Math.floor(pausasMs / 1000));
  const saldo = document.querySelector("#saldo-tolerancia");
  const texto = "Tolerância restante · " + formatarTempo(Math.ceil((limiteMs - pausasMs) / 1000)) +
    " de " + formatarTempo(limiteMs / 1000);
  if (saldo.textContent !== texto) saldo.textContent = texto;
  exibirTempo(document.querySelector("#tempo-ocioso"), Math.floor(ociosoMs / 1000));
  exibirTempo(document.querySelector("#descanso-total"), Math.floor(descansoMs / 1000));
  const total = Math.max(1, tempoDecorridoMs(estado.cronometros.inicioMs, agora));
  document.querySelectorAll(".ritmo i").forEach((barra, i) => {
    barra.style.width = 100 * [ativoMs, descansoMs, pausasMs, ociosoMs][i] / total + "%";
  });
  exibirTempo(tempoTotal, Math.floor(tempoDecorridoMs(estado.cronometros.inicioMs, agora) / 1000), true);
  exibirTempo(tempoAtivo, Math.floor(ativoMs / 1000));
  exibirTempo(valorDescanso, Math.ceil(restanteMs / 1000));
  imersao.mostrarTempo(Math.ceil(restanteMs / 1000), agora);
}

function iniciarSerieAtual(evento) {
  if (areaSessao.hidden || botaoIniciarSerie.disabled) return;
  if (evento.currentTarget === botaoIniciarSerie && evento.detail > 1) return;
  // O destino anunciado no descanso também vale se a imersão for desativada.
  selecionarPendente();
  const agora = Date.now();
  sincronizarFase(agora);
  estado.cronometros = iniciarSerie(estado.cronometros, agora);
  salvar();
  atualizarControlesSerie();
  atualizarCronometros();
  if (!imersao.visivel() && !botaoConcluirSerie.disabled) botaoConcluirSerie.focus({ preventScroll: true });
}
botaoIniciarSerie.addEventListener("click", iniciarSerieAtual);
botaoConcluirSerie.addEventListener("click", evento => {
  if (evento.detail > 1 || botaoConcluirSerie.disabled || areaSessao.hidden) return;
  registrarConclusao(serieAtual);
});
document.addEventListener("visibilitychange", atualizarCronometros);
window.addEventListener("pageshow", atualizarCronometros);

function acionarDescanso(evento) {
  if (areaSessao.hidden || evento.currentTarget.disabled || evento.detail > 1) return;
  const agora = Date.now();
  const acao = evento.currentTarget === reiniciarDescanso ? "reiniciar" : controleDescanso.dataset.acao;
  const relogios = ajustarDescanso(estado.cronometros, acao, agora, preferenciasAtuais());
  if (relogios === estado.cronometros) return;
  estado.cronometros = relogios;
  salvar();
  atualizarControlesSerie();
  atualizarCronometros();
}
controleDescanso.addEventListener("click", acionarDescanso);
reiniciarDescanso.addEventListener("click", acionarDescanso);

document.addEventListener("pointerdown", evento => {
  if (opcoesSessao.open && !opcoesSessao.contains(evento.target)) opcoesSessao.open = false;
});
opcoesSessao.addEventListener("focusout", evento => {
  if (evento.relatedTarget && !opcoesSessao.contains(evento.relatedTarget)) opcoesSessao.open = false;
});
opcoesSessao.addEventListener("keydown", evento => {
  if (evento.key === "Escape" && opcoesSessao.open) {
    opcoesSessao.open = false;
    opcoesSessao.querySelector("summary").focus();
  }
});
document.querySelector("#abrir-preferencias").addEventListener("click", () => {
  opcoesSessao.open = false;
  mostrarPreferencias();
  dialogoPreferencias.showModal();
  duracaoDescanso.focus();
});
document.querySelector("#sair-preferencias").addEventListener("click", () => dialogoPreferencias.close());
concluirPreferencias.addEventListener("click", () => {
  const tolerancia = lerTolerancia();
  if (!toleranciaValida(tolerancia) || concluirPreferencias.disabled) return;
  const anterior = preferenciasAtuais().tolerancia ?? toleranciaPadrao;
  if ((anterior.tipo !== tolerancia.tipo || anterior.valor !== tolerancia.valor) &&
      !salvar(estado, { ...preferenciasAtuais(), tolerancia })) {
    avisoPreferencias.textContent = "Não foi possível salvar a tolerância. Verifique a ficha antes de tentar novamente.";
    return;
  }
  dialogoPreferencias.close();
  atualizarCronometros();
});
dialogoPreferencias.addEventListener("close", () => {
  mostrarPreferencias();
  atualizarControlesSerie();
  if (!areaSessao.hidden) opcoesSessao.querySelector("summary").focus();
});

// O ID acompanha o exercício mesmo quando ele muda de posição ou nome.
let indiceAtual = Math.max(0, exercicios.findIndex(ex => ex.id === estado.atual));

// Aceita carga zero e decimais com vírgula ou ponto.
// As repetições precisam ser números inteiros maiores que zero.
function atualizarAcoesSeries() {
  const ultima = exercicios[indiceAtual].series.at(-1);
  botaoDuplicar.disabled = !campoValido("carga", ultima.carga) || !campoValido("reps", ultima.reps);
  botaoAdicionar.disabled = false;
}

function serieConcluida(serie) {
  return serie.concluida && campoValido("carga", serie.carga) && campoValido("reps", serie.reps);
}

function calcularTotais() {
  let volume = 0;
  let quantidade = 0;
  for (const exercicio of exercicios) {
    for (const serie of exercicio.series) {
      if (serieConcluida(serie)) {
        quantidade++;
        volume += Number(serie.carga.replace(",", ".")) * Number(serie.reps);
      }
    }
  }
  return { volume, quantidade };
}

function atualizarVolume() {
  const { volume, quantidade } = calcularTotais();
  volumeTotal.textContent = formatoKg.format(volume);
  botaoFinalizar.disabled = quantidade === 0;
  finalizarUltimo.disabled = quantidade === 0;
  document.querySelector("#aviso-finalizar").hidden = finalizarUltimo.hidden || quantidade > 0;
}

function acrescentarSerie(duplicar) {
  const series = exercicios[indiceAtual].series;
  const nova = criarSerie();
  if (duplicar) {
    const ultima = series.at(-1);
    nova.carga = ultima.carga;
    nova.reps = ultima.reps;
  }
  series.push(nova);
  salvar();
  renderizarSeries();
  corpoSeries.lastElementChild.querySelector("input").focus();
  mensagem.textContent = `Série ${series.length} ${duplicar ? "duplicada" : "adicionada"}.`;
}

botaoAdicionar.addEventListener("click", () => acrescentarSerie(false));
botaoDuplicar.addEventListener("click", () => acrescentarSerie(true));

// Atualiza a aparência e a informação acessível do botão de conclusão.
function atualizarStatus(botao, serie, numeroSerie) {
  botao.classList.toggle("concluida", serie.concluida);

  botao.setAttribute("aria-pressed", String(serie.concluida));
  botao.setAttribute("aria-label", `Série ${numeroSerie} concluída`);
}

// Mantém a linha escolhida. Se o exercício acabou, procura na ordem da ficha,
// inclusive nos exercícios anteriores que o usuário possa ter pulado.
function proximaSerie() {
  for (let passo = 0; passo < exercicios.length; passo++) {
    const exercicio = (indiceAtual + passo) % exercicios.length;
    const { series } = exercicios[exercicio];
    if (!passo && !series[serieAtual].concluida) return { exercicio, serie: serieAtual };
    const serie = series.findIndex(s => !s.concluida);
    if (serie >= 0) return { exercicio, serie };
  }
  return null;
}

function selecionarPendente() {
  const destino = proximaSerie();
  if (!destino) return;
  if (destino.exercicio !== indiceAtual) {
    indiceAtual = destino.exercicio;
    estado.atual = exercicios[indiceAtual].id;
    atualizarExercicio();
  }
  if (destino.serie !== serieAtual) selecionarSerie(destino.serie);
}

function registrarConclusao(indice) {
  if (areaSessao.hidden || estado.cronometros.fase !== "atividade" ||
      segundosPersonalizados.getAttribute("aria-invalid") === "true") return;
  const serie = exercicios[indiceAtual].series[indice];
  if (serie.concluida) return;
  const linha = corpoSeries.rows[indice];
  const invalidos = [...linha.querySelectorAll("input")].filter(input => {
    const valido = campoValido(input.dataset.campo, input.value);
    input.setAttribute("aria-invalid", String(!valido));
    return !valido;
  });
  if (invalidos.length) {
    mensagem.textContent = "Informe uma carga igual ou maior que zero e repetições inteiras maiores que zero.";
    if (imersao.visivel()) imersao.mostrarErro(invalidos[0].dataset.campo, mensagem.textContent);
    else invalidos[0].focus();
    return;
  }
  const focoNoCard = document.activeElement === botaoConcluirSerie;
  serie.concluida = true;
  const ultima = (imersao.visivel() || estado.etapa) && !proximaSerie();
  const agora = Date.now();
  const parceiro = parceiroDaDupla(exercicios, indiceAtual);
  const correspondente = exercicios[parceiro]?.series[indice];
  const seguir = parceiro > indiceAtual && correspondente && !correspondente.concluida;
  const voltar = parceiro >= 0 && parceiro < indiceAtual && exercicios[parceiro].series.some(s => !s.concluida);
  // Se a confirmação for cancelada, a sessão segue disponível, sem descanso extra.
  const c = estado.cronometros;
  if (ultima) estado.cronometros = { ...finalizarCronometros(c, agora), fase: "pronta" };
  else if (seguir) {
    // Acumula o primeiro trecho e zera apenas o tempo da série da dupla.
    estado.cronometros = { ...c, ativoMs: medirTempos(c, agora).ativoMs, trechoInicioMs: agora };
  } else estado.cronometros = concluirSerie(c, agora, preferenciasAtuais().duracaoMs);
  if (seguir || voltar) {
    indiceAtual = parceiro;
    estado.atual = exercicios[parceiro].id;
    salvar();
    atualizarExercicio();
    if (seguir) selecionarSerie(indice);
    atualizarCronometros();
    if (!imersao.visivel() && seguir) irAte(nomeAtual);
    if (focoNoCard && voltar) botaoIniciarSerie.focus({ preventScroll: true });
    return;
  }
  salvar();
  atualizarStatus(linha.querySelector(".status-serie"), serie, indice + 1);
  atualizarVolume();
  mensagem.textContent = `Série ${indice + 1} concluída.`;
  const pendente = exercicios[indiceAtual].series.findIndex(s => !s.concluida);
  selecionarSerie(pendente < 0 ? indice : pendente);
  atualizarCronometros();
  if (ultima) return finalizarTreino();
  if (focoNoCard) botaoIniciarSerie.focus({ preventScroll: true });
}

// Monta a tabela com os valores guardados para o exercício atual.
function renderizarSeries() {
  corpoSeries.replaceChildren();

  exercicios[indiceAtual].series.forEach((serie, indiceSerie) => {
    const numeroSerie = indiceSerie + 1;
    const linha = document.createElement("tr");
    linha.addEventListener("focusin", () => selecionarSerie(indiceSerie));

    const numero = document.createElement("th");
    numero.scope = "row";
    numero.textContent = numeroSerie;

    linha.append(numero);

    const botao = document.createElement("button");
    botao.type = "button";
    botao.className = "status-serie";
    botao.append(icone("check"));

    // Cria um campo para carga e outro para repetições.
    ["carga", "reps"].forEach((campo) => {
      const celula = document.createElement("td");
      const input = document.createElement("input");

      input.type = "text";
      input.inputMode = campo === "carga" ? "decimal" : "numeric";
      input.dataset.campo = campo;
      input.value = serie[campo];
      input.placeholder = "—";
      input.autocomplete = "off";

      input.setAttribute(
        "aria-label",
        `${campo === "carga" ? "Carga em kg" : "Repetições"}, série ${numeroSerie}, ${exercicios[indiceAtual].nome}`
      );

      input.setAttribute(
        "aria-describedby",
        "titulo-referencia resumo-sessao-anterior diferenca-serie aviso-series mensagem-series"
      );

      if (serie[campo] !== "" && !campoValido(campo, serie[campo])) {
        input.setAttribute("aria-invalid", "true");
      }

      // Guarda a digitação antes de qualquer troca de exercício.
      function editar() {
        serie[campo] = input.value;
        input.setAttribute("aria-invalid", String(input.value !== "" && !campoValido(campo, input.value)));
        mensagem.textContent = "";

        // Alterar uma série concluída exige uma nova confirmação.
        if (serie.concluida) {
          serie.concluida = false;
          atualizarVolume();
          mensagem.textContent =
            `Série ${numeroSerie} alterada. Marque novamente quando concluída.`;
        }

        atualizarStatus(botao, serie, numeroSerie);
        selecionarSerie(indiceSerie);
        if (campo === "reps") atualizarPassos();
        atualizarAcoesSeries();
        salvar();
      }
      input.addEventListener("input", editar);

      function passo(delta) {
        const controle = document.createElement("button");
        controle.type = "button";
        controle.className = "passo-reps";
        controle.setAttribute("aria-describedby", "titulo-hoje resumo-hoje diferenca-serie");
        controle.textContent = delta < 0 ? "−" : "+";
        controle.setAttribute("aria-label", (delta < 0 ? "Diminuir" : "Aumentar") +
          " repetições, série " + numeroSerie + ", " + exercicios[indiceAtual].nome);
        controle.addEventListener("click", () => {
          if (controle.getAttribute("aria-disabled") === "true") {
            selecionarSerie(indiceSerie);
            return;
          }
          input.value = String(Number(input.value) + delta);
          editar();
        });
        return controle;
      }
      function atualizarPassos() {
        const valido = campoValido("reps", input.value);
        menos.setAttribute("aria-disabled", String(!valido || Number(input.value) <= 1));
        mais.setAttribute("aria-disabled", String(input.value !== "" &&
          (!valido || Number(input.value) >= Number.MAX_SAFE_INTEGER)));
      }
      let menos, mais;
      if (campo === "reps") {
        const grupo = document.createElement("div");
        grupo.className = "controle-reps";
        menos = passo(-1);
        mais = passo(1);
        grupo.append(menos, input, mais);
        celula.append(grupo);
        atualizarPassos();
      } else celula.append(input);
      linha.append(celula);
    });

    // Marca ou desmarca a conclusão da série.
    botao.addEventListener("click", evento => {
      if (areaSessao.hidden || botao.disabled || evento.detail > 1) return;
      selecionarSerie(indiceSerie);
      if (serie.concluida) {
        serie.concluida = false;
        atualizarVolume();

        salvar();
        atualizarStatus(botao, serie, numeroSerie);
        atualizarControlesSerie();
        mensagem.textContent =
          `Série ${numeroSerie} marcada como pendente.`;

        return;
      }

      registrarConclusao(indiceSerie);
    });

    atualizarStatus(botao, serie, numeroSerie);

    const status = document.createElement("td");
    status.append(botao);
    linha.append(status);

    corpoSeries.append(linha);
  });
  const series = exercicios[indiceAtual].series;
  const rascunho = series.findIndex(s => !s.concluida && (s.carga || s.reps));
  selecionarSerie(rascunho >= 0 ? rascunho : Math.max(0, series.findIndex(s => !s.concluida)));
  atualizarAcoesSeries();
  atualizarControlesSerie();
}

function selecionarSerie(indice) {
  corpoSeries.rows[serieAtual]?.removeAttribute("aria-current");
  serieAtual = indice;
  corpoSeries.rows[indice].setAttribute("aria-current", "true");
  const numero = indice + 1;
  const atual = exercicios[indiceAtual].series[indice];
  const anterior = serieEquivalente(referenciaAtual, numero);
  const resumo = document.querySelector("#resumo-sessao-anterior");
  document.querySelector("#titulo-hoje").textContent = "Hoje · Série " + numero;
  document.querySelector("#serie-em-foco").textContent = "Série " + numero;
  document.querySelector("#resumo-hoje").textContent = descreverSerie(atual);
  resumo.textContent = anterior ? descreverSerie(anterior) : "";
  const erro = atual.carga && !campoValido("carga", atual.carga) ? "Informe uma carga válida em kg, a partir de zero."
    : atual.reps && !campoValido("reps", atual.reps) ? "Use repetições inteiras a partir de 1." : "";
  const diferenca = compararSeries(anterior, atual);
  const resultado = erro || (leituraBloqueada ? "Histórico indisponível."
    : !anterior ? "Sem registro anterior para esta série."
    : diferenca || "Preencha a carga e as repetições de hoje para comparar.");
  const status = document.querySelector("#diferenca-serie");
  status.dataset.estado = erro ? "erro" : diferenca ? "comparado" : "neutro";
  if (status.textContent !== resultado) status.textContent = resultado;
  atualizarControlesSerie();
}

function mostrarSessaoAnterior(exercicio) {
  referenciaAtual = leituraBloqueada ? undefined : referenciaExercicio(estado, exercicio);
  const outraFicha = !leituraBloqueada && exercicio.guiaId &&
    registroMaisRecente(catalogo.treinos.filter(t => t.id !== estado.id),
      registro => registro.guiaId === exercicio.guiaId);
  const detalhes = document.querySelector("#registro-anterior");
  document.querySelector("#ultima-sessao-exercicio").open = false;
  detalhes.replaceChildren();
  if (!referenciaAtual && !outraFicha) {
    detalhes.textContent = leituraBloqueada ? "Histórico indisponível." : "Nenhuma sessão anterior deste exercício na ficha.";
    return;
  }
  for (const anterior of [referenciaAtual, outraFicha].filter(Boolean)) {
    const titulo = document.createElement("p");
    const origem = anterior === referenciaAtual ? "Nesta ficha" : "Outra ficha (só consulta)";
    titulo.textContent = origem + " · " + identificarSessao(anterior.sessao, anterior.indice);
    const itens = document.createElement("ul");
    for (const serie of [...anterior.registro.series].sort((a, b) => a.numero - b.numero)) {
      const linha = document.createElement("li");
      const nome = document.createElement("span");
      const valores = document.createElement("span");
      nome.textContent = "Série " + serie.numero;
      valores.textContent = descreverSerie(serie);
      linha.append(nome, valores);
      itens.append(linha);
    }
    detalhes.append(titulo, itens);
  }
}

function mostrarGuiaDaSessao(exercicio) {
  const figura = montarGuia(exercicio);
  const legenda = figura.querySelector("figcaption");
  if (legenda) {
    const instrucoes = document.createElement("details");
    instrucoes.className = "guia-instrucoes";
    const abrir = document.createElement("summary");
    abrir.title = "Como executar";
    abrir.setAttribute("aria-label", "Como executar " + exercicio.nome);
    abrir.append(icone("info"));
    const texto = document.createElement("p");
    texto.textContent = legenda.textContent;
    instrucoes.append(abrir, texto);
    legenda.replaceChildren(instrucoes);
  }
  document.querySelector("#guia-atual").replaceChildren(figura);
}

function atualizarExercicio() {
  const exercicio = exercicios[indiceAtual];
  nomeAtual.textContent = exercicio.nome;
  const grupo = guiaDoExercicio(exercicio)?.grupo;
  document.querySelector("#grupo-exercicio").textContent = grupo ? grupo + " · " : "";
  mostrarGuiaDaSessao(exercicio);
  mostrarSessaoAnterior(exercicio);
  posicao.textContent = `${indiceAtual + 1} de ${exercicios.length}`;
  document.querySelector("#progresso-exercicio").textContent = `${indiceAtual + 1}/${exercicios.length}`;
  document.querySelector("#arco-exercicio").setAttribute("stroke-dashoffset", 100 * (1 - (indiceAtual + 1) / exercicios.length));

  botaoAnterior.disabled = indiceAtual === 0;
  botaoProximo.disabled = indiceAtual === exercicios.length - 1;
  botaoProximo.hidden = botaoProximo.disabled;
  finalizarUltimo.hidden = !botaoProximo.hidden;

  mensagem.textContent = "";
  renderizarSeries();
  atualizarVolume();
}

// Move o foco e a rolagem até o título correspondente.
function irAte(elemento) {
  elemento.focus({ preventScroll: true });
  elemento.scrollIntoView({ block: "center" });
}

botaoIniciar.addEventListener("click", () => {
  if (!exercicios.length || !areaSessao.hidden) return;

  const agora = Date.now();
  estado.atual = exercicios[indiceAtual].id;
  estado.cronometros = migrarCronometros(estado.cronometros, agora, calcularTotais().quantidade > 0);
  estado.cronometros.seriesPrevistas ??= seriesDoTreino();
  delete estado.avancar;
  sincronizarFase(agora);
  salvar(estado, undefined, estado.id);
  mostrarPreferencias();
  preparacao.hidden = true;
  areaSessao.hidden = false;
  document.body.classList.add("sessao-aberta");
  atualizarExercicio();
  atualizarCronometros();
  intervaloCronometros ??= setInterval(atualizarCronometros, 250);
  botaoIniciar.setAttribute("aria-expanded", "true");

  if (!imersao.visivel()) irAte(tituloSessao);
});

botaoProximo.addEventListener("click", () => {
  if (indiceAtual >= exercicios.length - 1) return;

  indiceAtual += 1;
  estado.atual = exercicios[indiceAtual].id;
  salvar();
  atualizarExercicio();

  irAte(nomeAtual);
});

botaoAnterior.addEventListener("click", () => {
  if (indiceAtual === 0) return;

  indiceAtual -= 1;
  estado.atual = exercicios[indiceAtual].id;
  salvar();
  atualizarExercicio();

  irAte(nomeAtual);
});

function atualizarAcaoDaSessao() {
  botaoIniciar.classList.toggle("continuar", Boolean(estado.atual));
  botaoIniciar.textContent = estado.atual ? "Continuar treino do dia" : "Iniciar treino do dia";
}

function ocultarSessao() {
  imersao.ocultar();
  areaSessao.hidden = true;
  preparacao.hidden = false;
  opcoesSessao.open = false;
  document.body.classList.remove("sessao-aberta");
  clearInterval(intervaloCronometros);
  intervaloCronometros = undefined;
  botaoIniciar.setAttribute("aria-expanded", "false");
}

// O relógio usa o horário de início, inclusive enquanto a ficha fica aberta.
botaoVoltar.addEventListener("click", () => {
  ocultarSessao();
  atualizarFicha();
  irAte(tituloFicha);
});

botaoIniciar.disabled = exercicios.length === 0;

function finalizarTreino() {
  const { volume, quantidade } = calcularTotais();
  if (!quantidade || areaSessao.hidden) return;
  if (opcoesSessao.open) {
    opcoesSessao.open = false;
    opcoesSessao.querySelector("summary").focus({ preventScroll: true });
  }
  if (!window.confirm("Finalizar o treino? Apenas as séries marcadas como concluídas serão guardadas. Os campos de hoje ficarão vazios para a próxima sessão.")) return;

  const fim = Date.now();
  const { cronometros, ...fichaSemCronometros } = estado;
  const encerrados = finalizarCronometros(cronometros, fim, preferenciasAtuais().modo);
  const registros = [];
  for (const ex of exercicios) {
    const series = [];
    ex.series.forEach((s, indice) => {
      if (serieConcluida(s)) series.push({ numero: indice + 1, carga: s.carga.trim().replace(".", ","), reps: Number(s.reps) });
    });
    if (series.length) {
      const registro = { id: ex.id, nome: ex.nome, series };
      if (ex.guiaId) registro.guiaId = ex.guiaId;
      registros.push(registro);
    }
  }
  const { pausasMs, ociosoMs } = distribuirPausas(encerrados.ociosoMs, seriesDoTreino(), preferenciasAtuais().tolerancia);
  const sessao = {
    nome: estado.nome,
    fim: new Date(fim).toISOString(),
    duracaoMs: tempoDecorridoMs(cronometros.inicioMs, fim),
    ativoMs: encerrados.ativoMs,
    descansoMs: encerrados.descansoMs,
    pausasMs, ociosoMs,
    volume,
    exercicios: registros
  };
  // Grava o histórico e a ficha limpa juntos. Em caso de falha, a sessão continua aberta.
  const proximaFicha = aplicarPlanoAposSessao({
    ...fichaSemCronometros,
    atual: null,
    historico: [...(estado.historico || []), sessao],
    exercicios: exercicios.map(ex => ({ ...ex, series: ex.series.map(criarSerie) }))
  });
  if (proximaFicha.etapa) proximaFicha.avancar = true;
  if (!salvar(proximaFicha)) {
    irAte(avisoSave);
    return;
  }
  estado = proximaFicha;
  exercicios = estado.exercicios;
  ocultarSessao();
  atualizarFicha();
  document.querySelector("#detalhes-historico").open = true;
  irAte(ficha.querySelector(".link-historico"));
}
botaoFinalizar.addEventListener("click", finalizarTreino);
finalizarUltimo.addEventListener("click", finalizarTreino);
