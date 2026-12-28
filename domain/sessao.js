function serieConcluida(serie) {
  return serie.concluida && campoValido("carga", serie.carga) && campoValido("reps", serie.reps);
}

function totaisDaSessao(exercicios) {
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

// A transformação não grava dados e não altera a sessão aberta.
function encerrarFicha(estado, preferencias, fim, idSessao) {
  const { exercicios } = estado;
  const { volume } = totaisDaSessao(exercicios);
  const { cronometros, ...fichaSemCronometros } = estado;
  const encerrados = finalizarCronometros(cronometros, fim, preferencias.modo);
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
  const sessao = {
    idSessao,
    nome: estado.nome,
    fim: new Date(fim).toISOString(),
    ...resumoTempo(encerrados, fim, preferencias.tolerancia),
    volume,
    exercicios: registros
  };
  const proximaFicha = aplicarPlanoAposSessao({
    ...fichaSemCronometros,
    atual: null,
    historico: [...(estado.historico || []), sessao],
    exercicios: exercicios.map(ex => ({ ...ex, series: ex.series.map(criarSerie) }))
  });
  if (proximaFicha.etapa) proximaFicha.avancar = true;
  return proximaFicha;
}

// A referência já foi filtrada por ficha, ocorrência e número da série.
function camposDaReferencia(atual, anterior) {
  if (!anterior || atual.concluida) return {};
  const campos = {};
  for (const campo of ["carga", "reps"]) {
    if (atual[campo] === "" && campoValido(campo, anterior[campo])) {
      campos[campo] = String(anterior[campo]);
    }
  }
  return campos;
}

function resumoDePendencias(exercicios) {
  const linhas = exercicios.map(volumeExercicioAtual);
  const total = linhas.reduce((n, linha) => n + linha.total, 0);
  const feitas = linhas.reduce((n, linha) => n + linha.concluidas, 0);
  const rascunhos = exercicios.reduce((n, ex) => n + ex.series.filter(
    s => !serieConcluida(s) && (s.carga !== "" || s.reps !== "")
  ).length, 0);
  return { linhas, total, feitas, rascunhos };
}

function confirmarEncerramento(exercicios) {
  const { total, feitas, rascunhos } = resumoDePendencias(exercicios);
  const aviso = rascunhos === 1 ? "Há 1 série preenchida sem confirmação. Ela não será salva no histórico."
    : rascunhos ? `Há ${rascunhos} séries preenchidas sem confirmação. Elas não serão salvas no histórico.`
    : "Somente as séries concluídas entram no histórico.";
  return `Finalizar o treino?\n\nSéries concluídas: ${feitas} de ${total}. Pendentes: ${total - feitas}.\n${aviso}\n\nOs campos serão limpos para o próximo treino.`;
}
