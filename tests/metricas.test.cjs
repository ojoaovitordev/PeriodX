const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const { test } = require("node:test");
const { runInNewContext } = require("node:vm");

const { consultarHistorico, agruparCargas, compararSeries, referenciaExercicio, serieEquivalente, descreverSerie, resumoVolume, volumeExercicioAtual } = runInNewContext(
  readFileSync(join(__dirname, "../metricas.js"), "utf8") +
    "\n({ consultarHistorico, agruparCargas, compararSeries, referenciaExercicio, serieEquivalente, descreverSerie, resumoVolume, volumeExercicioAtual })"
);

const sessao = (fim, volume, ...cargas) => ({
  fim, volume, exercicios: [{ id: "ex", nome: "Remada", series: cargas.map(carga => ({ carga })) }]
});

test("a semana começa na segunda à meia-noite local e conta todas as fichas até agora", () => {
  const agora = new Date(2026, 10, 25, 12);
  const treinos = [
    { historico: [
      sessao(new Date(2026, 10, 22, 23, 59).toISOString(), 999, "90"),
      sessao(new Date(2026, 10, 23).toISOString(), 105.5, "10,5", "10"),
      sessao(new Date(2026, 10, 25, 13).toISOString(), 999, "90")
    ] },
    { historico: [sessao(agora.toISOString(), 60, "6")] },
    { exercicios: [{ series: [{ carga: "99" }] }] }
  ];
  const { semana, ultimaSessao, dias } = consultarHistorico({ treinos }, agora);
  assert.equal(semana.treinos, 2);
  assert.equal(semana.series, 3);
  assert.equal(semana.volume, 165.5);
  assert.equal(semana.comDuracao, 0);
  assert.equal(ultimaSessao.volume, 60);
  assert.deepEqual(Array.from(dias, dia => dia.volume), [105.5, 0, 60, 0, 0, 0, 0]);
});

test("volume diário combina fichas, mantém sessão de peso corporal e separa duração ausente de zero", () => {
  const fim = new Date(2026, 10, 23, 15).toISOString();
  const primeira = { ...sessao(fim, 240, "24"), duracaoMs: 0 };
  const segunda = { ...sessao(fim, 125.5, "12,55"), duracaoMs: 60500 };
  const costas = sessao(new Date(2026, 10, 25).toISOString(), 0, "0");
  const catalogo = { treinos: [{ historico: [costas, primeira] }, { historico: [segunda] }] };
  const { dias, semana, ultimaSessao } = consultarHistorico(catalogo, new Date(2026, 10, 25, 15));
  assert.equal(dias[0].volume, 365.5);
  assert.equal(dias[0].treinos, 2);
  assert.equal(dias[2].treinos, 1);
  assert.equal(semana.comDuracao, 2);
  assert.equal(semana.duracaoMs, 60500);
  assert.equal(ultimaSessao, costas);
  const semTreinoRecente = consultarHistorico(catalogo, new Date(2026, 11, 8));
  assert.equal(semTreinoRecente.semana.treinos, 0);
  assert.equal(semTreinoRecente.dias[0].volume, 365.5);
  assert.equal(consultarHistorico(null).dias.length, 0);
});

test("evolução ordena por data, agrupa por ID e usa o máximo das últimas quatro sessões", () => {
  const antigo = sessao("2026-11-01T12:00:00Z", 0, "0");
  antigo.exercicios.push({ id: "outro", nome: "Remada", series: [{ carga: "80" }] });
  const recente = sessao("2026-11-25T12:00:00Z", 100, "10", "10,5");
  recente.exercicios[0].nome = "Remada baixa";
  const grupos = agruparCargas({ historico: [
    recente, antigo, sessao("2026-11-18T12:00:00Z", 130, "13"),
    sessao("2026-11-08T12:00:00Z", 0, "0"), sessao("2026-11-15T12:00:00Z", 90, "9")
  ] }, new Date("2026-11-25T15:00:00Z"));
  assert.equal(grupos.get("ex").nome, "Remada baixa");
  assert.deepEqual(Array.from(grupos.get("ex").pontos, p => p.carga), [0, 9, 13, 10.5]);
  assert.equal(grupos.get("outro").pontos[0].carga, 80);
});

const anterior = Object.freeze({ numero: 1, carga: "40", reps: 8 });
test("Hoje distingue campos ausentes ou inválidos de uma carga zero e aceita vírgula ou ponto", () => {
  assert.equal(descreverSerie({ carga: "", reps: "" }), "— kg × —");
  assert.equal(descreverSerie({ carga: "0", reps: "0" }), "0 kg × —");
  assert.equal(descreverSerie({ carga: "40,", reps: "09" }), "— kg × 9");
  assert.equal(descreverSerie({ carga: "42.5", reps: "7" }), "42,5 kg × 7");
  assert.equal(descreverSerie(anterior), "40 kg × 8");
});

test("um horário inválido não substitui uma sessão válida na comparação", () => {
  const ex = { id: "a", series: [anterior] };
  const valida = { fim: "2025-07-01", exercicios: [ex] };
  const ficha = { historico: [valida, { ...valida, fim: "inválido" }] };
  assert.equal(referenciaExercicio(ficha, ex).sessao, valida);
});

test("o comparador descreve variações independentes, sem avaliar o desempenho", () => {
  for (const [carga, reps, esperado] of [
    ["40", "9", "Uma repetição a mais com a mesma carga."],
    ["40,0", 8, "Mesma carga e mesmas 8 repetições."],
    ["40", "7", "Uma repetição a menos com a mesma carga."],
    ["40", "10", "Duas repetições a mais com a mesma carga."],
    ["42.5", 8, "2,5 kg a mais com as mesmas repetições."],
    ["42,5", 7, "2,5 kg a mais e uma repetição a menos."],
    ["37,5", 11, "2,5 kg a menos e 3 repetições a mais."],
    ["0", 32, "40 kg a menos e 24 repetições a mais."]
  ]) assert.equal(compararSeries(anterior, { carga, reps }), esperado);
  assert.equal(compararSeries({ carga: "0", reps: 1 }, { carga: "0", reps: "1" }),
    "Mesma carga e uma repetição nos dois treinos.");
  assert.equal(compararSeries({ carga: "0,2", reps: 1 }, { carga: "0.3", reps: "2" }),
    "0,1 kg a mais e uma repetição a mais.");
});

test("nenhum resultado para registro ausente, parcial, inválido ou fora do limite", () => {
  for (const valor of [null, {}, ...["", "-1", "1,", "1.2.3", "NaN", "1e4"].map(carga => ({ carga, reps: 8 })),
    ...["", 0, -1, 1.5, "x", Number.MAX_SAFE_INTEGER + 1].map(reps => ({ carga: "0", reps }))]) {
    assert.equal(compararSeries(anterior, valor), "");
    assert.equal(compararSeries(valor, anterior), "");
  }
});

test("a ocorrência mais recente compatível determina a sessão inteira, inclusive lacunas", () => {
  const ex = { id: "a", guiaId: "puxada-alta", series: [anterior] };
  const terceira = { numero: 3, carga: "30", reps: 5 };
  const registro = (dia, ...exercicios) => ({ fim: "2025-01-0" + dia, exercicios });
  const base = registro(2, { ...ex, id: "b" }, { ...ex, series: [terceira] });
  const atual = registro(5, ex);
  const ficha = { historico: [base, registro(1, ex), registro(3, { ...ex, guiaId: "outra" }),
    registro(4, { ...ex, id: "b" }), atual, { ...atual, fim: "2999-01-01" }] };
  const ref = referenciaExercicio(ficha, ex, atual);
  assert.equal(ref.sessao, base);
  assert.equal(serieEquivalente(ref, 1), undefined);
  assert.equal(serieEquivalente(ref, 3), terceira);
  assert.equal(referenciaExercicio(ficha, ex).sessao, atual);
  assert.equal(referenciaExercicio(ficha, { ...ex, id: "novo" }), undefined);
  assert.equal(referenciaExercicio({ historico: [] }, ex), undefined);
});

test("sessões empatadas usam ordem de gravação e aceitam registro legado sem guia", () => {
  const legado = { id: "1", series: [anterior] };
  const a = { fim: "2025-01-05", exercicios: [legado] };
  const b = { ...a };
  const ficha = { historico: [a, b] };
  assert.equal(referenciaExercicio(ficha, { ...legado, guiaId: "a" }, b).sessao, a);
  assert.equal(referenciaExercicio(ficha, legado, a), undefined);
});

test("resumo de volume soma exercícios e compara com a sessão anterior da mesma ficha", () => {
  const ex = (nome, series) => ({ id: nome, nome, series: series.map(([carga, reps]) => ({ carga, reps })) });
  const anterior = { fim: "2026-12-18T12:00:00Z", volume: 5230, exercicios: [ex("Supino", [["50", 10], ["50", 10]])] };
  const hoje = { fim: "2026-12-25T12:00:00Z", volume: 0, exercicios: [
    ex("Supino", [["55", 10], ["55", 10]]), ex("Crucifixo", [["20", 12]])
  ] };
  const resumo = resumoVolume({ historico: [anterior, hoje] }, hoje);
  assert.equal(resumo.total, 1340);
  assert.equal(resumo.totalAnterior, 1000);
  assert.equal(resumo.delta, 340);
  assert.equal(Math.round(resumo.percentual), 34);
  assert.equal(resumo.exercicios[0].volume, 1100);
  assert.equal(resumo.exercicios[0].proporcao, 1);
  assert.equal(resumo.ultimas.length, 2);
  assert.equal(resumo.ultimas.at(-1).atual, true);
});

test("resumo de volume sem treino anterior não inventa comparação", () => {
  const hoje = { fim: "2026-12-25T12:00:00Z", volume: 500, exercicios: [
    { id: "a", nome: "Remada", series: [{ carga: "50", reps: 10 }] }
  ] };
  const resumo = resumoVolume({ historico: [hoje] }, hoje);
  assert.equal(resumo.total, 500);
  assert.equal(resumo.anterior, null);
  assert.equal(resumo.delta, null);
  assert.equal(resumo.percentual, null);
  assert.equal(resumoVolume({}, null), null);
});

test("volume do exercício atual soma só séries concluídas e conta X de Y", () => {
  const exercicio = { series: [
    { carga: "34", reps: 10, concluida: true },
    { carga: "36", reps: 9, concluida: true },
    { carga: "38", reps: 8, concluida: false },
    { carga: "", reps: "", concluida: false }
  ] };
  assert.deepEqual({ ...volumeExercicioAtual(exercicio) },
    { volume: 664, concluidas: 2, total: 4 });
  assert.deepEqual({ ...volumeExercicioAtual(null) },
    { volume: 0, concluidas: 0, total: 0 });
});
