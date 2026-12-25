const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const { test } = require("node:test");
const { runInNewContext } = require("node:vm");

const { estimarKcal, formatarTempoCard, textoEvolucaoCard, dadosCard } = runInNewContext(
  readFileSync(join(__dirname, "../card.js"), "utf8") +
    "\n({ estimarKcal, formatarTempoCard, textoEvolucaoCard, dadosCard })"
);

test("kcal estimado usa MET 6 × 80 kg sobre esforço e descanso, sem o ocioso", () => {
  // 30 min de esforço + 42 min de descanso = 1h12 → 6 × 80 × 1,2 = 576 → ~580.
  assert.equal(estimarKcal({ ativoMs: 1800000, descansoMs: 2520000, ociosoMs: 900000 }), 580);
  // Sessão antiga sem tempos separados cai para a duração total.
  assert.equal(estimarKcal({ duracaoMs: 3600000 }), 480);
  assert.equal(estimarKcal({}), null);
  assert.equal(estimarKcal(null), null);
});

test("tempo do card em horas e minutos, sem inventar duração ausente", () => {
  assert.equal(formatarTempoCard(4320000), "1h12");
  assert.equal(formatarTempoCard(3600000), "1h");
  assert.equal(formatarTempoCard(2700000), "45min");
  assert.equal(formatarTempoCard(0), null);
  assert.equal(formatarTempoCard(undefined), null);
});

test("evolução com sinal e sem comparação inventada", () => {
  assert.equal(textoEvolucaoCard(7.3), "▲ +7,3%");
  assert.equal(textoEvolucaoCard(-2), "▼ −2%");
  assert.equal(textoEvolucaoCard(0), "● 0%");
  assert.equal(textoEvolucaoCard(null), null);
});

test("dados do card montam volume, evolução, tempo e kcal da sessão", () => {
  const sessao = { nome: "Peito", fim: "2026-12-25T12:00:00", duracaoMs: 4320000,
    ativoMs: 1800000, descansoMs: 2520000 };
  const dados = dadosCard(sessao, { total: 5612, percentual: 7.3 });
  assert.equal(dados.nome, "Peito");
  assert.equal(dados.volume, 5612);
  assert.equal(dados.evolucao, "▲ +7,3%");
  assert.equal(dados.tempo, "1h12");
  assert.equal(dados.kcal, 580);
  assert.match(dados.data, /25 de dezembro/);
  const primeiro = dadosCard(sessao, { total: 100, percentual: null });
  assert.equal(primeiro.evolucao, null);
  assert.equal(dadosCard(null, { total: 1 }), null);
  assert.equal(dadosCard(sessao, null), null);
});
