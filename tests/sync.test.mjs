import { test } from "node:test";
import assert from "node:assert/strict";
import { sincronizar } from "../services/sync.mjs";

const chave = "periodx.sync.v2:a";
const ficha = (id, nome = id, user_id = "a") => ({ tabela: "fichas", linha: { id, nome, user_id } });

function ambiente() {
  const dados = new Map();
  const storage = {
    getItem: k => dados.get(k) ?? null,
    setItem: (k, v) => dados.set(k, v),
  };
  const itens = [ficha("A")];
  const enviados = [];
  const opcoes = {
    storage, id: "a", ativo: () => true, listar: () => itens,
    enviar: async item => { enviados.push(item.linha.nome); },
  };
  return { opcoes, itens, enviados, ler: () => JSON.parse(storage.getItem(chave)) };
}

test("inclusão e edição durante POST sobrevivem à confirmação antiga", async () => {
  const { opcoes, ler, enviados } = ambiente();
  const enviar = async () => {
    const estado = ler();
    estado.fila = [ficha("A", "editada"), ficha("B")];
    opcoes.storage.setItem(chave, JSON.stringify(estado));
  };
  assert.equal(await sincronizar({ ...opcoes, enviar }), "aguardando");
  assert.equal(ler().fila.length, 2);
  assert.equal(await sincronizar({ ...opcoes, listar: () => [] }), "sincronizado");
  assert.deepEqual(enviados, ["editada", "B"]);
});

test("duas sincronizações concorrentes enviam cada versão uma vez", async () => {
  const { opcoes, itens, enviados } = ambiente();
  const enviar = async item => {
    await opcoes.enviar(item);
    itens.push(ficha("B"));
  };
  const resultados = await Promise.all([sincronizar({ ...opcoes, enviar }), sincronizar(opcoes)]);
  assert.deepEqual(resultados, ["aguardando", "sincronizado"]);
  assert.deepEqual(enviados, ["A", "B"]);
});

test("falha parcial preserva pendência e ignora mudanças só de horário", async () => {
  const { opcoes, itens, enviados, ler } = ambiente();
  itens.push(ficha("B"));
  const enviar = async item => {
    if (item.linha.id === "B") throw Error("offline");
    await opcoes.enviar(item);
  };
  assert.equal(await sincronizar({ ...opcoes, enviar }), "aguardando");
  assert.equal(ler().fila.length, 1);
  itens[0].linha.atualizado_em = "2026-12-27";
  await sincronizar(opcoes);
  await sincronizar(opcoes);
  assert.deepEqual(enviados, ["A", "B"]);
});

test("migração filtra usuário e interrompe envio ao trocar a conta", async () => {
  const { opcoes, enviados } = ambiente();
  opcoes.storage.setItem("periodx.fila.v1", JSON.stringify([ficha("B", "B", "b"), ficha("C")]));
  assert.equal(await sincronizar({ ...opcoes, ativo: () => !enviados.length }), "local");
  assert.deepEqual(enviados, ["C"]);
  await sincronizar(opcoes);
  assert.deepEqual(enviados, ["C", "C", "A"]);
});

test("fila ilegível não é substituída nem sinalizada como sincronizada", async () => {
  const { opcoes } = ambiente();
  opcoes.storage.setItem(chave, "{");
  await assert.rejects(sincronizar(opcoes), SyntaxError);
  assert.equal(opcoes.storage.getItem(chave), "{");
});
