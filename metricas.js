function campoValido(campo, valor) {
  const texto = String(valor ?? "").trim();
  if (campo === "carga") {
    return /^\d+([.,]\d+)?$/.test(texto) && Number.isFinite(Number(texto.replace(",", ".")));
  }
  return /^\d+$/.test(texto) && Number.isSafeInteger(Number(texto)) && Number(texto) > 0;
}

function compararSeries(anterior, atual) {
  if (![anterior, atual].every(s => s && campoValido("carga", s.carga) && campoValido("reps", s.reps))) return "";
  const carga = s => Number(String(s.carga).replace(",", "."));
  const kg = carga(atual) - carga(anterior);
  const reps = Number(atual.reps) - Number(anterior.reps);
  const sentido = valor => valor > 0 ? "a mais" : "a menos";
  const quantidade = Math.abs(reps);
  const textoReps = quantidade === 1 ? "uma repetição"
    : (quantidade === 2 ? "duas" : quantidade.toLocaleString("pt-BR")) + " repetições";
  const diferenca = textoReps + " " + sentido(reps);
  if (!kg) {
    if (!reps) return Number(atual.reps) === 1 ? "Mesma carga e uma repetição nos dois treinos."
      : "Mesma carga e mesmas " + Number(atual.reps).toLocaleString("pt-BR") + " repetições.";
    return diferenca[0].toUpperCase() + diferenca.slice(1) + " com a mesma carga.";
  }
  const peso = Math.abs(kg).toLocaleString("pt-BR", { maximumSignificantDigits: 12 });
  return peso + " kg " + sentido(kg) + (reps ? " e " + diferenca : " com as mesmas repetições") + ".";
}

function descreverSerie(serie) {
  const carga = campoValido("carga", serie.carga) ? String(serie.carga).trim().replace(".", ",") : "—";
  const reps = campoValido("reps", serie.reps) ? Number(serie.reps).toLocaleString("pt-BR") : "—";
  return carga + " kg × " + reps;
}

// O índice desempata finalizações no mesmo instante sem reordenar o histórico salvo.
function registroMaisRecente(fichas, corresponde, antesDe, agora = Date.now()) {
  let ultimo;
  for (const ficha of fichas) {
    const historico = ficha.historico ?? [];
    const limite = antesDe ? historico.indexOf(antesDe) : historico.length;
    for (const [indice, sessao] of historico.entries()) {
      const fim = Date.parse(sessao.fim);
      if (!Number.isFinite(fim) || fim > agora || (ultimo && fim < ultimo.fim)) continue;
      if (antesDe && (fim > Date.parse(antesDe.fim) ||
          (fim === Date.parse(antesDe.fim) && indice >= limite))) continue;
      const registro = sessao.exercicios.find(corresponde);
      if (registro) ultimo = { registro, sessao, fim, indice };
    }
  }
  return ultimo;
}

function referenciaExercicio(ficha, exercicio, antesDe) {
  return registroMaisRecente([ficha], registro => registro.id === exercicio.id &&
    (!registro.guiaId || !exercicio.guiaId || registro.guiaId === exercicio.guiaId), antesDe);
}

function serieEquivalente(referencia, numero) {
  return referencia?.registro.series.find(serie => serie.numero === numero);
}

function inicioDaSemana(data) {
  const segunda = new Date(data);
  segunda.setDate(segunda.getDate() - (segunda.getDay() + 6) % 7);
  segunda.setHours(0, 0, 0, 0);
  return segunda;
}

function contarSeriesRegistradas(sessao) {
  return sessao.exercicios.reduce((total, exercicio) => total + exercicio.series.length, 0);
}

function consultarHistorico(catalogo, agora = new Date()) {
  const sessoes = (catalogo?.treinos ?? [])
    .flatMap(ficha => ficha.historico ?? [])
    .map(sessao => ({ sessao, fim: Date.parse(sessao.fim) }))
    .filter(({ fim }) => fim <= agora)
    .sort((a, b) => a.fim - b.fim);
  const ultima = sessoes.at(-1);
  const semanaAtual = inicioDaSemana(agora);
  const semanaGrafico = inicioDaSemana(ultima?.fim ?? agora);
  const dias = Array.from({ length: 7 }, (_, indice) => {
    const dia = new Date(semanaGrafico);
    dia.setDate(dia.getDate() + indice);
    return { fim: dia.getTime(), volume: 0, treinos: 0 };
  });
  const semana = { treinos: 0, series: 0, volume: 0, duracaoMs: 0, comDuracao: 0, sessoes: [] };
  for (const { sessao, fim } of sessoes) {
    if (fim >= semanaGrafico) {
      const dia = dias[(new Date(fim).getDay() + 6) % 7];
      dia.volume += sessao.volume;
      dia.treinos++;
    }
    if (fim < semanaAtual) continue;
    semana.treinos++;
    semana.volume += sessao.volume;
    semana.series += contarSeriesRegistradas(sessao);
    semana.sessoes.push(sessao);
    if (sessao.duracaoMs === undefined) continue;
    semana.duracaoMs += sessao.duracaoMs;
    semana.comDuracao++;
  }
  return { ultimaSessao: ultima?.sessao, semana, dias: ultima ? dias : [] };
}

function agruparCargas(ficha, agora = new Date()) {
  const sessoes = (ficha?.historico ?? [])
    .map(sessao => ({ sessao, fim: Date.parse(sessao.fim) }))
    .filter(({ fim }) => fim <= agora)
    .sort((a, b) => a.fim - b.fim);
  const exercicios = new Map();
  for (const { sessao, fim } of sessoes) {
    for (const exercicio of sessao.exercicios) {
      if (!exercicios.has(exercicio.id)) exercicios.set(exercicio.id, { pontos: [] });
      const grupo = exercicios.get(exercicio.id);
      grupo.nome = exercicio.nome;
      const carga = exercicio.series.reduce((maior, serie) =>
        Math.max(maior, Number(serie.carga.replace(",", "."))), 0);
      grupo.pontos.push({ fim, carga });
      if (grupo.pontos.length > 4) grupo.pontos.shift();
    }
  }
  return exercicios;
}

// Volume de uma sessão: carga × repetições das séries concluídas registradas.
function volumeDoExercicio(exercicio) {
  return (exercicio?.series ?? []).reduce((total, serie) =>
    campoValido("carga", serie.carga) && campoValido("reps", serie.reps)
      ? total + Number(String(serie.carga).replace(",", ".")) * Number(serie.reps) : total, 0);
}

// Volume do exercício atual na sessão: só séries concluídas, com contagem.
function volumeExercicioAtual(exercicio) {
  const series = exercicio?.series ?? [];
  const concluidas = series.filter(serie =>
    serie.concluida && campoValido("carga", serie.carga) && campoValido("reps", serie.reps));
  return {
    volume: concluidas.reduce((total, serie) =>
      total + Number(String(serie.carga).replace(",", ".")) * Number(serie.reps), 0),
    concluidas: concluidas.length,
    total: series.length
  };
}

// Resumo ao finalizar: total, comparação com a sessão anterior da mesma ficha
// e volume individual. Sem sessão anterior, não inventa comparação.
function resumoVolume(ficha, sessao) {
  if (!sessao) return null;
  const historico = ficha?.historico ?? [];
  const indice = historico.indexOf(sessao);
  const anteriores = indice >= 0 ? historico.slice(0, indice) : historico.filter(s => s !== sessao);
  const exercicios = sessao.exercicios.map(ex => ({
    nome: ex.nome, series: ex.series.length, volume: volumeDoExercicio(ex)
  }));
  const total = exercicios.reduce((soma, ex) => soma + ex.volume, 0);
  const maior = Math.max(0, ...exercicios.map(ex => ex.volume));
  for (const ex of exercicios) ex.proporcao = maior ? ex.volume / maior : 0;
  const anterior = anteriores.at(-1) ?? null;
  const totalAnterior = anterior
    ? anterior.exercicios.reduce((soma, ex) => soma + volumeDoExercicio(ex), 0) : null;
  const delta = totalAnterior == null ? null : total - totalAnterior;
  const ultimas = [...anteriores.slice(-3).map(s => ({
    volume: s.exercicios.reduce((soma, ex) => soma + volumeDoExercicio(ex), 0), atual: false
  })), { volume: total, atual: true }];
  return { total, exercicios, anterior, totalAnterior, delta,
    percentual: delta == null || !totalAnterior ? null : delta / totalAnterior * 100, ultimas };
}
