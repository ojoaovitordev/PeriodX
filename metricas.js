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

// --- Aba Progressão -------------------------------------------------------
// Grupo muscular vem da biblioteca (guiaId) ou do personalizado; sem grupo
// conhecido, o exercício entra como "Outros" — nunca inventa classificação.
function grupoDoExercicio(registro, grupoPorGuia) {
  return grupoPorGuia?.get(registro.guiaId ?? registro.id) ?? "Outros";
}

// Série histórica por exercício: um ponto por sessão finalizada, em ordem.
function evolucaoExercicios(catalogo, grupoPorGuia, agora = new Date()) {
  const exercicios = new Map();
  const sessoes = (catalogo?.treinos ?? [])
    .flatMap(ficha => (ficha.historico ?? []).map(sessao => ({ ficha, sessao })))
    .map(({ ficha, sessao }) => ({ ficha, sessao, fim: Date.parse(sessao.fim) }))
    .filter(({ fim }) => Number.isFinite(fim) && fim <= agora)
    .sort((a, b) => a.fim - b.fim);
  for (const { ficha, sessao, fim } of sessoes) {
    // O movimento pode aparecer em várias linhas da mesma sessão.
    const pontos = new Map();
    for (const registro of sessao.exercicios) {
      const chave = registro.guiaId ?? registro.id;
      if (!exercicios.has(chave)) {
        exercicios.set(chave, { chave, nome: registro.nome,
          grupo: grupoDoExercicio(registro, grupoPorGuia), pontos: [] });
      }
      const item = exercicios.get(chave);
      item.nome = registro.nome;
      const series = registro.series
        .filter(s => campoValido("carga", s.carga) && campoValido("reps", s.reps))
        .map(s => ({ carga: Number(String(s.carga).replace(",", ".")), reps: Number(s.reps) }));
      if (!series.length) continue;
      if (!pontos.has(chave)) {
        const ponto = { fim, fichaId: ficha.id, ocorrencias: [], series: [], cargaMaxima: 0, volume: 0 };
        pontos.set(chave, ponto);
        item.pontos.push(ponto);
      }
      const ponto = pontos.get(chave);
      ponto.ocorrencias.push(registro.id);
      for (const serie of series) {
        ponto.series.push(serie);
        ponto.cargaMaxima = Math.max(ponto.cargaMaxima, serie.carga);
        ponto.volume += serie.carga * serie.reps;
      }
    }
  }
  return [...exercicios.values()].filter(item => item.pontos.length);
}

// Top 1 por grupo: maior volume acumulado; desempate por mais sessões.
function topPorGrupo(exercicios) {
  const porGrupo = new Map();
  for (const item of exercicios) {
    const volumeTotal = item.pontos.reduce((total, p) => total + p.volume, 0);
    const atual = porGrupo.get(item.grupo);
    if (!atual || volumeTotal > atual.volumeTotal ||
        (volumeTotal === atual.volumeTotal && item.pontos.length > atual.item.pontos.length)) {
      porGrupo.set(item.grupo, { item, volumeTotal });
    }
  }
  return [...porGrupo.values()].map(({ item }) => item)
    .sort((a, b) => a.grupo.localeCompare(b.grupo, "pt-BR"));
}

function recordesExercicio(item) {
  if (!item?.pontos.length) return null;
  let maiorCarga = 0, maiorVolume = 0, maisReps = { reps: 0, carga: 0 };
  for (const ponto of item.pontos) {
    maiorCarga = Math.max(maiorCarga, ponto.cargaMaxima);
    maiorVolume = Math.max(maiorVolume, ponto.volume);
    for (const serie of ponto.series) {
      if (serie.reps > maisReps.reps ||
          (serie.reps === maisReps.reps && serie.carga > maisReps.carga)) {
        maisReps = { reps: serie.reps, carga: serie.carga };
      }
    }
  }
  const ultima = item.pontos.at(-1);
  const anteriores = item.pontos.slice(0, -1);
  return { maiorCarga, maiorVolume, maisReps,
    novoPrCarga: anteriores.length > 0 &&
      ultima.cargaMaxima > Math.max(...anteriores.map(p => p.cargaMaxima)) };
}

function faixaDoExercicio(item, catalogo) {
  const ponto = item.pontos.at(-1);
  const ficha = catalogo?.treinos.find(f => f.id === ponto?.fichaId);
  const faixas = ponto?.ocorrencias.map(id => ficha?.exercicios?.find(
    ex => ex.id === id && (ex.guiaId ?? ex.id) === item.chave
  )?.repeticoes);
  const faixa = faixas?.[0];
  return faixa && faixas.every(f => f?.min === faixa.min && f.max === faixa.max) ? faixa : null;
}

// Progressão dupla: bateu o topo da faixa em todas as séries da última
// sessão, sugere subir a carga; sem faixa definida, não inventa regra.
function sugestaoProximaCarga(item, repeticoes) {
  const ultima = item?.pontos.at(-1);
  if (!ultima) return null;
  const base = ultima.cargaMaxima;
  if (!repeticoes || !Number.isSafeInteger(repeticoes.max)) {
    return { carga: base, subiu: false,
      motivo: "Repita a carga e tente uma repetição a mais nas séries." };
  }
  const bateuTopo = ultima.series.every(s => s.reps >= repeticoes.max);
  if (!bateuTopo) {
    return { carga: base, subiu: false,
      motivo: "Mantenha a carga até bater " + repeticoes.max +
        " reps em todas as séries." };
  }
  const incremento = base <= 20 ? 1 : base <= 40 ? 2 : 2.5;
  return { carga: base + incremento, subiu: true, incremento,
    motivo: "Bateu " + repeticoes.max + " reps nas " + ultima.series.length +
      " séries: suba a carga e volte para a faixa de " +
      repeticoes.min + "–" + repeticoes.max + "." };
}

function volumeSemanaPorGrupo(catalogo, grupoPorGuia, agora = new Date()) {
  const inicio = inicioDaSemana(agora).getTime();
  const grupos = new Map();
  for (const ficha of catalogo?.treinos ?? []) {
    for (const sessao of ficha.historico ?? []) {
      const fim = Date.parse(sessao.fim);
      if (!Number.isFinite(fim) || fim < inicio || fim > agora) continue;
      for (const registro of sessao.exercicios) {
        const grupo = grupoDoExercicio(registro, grupoPorGuia);
        grupos.set(grupo, (grupos.get(grupo) ?? 0) + volumeDoExercicio(registro));
      }
    }
  }
  return [...grupos.entries()].map(([grupo, volume]) => ({ grupo, volume }))
    .filter(item => item.volume > 0)
    .sort((a, b) => b.volume - a.volume);
}

function consistencia(catalogo, agora = new Date()) {
  const fins = (catalogo?.treinos ?? [])
    .flatMap(ficha => ficha.historico ?? [])
    .map(sessao => Date.parse(sessao.fim))
    .filter(fim => Number.isFinite(fim) && fim <= agora)
    .sort((a, b) => a - b);
  const semanaAtual = inicioDaSemana(agora);
  const diasSemana = Array.from({ length: 7 }, () => false);
  let treinosSemana = 0, treinosMes = 0;
  const semanasComTreino = new Set();
  for (const fim of fins) {
    semanasComTreino.add(inicioDaSemana(new Date(fim)).getTime());
    if (fim >= semanaAtual) {
      treinosSemana++;
      diasSemana[(new Date(fim).getDay() + 6) % 7] = true;
    }
    const data = new Date(fim);
    if (data.getFullYear() === agora.getFullYear() && data.getMonth() === agora.getMonth()) {
      treinosMes++;
    }
  }
  // Sequência: semanas seguidas com treino até a atual (ou a anterior,
  // se a atual ainda está vazia — a semana não acabou).
  let cursor = new Date(semanaAtual);
  if (!semanasComTreino.has(cursor.getTime())) cursor.setDate(cursor.getDate() - 7);
  let sequenciaSemanas = 0;
  while (semanasComTreino.has(cursor.getTime())) {
    sequenciaSemanas++;
    cursor.setDate(cursor.getDate() - 7);
  }
  return { treinosSemana, treinosMes, sequenciaSemanas, diasSemana, total: fins.length };
}

// --- Periodização (mesociclo de exemplo rotulado) --------------------------
// Sem backend de periodização ainda: o ciclo exibido é exemplo declarado.
// A ficha de hoje e o ciclo de fichas vêm dos dados reais do usuário.
const FASES_MESOCICLO = [
  { nome: "Base", semanas: [1, 2], rotulo: "sem. 1–2" },
  { nome: "Volume", semanas: [3, 4, 5], rotulo: "sem. 3–5" },
  { nome: "Intensidade", semanas: [6, 7], rotulo: "sem. 6–7" },
  { nome: "Deload", semanas: [8], rotulo: "sem. 8" }
];

function faseDaSemana(semana) {
  return FASES_MESOCICLO.find(fase => fase.semanas.includes(semana)) ?? null;
}

// Volume planejado relativo por semana (% do pico): sobe no volume,
// a carga sobe e o volume cede na intensidade, cai no deload.
function volumePlanejadoSemanas() {
  return [70, 80, 90, 100, 105, 95, 85, 55].map((percentual, i) => ({
    semana: i + 1, percentual, fase: faseDaSemana(i + 1).nome
  }));
}

// --- Comunidade: treinos reais do usuário para o feed ----------------------
// Cada sessão finalizada vira um post com volume, evolução vs. sessão
// anterior da mesma ficha, séries e exercícios de maior carga. NOVO PR só
// quando algum exercício supera a maior carga das sessões anteriores.
function feedProprio(catalogo, limite = 10, agora = new Date()) {
  const sessoes = (catalogo?.treinos ?? [])
    .flatMap(ficha => (ficha.historico ?? []).map(sessao => ({ ficha, sessao })))
    .map(item => ({ ...item, fim: Date.parse(item.sessao.fim) }))
    .filter(item => Number.isFinite(item.fim) && item.fim <= agora)
    .sort((a, b) => a.fim - b.fim);

  const maiorCargaAnterior = new Map();
  const posts = sessoes.map(({ ficha, sessao, fim }) => {
    const resumo = resumoVolume(ficha, sessao);
    let novoPr = false;
    const exercicios = sessao.exercicios.map(registro => {
      const cargas = registro.series
        .filter(s => campoValido("carga", s.carga) && campoValido("reps", s.reps))
        .map(s => ({ carga: Number(String(s.carga).replace(",", ".")), reps: Number(s.reps) }));
      const melhor = cargas.sort((a, b) => b.carga - a.carga || b.reps - a.reps)[0] ?? null;
      const chave = registro.guiaId ?? registro.id;
      if (melhor && maiorCargaAnterior.has(chave) &&
          melhor.carga > maiorCargaAnterior.get(chave)) novoPr = true;
      return { nome: registro.nome, chave, melhor, volume: volumeDoExercicio(registro) };
    });
    for (const ex of exercicios) {
      if (ex.melhor) {
        maiorCargaAnterior.set(ex.chave,
          Math.max(maiorCargaAnterior.get(ex.chave) ?? 0, ex.melhor.carga));
      }
    }
    return {
      fichaNome: sessao.nome || ficha.nome, fim, novoPr,
      volume: resumo?.total ?? 0,
      percentual: resumo?.percentual ?? null,
      series: sessao.exercicios.reduce((total, ex) => total + ex.series.length, 0),
      duracaoMs: sessao.duracaoMs ?? null,
      ativoMs: sessao.ativoMs ?? null, descansoMs: sessao.descansoMs ?? null,
      exercicios: exercicios.filter(ex => ex.melhor)
        .sort((a, b) => b.volume - a.volume).slice(0, 3)
    };
  });
  return posts.reverse().slice(0, limite);
}
