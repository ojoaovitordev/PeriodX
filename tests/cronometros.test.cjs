const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const { test } = require("node:test");
const { createContext, runInContext } = require("node:vm");

const contexto = createContext({});
runInContext(readFileSync(join(__dirname, "../cronometros.js"), "utf8"), contexto);
runInContext(readFileSync(join(__dirname, "../ficha.js"), "utf8"), contexto);
const { criarCronometros, migrarCronometros, iniciarSerie, concluirSerie, finalizarCronometros,
  atualizarFase, medirOciosidade, medirTempos, cronometrosValidos, validarCatalogo, validarHistorico,
  duracaoPersonalizadaMs, validarPreferencias, formatarTempo, ajustarDescanso } = contexto;

function primeiroDescanso() {
  return concluirSerie(iniciarSerie(criarCronometros(1000), 5000), 12_500, 30_000);
}

test("o ciclo avança por conclusão, respeita os dois descansos e volta ao primeiro treino", () => {
  const treinos = ["A", "B1", "C", "D", "E", "B2"].map(etapa => ({
    etapa, id: etapa, descansoApos: etapa.startsWith("B"), avancar: true,
    historico: [{ fim: new Date(2026, 11, 30, 22).toISOString() }]
  }));
  function dia(treinoDiaId, n) {
    const d = contexto.diaDoCiclo({ treinos, treinoDiaId }, new Date(2026, 11, 30 + n));
    return d.descanso ? "Descanso" : d.treino.id;
  }
  assert.equal(dia("A", 1), "B1");
  assert.equal(dia("B1", 0), "B1");
  assert.equal(dia("B1", 1), "Descanso");
  assert.equal(dia("B1", 2), "C");
  assert.equal(dia("E", 1), "B2");
  assert.equal(dia("B2", 1), "Descanso");
  assert.equal(dia("B2", 2), "A");
  assert.equal(dia("B2", 5), "A");
  treinos[5].atual = "movimento";
  assert.equal(dia("B2", 2), "B2");
});

test("o modelo distingue a quantidade de séries e preserva a identidade de cada dupla", () => {
  const treino = contexto.fichaDoModelo({ id: "teste", nome: "Teste", movimentos: [
    ["a", "A", 4, 1], ["b", "B", 4, 1], ["c", "C", 5]
  ] });
  assert.deepEqual(Array.from(treino.exercicios, ex => ex.series.length), [4, 4, 5]);
  assert.equal(contexto.parceiroDaDupla(treino.exercicios, 0), 1);
  assert.equal(contexto.parceiroDaDupla(treino.exercicios, 1), 0);
  assert.equal(contexto.parceiroDaDupla(treino.exercicios, 2), -1);
  assert.ok(contexto.validarFicha(treino));
  treino.exercicios[0].dupla = "inválida";
  assert.throws(() => contexto.validarFicha(treino));
});

test("a imersão é opcional e só aceita os três modos da sessão", () => {
  const preferencias = { modo: "manual", duracaoMs: 90000 };
  assert.ok(validarPreferencias(preferencias));
  for (const imersao of ["desativado", "serie", "completo"]) {
    assert.ok(validarPreferencias({ ...preferencias, imersao }));
  }
  for (const imersao of [true, null, "qualquer", {}]) {
    assert.equal(validarPreferencias({ ...preferencias, imersao }), false);
  }
});

test("o tema é opcional e só aceita claro ou escuro", () => {
  const preferencias = { modo: "manual", duracaoMs: 90000 };
  assert.ok(validarPreferencias(preferencias));
  for (const tema of ["claro", "escuro"]) {
    assert.ok(validarPreferencias({ ...preferencias, tema }));
  }
  for (const tema of [true, null, "automatico", {}]) {
    assert.equal(validarPreferencias({ ...preferencias, tema }), false);
  }
});

test("primeira série começa no clique e a conclusão congela o acumulado", () => {
  const aberta = criarCronometros(1000);
  assert.equal(aberta.fase, "aguardando");
  assert.equal(medirTempos(aberta, 5000).ativoMs, 0);
  assert.equal(concluirSerie(aberta, 3000, 60_000), aberta);
  const ativa = iniciarSerie(aberta, 5000);
  assert.equal(ativa.fase, "atividade");
  assert.equal(iniciarSerie(ativa, 8000), ativa);
  assert.equal(medirTempos(ativa, 8000).ativoMs, 3000);
  const descanso = concluirSerie(ativa, 12_500, 30_000);
  assert.equal(descanso.fase, "descanso");
  assert.equal(concluirSerie(descanso, 14_000, 60_000), descanso);
  assert.deepEqual({ ...medirTempos(descanso, 15_500) },
    { ativoMs: 7500, descansoMs: 3000, restanteMs: 27_000 });
});

test("modo manual recupera o descanso vencido sem contar a espera pela próxima série", () => {
  const recuperado = JSON.parse(JSON.stringify(primeiroDescanso()));
  assert.equal(atualizarFase(recuperado, 42_499, "manual"), recuperado);
  const pronta = atualizarFase(recuperado, 300_000, "manual");
  assert.equal(pronta.fase, "pronta");
  assert.deepEqual({ ...medirTempos(pronta, 500_000) },
    { ativoMs: 7500, descansoMs: 30_000, restanteMs: 0 });
  const seguinte = iniciarSerie(pronta, 500_000);
  assert.equal(medirTempos(seguinte, 501_000).ativoMs, 8500);
});

test("preferência antiga recupera a ociosidade no instante exato da expiração", () => {
  const recuperado = JSON.parse(JSON.stringify(primeiroDescanso()));
  const ativa = atualizarFase(recuperado, 43_750, "automatico");
  assert.equal(ativa.fase, "pronta");
  assert.equal(ativa.ociosoDesdeMs, 42_500);
  assert.deepEqual({ ...medirTempos(ativa, 43_750) },
    { ativoMs: 7500, descansoMs: 30_000, restanteMs: 0 });
  assert.equal(atualizarFase(ativa, 50_000, "automatico"), ativa);
  const noLimite = atualizarFase(recuperado, 42_500, "automatico");
  assert.equal(noLimite.fase, "pronta");
  assert.equal(medirTempos(noLimite, 42_500).ativoMs, 7500);
});

test("iniciar antes do fim guarda apenas o descanso transcorrido em múltiplas séries", () => {
  const antecipada = iniciarSerie(primeiroDescanso(), 20_000);
  const novoDescanso = concluirSerie(antecipada, 22_000, 180_000);
  assert.deepEqual({ ...medirTempos(novoDescanso, 23_000) },
    { ativoMs: 9500, descansoMs: 8500, restanteMs: 179_000 });
});

test("preferências legadas não iniciam esforço sem clique", () => {
  const descanso = primeiroDescanso();
  const antes = atualizarFase(descanso, 40_000, "automatico");
  const pronta = atualizarFase(antes, 42_500, "manual");
  assert.equal(pronta.fase, "pronta");
  assert.equal(atualizarFase(pronta, 43_000, "automatico"), pronta);
  const ativa = atualizarFase(atualizarFase(descanso, 40_000, "manual"), 42_500, "automatico");
  assert.equal(ativa.fase, "pronta");
  assert.equal(atualizarFase(ativa, 43_000, "manual"), ativa);
});

test("finalização incorpora o último trecho uma só vez e imobiliza os cronômetros", () => {
  const descanso = primeiroDescanso();
  for (const [agora, modo, ativoMs, descansoMs] of [
    [13_500, "manual", 7500, 1000], [43_500, "manual", 7500, 30_000],
    [43_500, "automatico", 7500, 30_000]
  ]) {
    const fim = finalizarCronometros(descanso, agora, modo);
    assert.equal(fim.fase, "finalizada");
    assert.deepEqual({ ...medirTempos(fim, agora + 2000) }, { ativoMs, descansoMs, restanteMs: 0 });
    assert.equal(finalizarCronometros(fim, agora + 2000, modo), fim);
    assert.equal(iniciarSerie(fim, agora + 2000), fim);
    assert.equal(concluirSerie(fim, agora + 2000, 10_000), fim);
  }
});

test("relógio atrasado não cria intervalo negativo nem aumenta o saldo de descanso", () => {
  assert.equal(medirTempos(iniciarSerie(criarCronometros(5000), 8000), 7500).ativoMs, 0);
  assert.deepEqual({ ...medirTempos(primeiroDescanso(), 10_000) },
    { ativoMs: 7500, descansoMs: 0, restanteMs: 30_000 });
});

test("sessões legadas conservam início e saldo de descanso conhecidos", () => {
  assert.equal(migrarCronometros(undefined, 7000).inicioMs, 7000);
  assert.equal(migrarCronometros(undefined, 7000, true).fase, "pronta");
  const antigos = { inicioMs: 1000, descanso: { fase: "pausado", restanteMs: 24_500 } };
  const migrado = migrarCronometros(antigos, 200_000);
  assert.equal(migrado.inicioMs, 1000);
  assert.deepEqual({ ...medirTempos(migrado, 200_000) },
    { ativoMs: 0, descansoMs: 65_500, restanteMs: 24_500 });
  const reiniciado = ajustarDescanso(migrado, "reiniciar", 200_000, { modo: "manual", duracaoMs: 30_000 });
  assert.equal(medirTempos(reiniciado, 200_000).restanteMs, 90_000);
  const correndo = migrarCronometros({ ...antigos,
    descanso: { fase: "correndo", inicioMs: 3000, duracaoMs: 90_000 } }, 150_000);
  assert.equal(atualizarFase(correndo, 150_000, "manual").fase, "pronta");
  assert.equal(migrarCronometros(migrado, 201_000), migrado);
});

test("tempo personalizado aceita segundos inteiros positivos com conversão segura", () => {
  for (const valor of ["", "  ", "0", "-2", "+1", "1.3", "0x20", "1e2", "NaN", "Infinity",
    "9007199254741", null, undefined]) {
    assert.equal(duracaoPersonalizadaMs(valor), null);
  }
  assert.equal(duracaoPersonalizadaMs(" 75 "), 75_000);
  assert.equal(duracaoPersonalizadaMs("1"), 1000);
  assert.equal(validarPreferencias({ duracaoMs: 75_000, modo: "automatico" }), true);
  assert.equal(validarPreferencias({ duracaoMs: 75_000, modo: "manual" }), true);
  assert.equal(validarPreferencias({ duracaoMs: 0, modo: "manual" }), false);
  assert.equal(validarPreferencias({ duracaoMs: 50, modo: "manual" }), false);
  assert.equal(validarPreferencias({ duracaoMs: 60_000, modo: "outro" }), false);
});

test("validação compartilhada rejeita estados, preferências e tempos históricos inválidos", () => {
  const descanso = primeiroDescanso();
  assert.equal(cronometrosValidos(descanso), true);
  assert.equal(cronometrosValidos({ ...descanso, fase: "livre" }), false);
  assert.equal(cronometrosValidos({ ...descanso, ativoMs: -2 }), false);
  assert.equal(cronometrosValidos({ ...descanso, trechoInicioMs: null }), false);
  assert.equal(cronometrosValidos({ ...descanso, duracaoDescansoMs: 0 }), false);
  assert.throws(() => validarCatalogo({ preferencias: { modo: "manual", duracaoMs: 0 } }), /Preferências/);
  const historica = { nome: "Ficha", fim: "2026-11-25T15:00:00Z", volume: 100,
    exercicios: [{ id: "um", nome: "Remada", series: [{ numero: 1, carga: "10", reps: 10 }] }] };
  assert.doesNotThrow(() => validarHistorico([historica]));
  assert.doesNotThrow(() => validarHistorico([{ ...historica, duracaoMs: 5000, ativoMs: 1000, descansoMs: 2000 }]));
  for (const campo of ["ativoMs", "descansoMs"]) {
    assert.throws(() => validarHistorico([{ ...historica, [campo]: -1 }]));
  }
});

test("formato de sessão mantém os minutos corretos após uma hora", () => {
  assert.equal(formatarTempo(9), "00:09");
  assert.equal(formatarTempo(3599), "59:59");
  assert.equal(formatarTempo(3665), "01:01:05");
  assert.equal(formatarTempo(9, true), "00:00:09");
});

test("pausa persiste o saldo e exclui o intervalo pausado da atividade e do descanso", () => {
  const preferencias = { modo: "automatico", duracaoMs: 90_000 };
  const pausa = ajustarDescanso(primeiroDescanso(), "pausar", 17_500, preferencias);
  assert.equal(cronometrosValidos(pausa), true);
  assert.equal(pausa.fase, "descanso-pausado");
  assert.deepEqual({ ...medirTempos(pausa, 100_000) }, { ativoMs: 7500, descansoMs: 5000, restanteMs: 25_000 });
  const recuperada = JSON.parse(JSON.stringify(pausa));
  assert.equal(atualizarFase(recuperada, 200_000, "automatico"), recuperada);
  const correndo = ajustarDescanso(recuperada, "retomar", 201_000, preferencias);
  assert.equal(cronometrosValidos(correndo), true);
  assert.equal(correndo.duracaoDescansoMs, 30_000);
  const ativa = atualizarFase(correndo, 227_000, "automatico");
  assert.deepEqual({ ...medirTempos(ativa, 227_000) }, { ativoMs: 7500, descansoMs: 30_000, restanteMs: 0 });
  assert.equal(iniciarSerie(recuperada, 201_000).descansoMs, 5000);
  assert.equal(finalizarCronometros(recuperada, 201_000, "automatico").descansoMs, 5000);
});

test("reiniciar conserva a duração do intervalo e o descanso já transcorrido", () => {
  const preferencias = { modo: "manual", duracaoMs: 60_000 };
  const original = primeiroDescanso();
  const reiniciado = ajustarDescanso(original, "reiniciar", 14_500, preferencias);
  assert.deepEqual({ ...medirTempos(reiniciado, 14_500) }, { ativoMs: 7500, descansoMs: 2000, restanteMs: 30_000 });
  const pausa = ajustarDescanso(reiniciado, "pausar", 17_500, preferencias);
  const pausaCheia = ajustarDescanso(pausa, "reiniciar", 19_500, preferencias);
  assert.equal(pausaCheia.fase, "descanso-pausado");
  assert.deepEqual({ ...medirTempos(pausaCheia, 200_000) }, { ativoMs: 7500, descansoMs: 5000, restanteMs: 30_000 });
  for (const saldo of [0, -1, 30_001, 0.5, null]) {
    assert.equal(cronometrosValidos({ ...pausa, saldoDescansoMs: saldo }), false);
  }
});

test("iniciar descanso manualmente mantém a atividade medida e respeita o clique no vencimento", () => {
  const preferencias = { modo: "manual", duracaoMs: 30_000 };
  const ativa = iniciarSerie(criarCronometros(1000), 3000);
  const descanso = ajustarDescanso(ativa, "iniciar", 9000, preferencias);
  assert.equal(descanso.ativoMs, 6000);
  const pronta = ajustarDescanso(descanso, "pausar", 39_000, preferencias);
  assert.equal(pronta.fase, "pronta");
  assert.equal(pronta.descansoMs, 30_000);
  assert.equal(ajustarDescanso(pronta, "retomar", 40_000, preferencias), pronta);
  const fim = finalizarCronometros(pronta, 41_000, "manual");
  assert.equal(ajustarDescanso(fim, "iniciar", 42_000, preferencias), fim);
});

test("só o excedente de cada intervalo entra no tempo ocioso", () => {
  const c = primeiroDescanso();
  assert.equal(medirOciosidade(c, 42500), 0);
  assert.equal(medirOciosidade(c, 45500), 3000);
  assert.equal(medirOciosidade(iniciarSerie(c, 40000), 50000), 0);
  const ativa = iniciarSerie(c, 45500);
  const proxima = concluirSerie(ativa, 50500, 90000);
  const pronta = JSON.parse(JSON.stringify(atualizarFase(proxima, 150500)));
  assert.equal(cronometrosValidos(pronta), true);
  const fim = finalizarCronometros(pronta, 155500);
  assert.equal(fim.ociosoMs, 18000);
  assert.equal(medirOciosidade(fim, 999999), 18000);
  assert.equal(fim.ativoMs + fim.descansoMs + fim.ociosoMs + 4000, 155500 - fim.inicioMs);
  assert.equal(cronometrosValidos({...fim, ociosoMs:-1}), false);
});

test("uma tolerância por treino cobre pausas acumuladas, sem reduzir a duração", () => {
  const { distribuirPausas } = contexto;
  for (const minutos of [0, 5, 15, 22, 30]) {
    const total = minutos * 60000;
    const pausas = distribuirPausas(total, 30);
    assert.equal(pausas.limiteMs, 900000);
    assert.equal(pausas.pausasMs, Math.min(900000, total));
    assert.equal(pausas.pausasMs + pausas.ociosoMs, total);
  }
  assert.equal(distribuirPausas(1320000, 2, {tipo:"treino",valor:15}).ociosoMs, 420000);
  assert.equal(distribuirPausas(90001, 3).ociosoMs, 1);
  assert.equal(distribuirPausas(90001, 3, {tipo:"serie",valor:0}).ociosoMs, 90001);
  assert.equal(distribuirPausas(90001, 3, {tipo:"serie",valor:15}).ociosoMs, 45001);
});

test("tolerância valida os ajustes e preserva preferências anteriores", () => {
  const pref = {modo:"manual",duracaoMs:90000};
  assert.ok(validarPreferencias(pref));
  for (const t of [null,{tipo:"x",valor:1},{tipo:"serie",valor:-1},{tipo:"treino",valor:1.5},{tipo:"serie",valor:"30"}]) {
    assert.equal(validarPreferencias({...pref,tolerancia:t}),false);
  }
  assert.equal(cronometrosValidos({...criarCronometros(0),seriesPrevistas:-1}),false);
});

test("o início não atribui a reserva disponível ao tempo realizado", () => {
  const c = criarCronometros(1234);
  const vazio = contexto.resumoTempo(c, 1234);
  assert.equal(vazio.toleranciaTotalMs, 0);
  c.seriesPrevistas = 4;
  const inicial = contexto.resumoTempo(c, 1234);
  assert.equal(inicial.toleranciaTotalMs, 120000);
  for (const parcela of contexto.distribuicaoTempo(inicial)) {
    assert.equal(parcela.tempo, 0);
    assert.equal(parcela.percentual, 0);
    assert.equal(parcela.fim, 0);
  }
  assert.equal(contexto.resumoTempo(c, 9876).preparacaoMs, 8642);
  assert.equal(contexto.distribuicaoTempo(contexto.resumoTempo(c, 9876)).at(-1).fim, 0);
});

test("a distribuição preserva frações de segundo e os trechos neutros até a finalização", () => {
  const pref = { modo: "manual", duracaoMs: 1000 };
  const tolerancia = { tipo: "serie", valor: 1 };
  let c = { ...criarCronometros(0), seriesPrevistas: 1 };
  c = iniciarSerie(c, 133);
  c = concluirSerie(c, 999, 1000);
  c = ajustarDescanso(c, "pausar", 1500, pref);
  assert.equal(contexto.resumoTempo(c, 1600).pausaManualMs, 100);
  c = ajustarDescanso(c, "retomar", 1867, pref);
  const direto = contexto.resumoTempo(c, 4000, tolerancia);
  c = atualizarFase(c, 3200);
  c = atualizarFase(c, 3900);
  const encerrado = contexto.resumoTempo(finalizarCronometros(c, 4000), 4000, tolerancia);
  assert.deepEqual(encerrado, direto);
  assert.equal(encerrado.preparacaoMs, 133);
  assert.equal(encerrado.pausaManualMs, 367);
  assert.equal(encerrado.ativoMs, 866);
  assert.equal(encerrado.descansoMs, 1000);
  assert.equal(encerrado.pausasMs, 1000);
  assert.equal(encerrado.ociosoMs, 634);
  const fatias = contexto.distribuicaoTempo(encerrado);
  assert.equal(fatias[0].percentual, 866 / 4000 * 100);
  assert.equal(fatias.at(-1).fim, 87.5);
  tolerancia.valor = 0;
  assert.equal(encerrado.tolerancia.valor, 1);
});

test("a pausa manual permanece neutra se o treino acabar sem retomada", () => {
  const c = ajustarDescanso(primeiroDescanso(), "pausar", 15000, { modo: "manual" });
  const final = contexto.resumoTempo(finalizarCronometros(c, 125000), 125000);
  assert.equal(final.pausaManualMs, 110000);
  assert.equal(final.descansoMs, 2500);
  assert.equal(final.ociosoMs, 0);
  assert.equal(final.pausasMs, 0);
  assert.equal(final.duracaoMs, final.preparacaoMs + final.pausaManualMs + final.descansoMs + final.ativoMs);
});

test("métricas antigas ausentes deixam o restante do anel neutro", () => {
  const parcial = contexto.distribuicaoTempo({ duracaoMs: 2000, descansoMs: 250 });
  assert.equal(parcial[0].percentual, null);
  assert.equal(parcial[1].percentual, 12.5);
  assert.equal(parcial.at(-1).fim, 12.5);
  assert.equal(contexto.distribuicaoTempo({ ativoMs: 1500 })[0].percentual, null);
});
