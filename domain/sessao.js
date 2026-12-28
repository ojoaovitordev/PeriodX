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
