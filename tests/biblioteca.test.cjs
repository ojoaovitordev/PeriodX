const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const raiz = path.resolve(__dirname, "..");
const contexto = vm.createContext({ catalogo: {}, modelosDeTreino: require("./modelos.cjs") });
for (const arquivo of ["ficha.js", "biblioteca.js", "exercicios-importados.js", "guias.js"]) {
  vm.runInContext(fs.readFileSync(path.join(raiz, arquivo), "utf8"), contexto);
}
const consultar = codigo => vm.runInContext(codigo, contexto);
const guias = consultar("guiasDeExercicio");

test("contrato de mídia cobre todos os IDs sem inventar arquivos ausentes", () => {
  for (const guia of guias) {
    assert.equal(guia.media.thumbnail, guia.miniatura);
    assert.equal(guia.media.illustration, guia.ilustracao);
    assert.equal(guia.media.muscleMap, null);
    assert.ok(guia.media.altText.includes(guia.nome));
    for (const arquivo of [guia.media.thumbnail, guia.media.illustration].filter(Boolean)) {
      assert.ok(fs.statSync(path.join(raiz, arquivo)).isFile());
    }
  }
  assert.equal(guias.filter(g => g.media.illustration).length, 11);
  assert.equal(guias.filter(g => !g.media.illustration).length, guias.length - 11);
});

test("biblioteca oferece movimentos classificados com nome e ID únicos", () => {
  assert.equal(guias.length, 491); // 124 originais + 367 importados únicos
  assert.equal(new Set(guias.map(g => g.id)).size, guias.length);
  assert.equal(new Set(guias.map(g => consultar("normalizarNome")(g.nome))).size, guias.length);
  assert.equal(new Set(guias.map(g => g.grupo)).size, 13);
  for (const guia of guias) {
    assert.match(guia.id, /^[a-z0-9-]+$/);
    for (const atributo of ["grupo", "equipamento", "tipo", "padrao"]) assert.ok(guia[atributo]);
    assert.equal(guia.custom, false);
    assert.equal(typeof guia.unilateral, "boolean");
    assert.equal(guia.pesoCorporal, guia.equipamento === "Peso corporal");
    assert.ok(Array.isArray(guia.secundarios));
  }
});

test("modelos e fichas por nome preservam as referências e as mídias locais", () => {
  for (const [id, nome] of consultar("modelosDeTreino.flatMap(modelo => modelo.movimentos)")) {
    const peloId = consultar("guiaDoExercicio")({ guiaId: id, nome: "Nome editado" });
    assert.equal(consultar("guiaDoExercicio")({ nome }), peloId);
    assert.equal(peloId.nome, nome);
    assert.ok(peloId.descricao);
    for (const campo of ["ilustracao", "miniatura", "muscular", "diagrama"]) {
      assert.equal(fs.statSync(path.join(raiz, peloId[campo])).isFile(), true);
    }
  }
  assert.equal(consultar("guiasPorNome.get(normalizarNome('Puxada alta pronada')).id"), "puxada-alta");
  assert.equal(guias.filter(g => g.ilustracao).length, 11);
  assert.ok(guias.filter(g => !g.ilustracao).every(g =>
    g.miniatura === null && g.diagrama === null && g.muscular === null));
});

test("referências personalizadas independem do nome e pertencem ao catálogo aberto", () => {
  const item = {
    id: "custom-local", nome: "Remada de teste", grupo: "Costas",
    equipamento: "Halter", unilateral: true, custom: true
  };
  contexto.catalogo = { personalizados: [item] };
  assert.equal(consultar("guiaDoExercicio")({ guiaId: item.id, nome: "Outro rótulo" }), item);
  assert.equal(guias.some(g => g.id === item.id), false);
  contexto.catalogo = {};
  assert.equal(consultar("guiaDoExercicio")({ guiaId: item.id, nome: item.nome }), undefined);
});
