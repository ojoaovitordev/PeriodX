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
