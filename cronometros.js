const descansoPadraoMs = 90_000;

function milissegundosValidos(valor) {
  return Number.isSafeInteger(valor) && valor >= 0;
}

function duracaoPersonalizadaMs(texto) {
  if (typeof texto !== "string" || !/^\d+$/.test(texto.trim())) return null;
  const duracaoMs = Number(texto.trim()) * 1000;
  return duracaoMs > 0 && milissegundosValidos(duracaoMs) ? duracaoMs : null;
}

// A reserva é única. Uma pausa pode usar o saldo de várias séries.
const toleranciaPadrao = { tipo: "serie", valor: 30 };

function toleranciaValida(t) {
  return !!t && ["serie", "treino"].includes(t.tipo) &&
    Number.isSafeInteger(t.valor) && t.valor >= 0 && t.valor <= (t.tipo === "serie" ? 3600 : 1440);
}

function distribuirPausas(excedenteMs, seriesPrevistas, tolerancia = toleranciaPadrao) {
  if (!milissegundosValidos(excedenteMs) || !Number.isSafeInteger(seriesPrevistas) || seriesPrevistas < 0 ||
      !toleranciaValida(tolerancia)) throw new RangeError("Dados de tolerância inválidos.");
  const limiteMs = tolerancia.valor * (tolerancia.tipo === "serie" ? seriesPrevistas * 1000 : 60000);
  if (!milissegundosValidos(limiteMs)) throw new RangeError("Tolerância inválida.");
  const pausasMs = Math.min(excedenteMs, limiteMs);
  return { limiteMs, pausasMs, ociosoMs: excedenteMs - pausasMs };
}

function validarPreferencias(preferencias) {
  return !!preferencias && milissegundosValidos(preferencias.duracaoMs) &&
    (preferencias.imersao === undefined || ["desativado", "serie", "completo"].includes(preferencias.imersao)) &&
    preferencias.duracaoMs > 0 && preferencias.duracaoMs % 1000 === 0 &&
    (preferencias.tolerancia === undefined || toleranciaValida(preferencias.tolerancia)) &&
    (preferencias.tema === undefined || ["claro", "escuro"].includes(preferencias.tema)) &&
    (preferencias.nomePreferido === undefined || (typeof preferencias.nomePreferido === "string" && preferencias.nomePreferido.trim().length >= 1 && preferencias.nomePreferido.trim().length <= 40)) &&
    ["manual", "automatico"].includes(preferencias.modo);
}

function descansoLegadoValido(descanso) {
  const duracaoValida = valor => milissegundosValidos(valor) && valor > 0 && valor <= descansoPadraoMs;
  if (descanso === null) return true;
  if (descanso?.fase === "correndo") {
    return milissegundosValidos(descanso.inicioMs) && duracaoValida(descanso.duracaoMs);
  }
  return descanso?.fase === "pausado" && duracaoValida(descanso.restanteMs);
}

function cronometrosValidos(c) {
  if (!c || !milissegundosValidos(c.inicioMs)) return false;
  if (!Object.hasOwn(c, "fase")) return descansoLegadoValido(c.descanso);
  if (!milissegundosValidos(c.ativoMs) || !milissegundosValidos(c.descansoMs)) return false;
  if ([c.preparacaoMs, c.pausaManualMs, c.pausaDesdeMs].some(v => v != null && !milissegundosValidos(v))) return false;
  if (c.pausaDesdeMs != null && c.fase !== "descanso-pausado") return false;
  if (c.seriesPrevistas !== undefined && (!Number.isSafeInteger(c.seriesPrevistas) || c.seriesPrevistas < 0 || c.seriesPrevistas > 1000000)) return false;
  if (c.ociosoMs !== undefined && !milissegundosValidos(c.ociosoMs)) return false;
  if (c.ociosoDesdeMs != null && (c.fase !== "pronta" || !milissegundosValidos(c.ociosoDesdeMs))) return false;
  if (c.fase === "descanso" || c.fase === "descanso-pausado") {
    if (!milissegundosValidos(c.duracaoDescansoMs) || c.duracaoDescansoMs === 0) return false;
    if (c.saldoDescansoMs != null && (!milissegundosValidos(c.saldoDescansoMs) ||
        c.saldoDescansoMs === 0 || c.saldoDescansoMs > c.duracaoDescansoMs)) return false;
    return c.fase === "descanso" ? milissegundosValidos(c.trechoInicioMs) :
      c.trechoInicioMs === null && c.saldoDescansoMs != null;
  }
  if (c.duracaoDescansoMs !== null || c.saldoDescansoMs != null) return false;
  if (c.fase === "atividade") return milissegundosValidos(c.trechoInicioMs);
  return ["aguardando", "pronta", "finalizada"].includes(c.fase) && c.trechoInicioMs === null;
}

function tempoDecorridoMs(inicioMs, agora) {
  return Math.max(0, agora - inicioMs);
}

function criarCronometros(agora) {
  return { inicioMs: agora, preparacaoMs: 0, pausaManualMs: 0, fase: "aguardando", ociosoMs: 0, ativoMs: 0, descansoMs: 0,
    trechoInicioMs: null, duracaoDescansoMs: null };
}

function migrarCronometros(antigos, agora, temConcluidas = false) {
  if (antigos?.fase !== undefined) return antigos;
  const c = criarCronometros(antigos?.inicioMs ?? agora);
  const descanso = antigos?.descanso;
  if (!descanso) return temConcluidas ? { ...c, fase: "pronta" } : c;

  // Cada descanso legado começava em 90 s. A pausa guardava só o saldo.
  const saldoDescansoMs = descanso.fase === "pausado" ? descanso.restanteMs : descanso.duracaoMs;
  const pausado = descanso.fase === "pausado";
  return { ...c, fase: pausado ? "descanso-pausado" : "descanso", trechoInicioMs: pausado ? null : descanso.inicioMs,
    duracaoDescansoMs: descansoPadraoMs, saldoDescansoMs, descansoMs: descansoPadraoMs - saldoDescansoMs };
}

function medirTempos(c, agora) {
  const trechoMs = c.trechoInicioMs === null ? 0 : tempoDecorridoMs(c.trechoInicioMs, agora);
  const saldoInicial = c.saldoDescansoMs ?? c.duracaoDescansoMs ?? 0;
  const descansoAtualMs = c.fase === "descanso" ? Math.min(trechoMs, saldoInicial) : 0;
  return {
    ativoMs: c.ativoMs + (c.fase === "atividade" ? trechoMs : 0),
    descansoMs: c.descansoMs + descansoAtualMs,
    restanteMs: saldoInicial - descansoAtualMs
  };
}

// O acumulado da sessão aberta é bruto. O resumo aplica a tolerância uma vez.
// O vencimento é calculado pelo relógio, mesmo com a aba suspensa.
function medirOciosidade(c, agora) {
  const acumulado = c.ociosoMs ?? 0;
  if (c.fase === "descanso") {
    const limite = c.trechoInicioMs + (c.saldoDescansoMs ?? c.duracaoDescansoMs);
    return acumulado + tempoDecorridoMs(limite, agora);
  }
  return acumulado + (c.ociosoDesdeMs == null ? 0 : tempoDecorridoMs(c.ociosoDesdeMs, agora));
}

function atualizarFase(c, agora) {
  const saldoInicial = c.saldoDescansoMs ?? c.duracaoDescansoMs;
  if (c.fase !== "descanso" || tempoDecorridoMs(c.trechoInicioMs, agora) < saldoInicial) return c;
  return { ...c, fase: "pronta", trechoInicioMs: null,
    ociosoDesdeMs: c.trechoInicioMs + saldoInicial,
    descansoMs: c.descansoMs + saldoInicial, duracaoDescansoMs: null, saldoDescansoMs: null };
}

// Preparação e pausa manual não consomem a reserva nem geram segmentos.
function temposNeutros(c, agora) {
  return {
    preparacaoMs: c.fase === "aguardando" ? tempoDecorridoMs(c.inicioMs, agora) : c.preparacaoMs,
    pausaManualMs: c.pausaManualMs === undefined ? undefined : c.pausaManualMs +
      (c.pausaDesdeMs == null ? 0 : tempoDecorridoMs(c.pausaDesdeMs, agora)),
    pausaDesdeMs: null
  };
}

// A tela e o histórico usam a mesma leitura do relógio para todas as parcelas.
function resumoTempo(c, agora, tolerancia = toleranciaPadrao) {
  const { ativoMs, descansoMs } = medirTempos(c, agora);
  const seriesPrevistas = c.seriesPrevistas ?? 0;
  const { pausasMs, limiteMs, ociosoMs } = distribuirPausas(medirOciosidade(c, agora), seriesPrevistas, tolerancia);
  const { preparacaoMs, pausaManualMs } = temposNeutros(c, agora);
  return {
    duracaoMs: tempoDecorridoMs(c.inicioMs, agora), ativoMs, descansoMs, pausasMs, ociosoMs,
    preparacaoMs, pausaManualMs, seriesPrevistas, tolerancia: { ...tolerancia }, toleranciaTotalMs: limiteMs
  };
}

function distribuicaoTempo(resumo) {
  const { duracaoMs } = resumo;
  let fim = 0;
  return ["ativoMs", "descansoMs", "pausasMs", "ociosoMs"].map(chave => {
    const tempo = resumo[chave];
    const percentual = tempo == null || duracaoMs == null ? null : duracaoMs > 0 ? tempo / duracaoMs * 100 : 0;
    fim = Math.min(100, fim + (percentual ?? 0));
    return { chave, tempo, percentual, fim };
  });
}

function iniciarSerie(c, agora) {
  if (!["aguardando", "pronta", "descanso", "descanso-pausado"].includes(c.fase)) return c;
  return { ...c, ...temposNeutros(c, agora), ociosoMs: medirOciosidade(c, agora), ociosoDesdeMs: null, fase: "atividade", trechoInicioMs: agora, duracaoDescansoMs: null, saldoDescansoMs: null,
    descansoMs: medirTempos(c, agora).descansoMs };
}

function concluirSerie(c, agora, duracaoMs) {
  if (c.fase !== "atividade" || !milissegundosValidos(duracaoMs) || duracaoMs === 0) return c;
  return comecarDescanso(c, agora, duracaoMs);
}

function comecarDescanso(c, agora, duracaoMs) {
  return { ...c, ...temposNeutros(c, agora), ociosoMs: medirOciosidade(c, agora), ociosoDesdeMs: null, fase: "descanso", trechoInicioMs: agora, duracaoDescansoMs: duracaoMs,
    saldoDescansoMs: null, ativoMs: medirTempos(c, agora).ativoMs };
}

function ajustarDescanso(c, acao, agora, preferencias) {
  // Um clique feito no limite do vencimento só resolve o intervalo que estava na tela.
  const atual = atualizarFase(c, agora, preferencias.modo);
  if (atual !== c || c.fase === "finalizada") return atual;
  const pausado = c.fase === "descanso-pausado";
  const correndo = c.fase === "descanso";
  if (acao === "iniciar" && !pausado && !correndo && validarPreferencias(preferencias)) {
    return comecarDescanso(c, agora, preferencias.duracaoMs);
  }
  if (acao === "retomar" && pausado) {
    return { ...c, ...temposNeutros(c, agora), fase: "descanso", trechoInicioMs: agora };
  }
  const { descansoMs, restanteMs } = medirTempos(c, agora);
  if (acao === "pausar" && correndo) {
    return { ...c, fase: "descanso-pausado", pausaDesdeMs: agora, trechoInicioMs: null, saldoDescansoMs: restanteMs, descansoMs };
  }
  if (acao === "reiniciar" && (pausado || correndo)) {
    return { ...c, trechoInicioMs: pausado ? null : agora, saldoDescansoMs: c.duracaoDescansoMs, descansoMs };
  }
  return c;
}

function finalizarCronometros(c, agora, modo) {
  if (c.fase === "finalizada") return c;
  const faseAtual = atualizarFase(c, agora, modo);
  const { ativoMs, descansoMs } = medirTempos(faseAtual, agora);
  return { ...faseAtual, ...temposNeutros(faseAtual, agora), fase: "finalizada", ociosoMs: medirOciosidade(faseAtual, agora), ociosoDesdeMs: null, ativoMs, descansoMs,
    trechoInicioMs: null, duracaoDescansoMs: null, saldoDescansoMs: null };
}

function formatarTempo(segundos, incluirHoras = false) {
  const horas = Math.floor(segundos / 3600);
  const partes = [Math.floor(segundos % 3600 / 60), segundos % 60];
  if (horas > 0 || incluirHoras) partes.unshift(horas);
  return partes.map(numero => String(numero).padStart(2, "0")).join(":");
}
