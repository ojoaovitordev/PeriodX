const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const { test } = require("node:test");
const { runInNewContext } = require("node:vm");

const { evolucaoExercicios, topPorGrupo, recordesExercicio, sugestaoProximaCarga,
  volumeSemanaPorGrupo, consistencia } = runInNewContext(
  readFileSync(join(__dirname, "../metricas.js"), "utf8") +
    "\n({ evolucaoExercicios, topPorGrupo, recordesExercicio, sugestaoProximaCarga," +
    " volumeSemanaPorGrupo, consistencia })"
);

const sessao = (fim, exercicios) => ({ nome: "Ficha", fim, volume: 0, exercicios });
const registro = (guiaId, nome, series) => ({
  id: guiaId, guiaId, nome,
  series: series.map(([carga, reps], i) => ({ numero: i + 1, carga: String(carga), reps }))
});
const catalogo = { treinos: [{ id: "a", nome: "Peito", historico: [
  sessao("2026-12-07T18:00:00", [registro("supino", "Supino inclinado", [[30, 12], [30, 10]])]),
  sessao("2026-12-14T18:00:00", [registro("supino", "Supino inclinado", [[34, 12], [34, 12]])]),
  sessao("2026-12-21T18:00:00", [
    registro("supino", "Supino inclinado", [[36, 12], [36, 12]]),
    registro("crossover", "Crossover", [[20, 15]])
  ])
] }] };
const grupos = new Map([["supino", "Peitoral"], ["crossover", "Peitoral"]]);
const agora = new Date("2026-12-26T12:00:00");

test("evolução monta pontos por sessão com carga máxima e volume", () => {
  const [supino] = evolucaoExercicios(catalogo, grupos, agora);
  assert.equal(supino.grupo, "Peitoral");
  assert.equal(supino.pontos.length, 3);
  assert.equal(supino.pontos.at(-1).cargaMaxima, 36);
  assert.equal(supino.pontos.at(-1).volume, 864);
});

test("top 1 por grupo escolhe maior volume acumulado", () => {
  const tops = topPorGrupo(evolucaoExercicios(catalogo, grupos, agora));
  assert.equal(tops.length, 1);
  assert.equal(tops[0].chave, "supino");
});

test("recordes e selo de novo PR só quando a última sessão supera as anteriores", () => {
  const [supino] = evolucaoExercicios(catalogo, grupos, agora);
  const recordes = recordesExercicio(supino);
  assert.equal(recordes.maiorCarga, 36);
  assert.equal(recordes.maiorVolume, 864);
  assert.equal(recordes.novoPrCarga, true);
  assert.equal(recordes.maisReps.reps, 12);
});

test("progressão dupla sobe a carga ao bater o topo da faixa", () => {
  const [supino] = evolucaoExercicios(catalogo, grupos, agora);
  const sugestao = sugestaoProximaCarga(supino, { min: 8, max: 12 });
  assert.equal(sugestao.subiu, true);
  assert.equal(sugestao.carga, 38);
  const semFaixa = sugestaoProximaCarga(supino, null);
  assert.equal(semFaixa.subiu, false);
  assert.equal(semFaixa.carga, 36);
});

test("volume da semana por grupo e consistência sem inventar dado", () => {
  const semana = volumeSemanaPorGrupo(catalogo, grupos, agora);
  assert.deepEqual(JSON.parse(JSON.stringify(semana)),
    [{ grupo: "Peitoral", volume: 864 + 300 }]);
  const dados = consistencia(catalogo, agora);
  assert.equal(dados.treinosSemana, 1);
  assert.equal(dados.treinosMes, 3);
  assert.equal(dados.sequenciaSemanas, 3);
  assert.equal(consistencia({ treinos: [] }, agora).total, 0);
  assert.equal(evolucaoExercicios(null, grupos, agora).length, 0);
});

test("movimento repetido soma volume uma vez por sessão e considera todas as séries", () => {
  const linhas = [registro("supino", "Supino", [[20, 8]]),
    { ...registro("supino", "Supino", [[25, 12]]), id: "outra" }];
  const treino = { id: "peito", historico: [sessao("2026-12-01", linhas)] };
  const [item] = evolucaoExercicios({ treinos: [treino] }, grupos, agora);
  assert.equal(item.pontos.length, 1);
  assert.equal(item.pontos[0].volume, 460);
  assert.equal(item.pontos[0].cargaMaxima, 25);
  assert.equal(recordesExercicio(item).novoPrCarga, false);
  assert.equal(sugestaoProximaCarga(item, { min: 8, max: 12 }).subiu, false);
});

test("faixa usa a ficha da sessão e não mistura prescrições diferentes", () => {
  const faixa = runInNewContext(readFileSync(join(__dirname, "../metricas.js"), "utf8") +
    "\nfaixaDoExercicio");
  const ex = (id, max) => ({ id, guiaId: "x", repeticoes: { min: 6, max } });
  const alvo = { id: "b", exercicios: [ex("1", 12), ex("2", 12)] };
  const dados = { treinos: [{ id: "a", exercicios: [ex("1", 8)] }, alvo] };
  const item = { chave: "x", pontos: [{ fichaId: "b", ocorrencias: ["1", "2"] }] };
  assert.equal(faixa(item, dados).max, 12);
  alvo.exercicios[1].repeticoes.max = 10;
  assert.equal(faixa(item, dados), null);
});
