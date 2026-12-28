const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const raiz = path.resolve(__dirname, '..');
const cronometrosJS = fs.readFileSync(path.join(raiz, 'cronometros.js'), 'utf8');
const fichaJS = fs.readFileSync(path.join(raiz, 'ficha.js'), 'utf8');
const treinoJS = fs.readFileSync(path.join(raiz, 'treino.js'), 'utf8');
const serie = () => ({ carga: '20', reps: '10', concluida: true });
const ficha = () => ({ id: 'costas', nome: 'Costas', atual: 'ex1', exercicios: [{ id: 'ex1', nome: 'Puxada alta', series: [serie()] }] });
const catalogo = () => ({ treinoDiaId: 'costas', treinos: [ficha()] });
function ambiente(raw = null, treino = false, falhaLeitura = false) {
  const nodes = new Map();
  const node = id => {
    if (!nodes.has(id)) nodes.set(id, { hidden: true, textContent: 'Costas', querySelector: node, querySelectorAll: () => [{ textContent: 'Puxada alta' }] });
    return nodes.get(id);
  };
  let salvo = raw, gravações = 0, quota = false;
  const ctx = vm.createContext({
    crypto: require('node:crypto').webcrypto,
    document: { querySelector: id => id === '.home-treino' ? null : node(id) },
    localStorage: {
      getItem(k) { if (k !== "periodx.ficha.v1") return null; if (falhaLeitura) throw Error('acesso negado'); return salvo; },
      setItem(k, v) { if (quota) throw Error('quota'); salvo = v; gravações++; }
    }
  });
  vm.runInContext(cronometrosJS, ctx);
  vm.runInContext(fichaJS, ctx);
  if (treino) vm.runInContext(treinoJS.split('const botaoIniciar =')[0], ctx);
  return { run: code => vm.runInContext(code, ctx), read: () => salvo,
    writes: () => gravações, external: value => { salvo = value; }, quota: () => { quota = true; } };
}
test('catálogo válido e armazenamento ausente', () => {
  const a = ambiente(); assert.equal(a.run('lerCatalogo(null)'), null);
  assert.equal(a.run(`lerCatalogo(${JSON.stringify(JSON.stringify(catalogo()))}).treinos[0].id`), 'costas');
});
test('migra ficha legada sem perder séries', () => {
  const a = ambiente(JSON.stringify(ficha()), true);
  assert.equal(a.run('estado.exercicios[0].series[0].carga'), '20');
  assert.equal(a.run('salvar()'), true);
  assert.equal(JSON.parse(a.read()).treinoDiaId, 'costas');
});
for (const [nome, raw] of [['JSON quebrado', '{'], ['vazio', ''], ['null', 'null'], ['array', '[]'], ['treinos malformados', '{"treinos":{}}']]) {
  test(`${nome}: usa padrão sem sobrescrever original`, () => {
    const a = ambiente(raw, true);
    assert.equal(a.run('leituraBloqueada'), true);
    assert.equal(a.run('salvar()'), false);
    assert.equal(a.read(), raw); assert.equal(a.writes(), 0);
  });
}
for (const [nome, modificar] of [
  ['IDs repetidos', c => c.treinos.push(ficha())],
  ['exercício atual inexistente', c => c.treinos[0].atual = 'inexistente'],
  ['histórico quebrado', c => c.treinos[0].historico = [{}]],
  ['imagem remota', c => c.treinos[0].exercicios[0].imagem = 'https://example.com/track.png'],
  ['imagem SVG', c => c.treinos[0].exercicios[0].imagem = 'data:image/svg+xml;base64,AAAA'],
  ['dia inexistente', c => c.treinoDiaId = 'outro']
]) test(`${nome}: rejeita e preserva`, () => {
  const c = catalogo(); modificar(c); const raw = JSON.stringify(c);
  const a = ambiente(raw, true); assert.equal(a.run('salvar()'), false); assert.equal(a.read(), raw);
});
test('histórico válido preserva séries e carga zero', () => {
  const c = catalogo(); c.treinos[0].historico = [{ nome: 'Costas', fim: '2026-11-24T12:00:00.000Z', volume: 0,
    exercicios: [{ id: 'ex1', nome: 'Puxada alta', series: [{ numero: 1, carga: '0', reps: 10 }] }] }];
  const a = ambiente(JSON.stringify(c), true); assert.equal(a.run('salvar()'), true);
  assert.deepEqual(JSON.parse(a.read()).treinos[0].historico, c.treinos[0].historico);
});
test('leitura negada bloqueia gravação', () => {
  const a = ambiente(null, true, true); assert.equal(a.run('salvar()'), false); assert.equal(a.writes(), 0);
});
test('quota mantém alteração em memória e preserva disco', () => {
  const raw = JSON.stringify(catalogo()), a = ambiente(raw, true); a.quota();
  a.run('estado.nome = "Alterado"'); assert.equal(a.run('salvar()'), false);
  assert.equal(a.run('estado.nome'), 'Alterado'); assert.equal(a.read(), raw);
});
test('conflito com outra aba não sobrescreve', () => {
  const a = ambiente(JSON.stringify(catalogo()), true), externo = JSON.stringify({ ...catalogo(), extra: true });
  a.external(externo); assert.equal(a.run('salvar()'), false); assert.equal(a.read(), externo);
});
test('estado inválido não é gravado', () => {
  const raw = JSON.stringify(catalogo()), a = ambiente(raw, true);
  a.run('estado.historico = [{}]'); assert.equal(a.run('salvar()'), false); assert.equal(a.read(), raw);
});
test('finalização só troca estado após persistir', () => {
  const raw = JSON.stringify(catalogo()), a = ambiente(raw, true); a.quota();
  assert.equal(a.run('salvar({ ...estado, atual: null, exercicios: estado.exercicios.map(ex => ({ ...ex, series: [criarSerie()] })) })'), false);
  assert.equal(a.run('estado.exercicios[0].series[0].carga'), '20'); assert.equal(a.read(), raw);
});

test('preserva cronômetros da ficha aberta durante o salvamento', () => {
  const c = catalogo();
  const relogios = { inicioMs: 1000, descanso: { fase: 'pausado', restanteMs: 24500 } };
  c.treinos[0].cronometros = relogios;
  const a = ambiente(JSON.stringify(c), true);
  assert.equal(a.run('salvar()'), true);
  assert.deepEqual(JSON.parse(a.read()).treinos[0].cronometros, relogios);
});

test('uma edição futura conserva a sessão aberta e é aplicada apenas ao encerramento', () => {
  const c = catalogo(), ativa = c.treinos[0];
  ativa.proximoPlano = { nome: 'Próximo treino', exercicios: [{
    id: 'ex2', nome: 'Remada', guiaId: 'remada-cavalinho', repeticoes: { min: 6, max: 10 },
    series: [{ carga: '', reps: '', concluida: false }]
  }] };
  const a = ambiente(JSON.stringify(c), true);
  assert.equal(a.run('salvar()'), true);
  assert.equal(a.run('estado.exercicios[0].series[0].carga'), '20');
  assert.equal(a.run('planoDaFicha(estado).exercicios[0].id'), 'ex2');
  const encerrada = JSON.parse(a.run('JSON.stringify(aplicarPlanoAposSessao({ ...estado, atual: null }))'));
  assert.equal(encerrada.proximoPlano, undefined);
  assert.equal(encerrada.nome, 'Próximo treino');
  assert.deepEqual(encerrada.exercicios, ativa.proximoPlano.exercicios);
  assert.equal(JSON.parse(a.read()).treinos[0].atual, 'ex1');
});

test('plano futuro inválido bloqueia o salvamento e preserva o catálogo original', () => {
  for (const corromper of [
    ex => { ex.imagem = 'https://example.invalid/imagem.png'; },
    ex => { ex.repeticoes = { min: 10, max: 5 }; },
    ex => { ex.series[0].carga = '20'; }
  ]) {
    const c = catalogo(), ativo = c.treinos[0];
    const ex = { id: 'novo', nome: 'Remada', series: [{ carga: '', reps: '', concluida: false }] };
    corromper(ex);
    ativo.proximoPlano = { nome: 'Próximo', exercicios: [ex] };
    const raw = JSON.stringify(c), a = ambiente(raw, true);
    assert.equal(a.run('salvar()'), false);
    assert.equal(a.read(), raw);
    assert.equal(a.writes(), 0);
  }
});

test('o catálogo restaurado mantém suas fichas e uma criação com falha não muda o dia', () => {
  const c = catalogo(), raw = JSON.stringify(c), a = ambiente(raw, true);
  assert.equal(a.run('catalogo.treinos.length'), 1);
  a.quota();
  assert.equal(a.run('salvar({ ...estado, id: "nova" }, undefined, "nova")'), false);
  assert.equal(a.run('catalogo.treinoDiaId'), 'costas');
  assert.equal(a.read(), raw);
});

const movimentoLocal = () => ({
  id: 'custom-teste', nome: 'Remada de teste', grupo: 'Costas', equipamento: 'Halter',
  unilateral: true, custom: true
});

test('grava ficha e biblioteca personalizada juntas e recupera o vínculo', () => {
  const raw = JSON.stringify(catalogo());
  const a = ambiente(raw, true);
  const item = movimentoLocal();
  const treino = ficha();
  treino.exercicios[0].guiaId = item.id;
  const gravar = 'salvar(' + JSON.stringify(treino) + ', undefined, undefined, ' + JSON.stringify([item]) + ')';
  assert.equal(a.run(gravar), true);
  const salvo = JSON.parse(a.read());
  assert.deepEqual(salvo.personalizados, [item]);
  assert.equal(ambiente(a.read(), true).run('estado.exercicios[0].guiaId'), item.id);
  const falha = ambiente(raw, true);
  falha.quota();
  assert.equal(falha.run(gravar), false);
  assert.equal(falha.read(), raw);
  assert.equal(falha.run('catalogo.personalizados'), undefined);
});

test('rejeita metadados, duplicatas e referências personalizadas inválidas sem sobrescrever', () => {
  const item = movimentoLocal();
  for (const personalizados of [
    {}, [{ ...item, unilateral: 'sim' }], [{ ...item, custom: false }], [{ ...item, grupo: '  ' }],
    [{ ...item, miniatura: 'https://example.invalid/externa.png' }], [item, item],
    [item, { ...item, id: 'custom-2', nome: ' REMÁDA de teste  ' }], []
  ]) {
    const c = catalogo();
    c.personalizados = personalizados;
    c.treinos[0].exercicios[0].guiaId = item.id;
    const raw = JSON.stringify(c), a = ambiente(raw, true);
    assert.equal(a.run('salvar()'), false);
    assert.equal(a.read(), raw);
    assert.equal(a.writes(), 0);
  }
});

for (const [nome, alterar] of [
  ['cronômetros sem exercício atual', treino => { treino.atual = null; }],
  ['pausa sem tempo restante', treino => { treino.cronometros.descanso = { fase: 'pausado', restanteMs: 0 }; }],
  ['descanso em andamento sem início', treino => { treino.cronometros.descanso = { fase: 'correndo', duracaoMs: 90000 }; }],
  ['duração histórica negativa', treino => {
    treino.historico = [{ nome: 'Costas', fim: '2026-11-24T12:00:00.000Z', volume: 200, duracaoMs: -1,
      exercicios: [{ id: 'ex1', nome: 'Puxada alta', series: [{ numero: 1, carga: '20', reps: 10 }] }] }];
  }]
]) test(`${nome}: preserva o valor rejeitado`, () => {
  const c = catalogo();
  c.treinos[0].cronometros = { inicioMs: 1000, descanso: null };
  alterar(c.treinos[0]);
  const raw = JSON.stringify(c);
  const a = ambiente(raw, true);
  assert.equal(a.run('salvar()'), false);
  assert.equal(a.read(), raw);
});
