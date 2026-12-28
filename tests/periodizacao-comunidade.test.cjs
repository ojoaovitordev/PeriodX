const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const { test } = require("node:test");
const { runInNewContext } = require("node:vm");

const { faseDaSemana, volumePlanejadoSemanas, feedProprio } = runInNewContext(
  readFileSync(join(__dirname, "../metricas.js"), "utf8") +
    "\n({ faseDaSemana, volumePlanejadoSemanas, feedProprio })"
);

const sessao = (fim, exercicios) => ({ nome: "A · Peito", fim, volume: 0,
  duracaoMs: 3600000, exercicios });
const registro = (guiaId, nome, series) => ({
  id: guiaId, guiaId, nome,
  series: series.map(([carga, reps], i) => ({ numero: i + 1, carga: String(carga), reps }))
});
const catalogo = { treinos: [{ id: "a", nome: "A · Peito", historico: [
  sessao("2026-12-14T18:00:00", [registro("supino", "Supino inclinado", [[34, 12], [34, 12]])]),
  sessao("2026-12-21T18:00:00", [registro("supino", "Supino inclinado", [[36, 12], [36, 12]])])
] }] };
const agora = new Date("2026-12-27T12:00:00");

test("fases do mesociclo cobrem as 8 semanas com deload no fim", () => {
  assert.equal(faseDaSemana(1).nome, "Base");
  assert.equal(faseDaSemana(3).nome, "Volume");
  assert.equal(faseDaSemana(7).nome, "Intensidade");
  assert.equal(faseDaSemana(8).nome, "Deload");
  assert.equal(faseDaSemana(9), null);
});

test("volume planejado sobe no volume e cai no deload", () => {
  const semanas = volumePlanejadoSemanas();
  assert.equal(semanas.length, 8);
  assert.ok(semanas[4].percentual > semanas[2].percentual);
  assert.ok(semanas[7].percentual < semanas[6].percentual);
  assert.equal(semanas[7].fase, "Deload");
});

test("feed próprio traz sessões reais, evolução e novo PR", () => {
  const posts = feedProprio(catalogo, 10, agora);
  assert.equal(posts.length, 2);
  const [ultimo, primeiro] = posts;
  assert.equal(ultimo.volume, 36 * 12 + 36 * 12);
  assert.equal(ultimo.novoPr, true);
  assert.equal(ultimo.series, 2);
  assert.equal(ultimo.exercicios[0].melhor.carga, 36);
  assert.ok(ultimo.percentual > 0);
  assert.equal(primeiro.novoPr, false);
  assert.equal(primeiro.percentual, null);
});

test("feed próprio vazio sem sessões finalizadas", () => {
  assert.equal(feedProprio({ treinos: [] }, 10, agora).length, 0);
  assert.equal(feedProprio(null, 10, agora).length, 0);
});

test("página que carrega ficha.js carrega cronometros.js antes", () => {
  const { readdirSync } = require("node:fs");
  const paginas = readdirSync(join(__dirname, "..")).filter(nome => nome.endsWith(".html"));
  assert.ok(paginas.length > 0);
  for (const pagina of paginas) {
    const html = readFileSync(join(__dirname, "..", pagina), "utf8");
    const ficha = html.indexOf('src="ficha.js"');
    if (ficha === -1) continue;
    const cronometros = html.indexOf('src="cronometros.js"');
    assert.ok(cronometros !== -1 && cronometros < ficha,
      `${pagina} precisa de cronometros.js antes de ficha.js`);
  }
});
