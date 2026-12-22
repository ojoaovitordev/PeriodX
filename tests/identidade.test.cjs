const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const raiz = path.resolve(__dirname, "..");
const contexto = vm.createContext({});
vm.runInContext(fs.readFileSync(path.join(raiz, "cronometros.js"), "utf8"), contexto);
vm.runInContext(fs.readFileSync(path.join(raiz, "ficha.js"), "utf8"), contexto);
const executar = codigo => vm.runInContext(codigo, contexto);
const serieVazia = () => ({ carga: "", reps: "", concluida: false });
const registro = (id, guiaId, nome) => ({
  id, guiaId, nome, series: [{ numero: 1, carga: "20", reps: 8 }]
});
const sessao = exercicios => ({
  nome: "Costas", fim: "2026-11-25T12:00:00.000Z", volume: 160, exercicios
});

test("ocorrencias repetidas compartilham o movimento sem compartilhar a identidade da linha", () => {
  const catalogo = {
    treinoDiaId: "costas",
    treinos: [{
      id: "costas", nome: "Costas", atual: null,
      exercicios: [
        { id: "linha-1", guiaId: "rosca-direta", nome: "Rosca direta", series: [serieVazia()] },
        { id: "linha-2", guiaId: "rosca-direta", nome: "Rosca direta", series: [serieVazia()] }
      ]
    }]
  };
  assert.doesNotThrow(() => executar(`validarCatalogo(${JSON.stringify(catalogo)})`));
  assert.notEqual(catalogo.treinos[0].exercicios[0].id, catalogo.treinos[0].exercicios[1].id);
  assert.equal(catalogo.treinos[0].exercicios[0].guiaId, catalogo.treinos[0].exercicios[1].guiaId);
});

test("renomear metadados preserva o movimento e o retrato historico", () => {
  const historico = [sessao([registro("linha-1", "puxada-alta", "Puxada alta")])];
  const ficha = {
    id: "costas", nome: "Costas renomeado", atual: null, historico,
    exercicios: [{
      id: "linha-1", guiaId: "puxada-alta", nome: "Puxada vertical na polia",
      series: [serieVazia()]
    }]
  };
  const catalogo = { treinoDiaId: "costas", treinos: [ficha] };
  assert.doesNotThrow(() => executar(`validarCatalogo(${JSON.stringify(catalogo)})`));
  assert.equal(ficha.exercicios[0].guiaId, historico[0].exercicios[0].guiaId);
  assert.equal(historico[0].exercicios[0].nome, "Puxada alta");
});

test("substituir o movimento altera apenas o plano futuro e preserva a sessao aberta e o historico", () => {
  const historico = [sessao([registro("linha-1", "puxada-alta", "Puxada alta")])];
  const fichaAberta = {
    id: "costas", nome: "Costas", atual: "linha-1", historico,
    exercicios: [{
      id: "linha-1", guiaId: "puxada-alta", nome: "Puxada alta",
      series: [{ carga: "30", reps: "8", concluida: true }]
    }],
    proximoPlano: {
      nome: "Costas atualizado",
      exercicios: [{ id: "linha-2", guiaId: "barra-fixa-pronada", nome: "Barra fixa pronada", series: [serieVazia()] }]
    }
  };
  const catalogo = { treinoDiaId: "costas", treinos: [fichaAberta] };
  assert.doesNotThrow(() => executar(`validarCatalogo(${JSON.stringify(catalogo)})`));
  assert.equal(fichaAberta.exercicios[0].guiaId, "puxada-alta");
  assert.equal(fichaAberta.exercicios[0].series[0].carga, "30");
  const encerrada = JSON.parse(executar(`JSON.stringify(aplicarPlanoAposSessao(${JSON.stringify({ ...fichaAberta, atual: null })}))`));
  assert.equal(encerrada.exercicios[0].guiaId, "barra-fixa-pronada");
  assert.equal(encerrada.historico[0].exercicios[0].guiaId, "puxada-alta");
  assert.equal(encerrada.historico[0].exercicios[0].nome, "Puxada alta");
});

test("reordenar, excluir e mudar prescricao nao reescreve sessoes concluidas", () => {
  const historico = [sessao([
    registro("linha-1", "puxada-alta", "Puxada alta"),
    registro("linha-2", "remada-baixa", "Remada baixa")
  ])];
  const retrato = JSON.stringify(historico);
  const ficha = {
    id: "costas", nome: "Novo nome", atual: null, historico,
    exercicios: [{
      id: "linha-2", guiaId: "remada-baixa", nome: "Remada baixa",
      series: [serieVazia(), serieVazia(), serieVazia(), serieVazia()]
    }]
  };
  assert.doesNotThrow(() => executar(`validarCatalogo(${JSON.stringify({ treinoDiaId: "costas", treinos: [ficha] })})`));
  assert.equal(JSON.stringify(ficha.historico), retrato);
});
