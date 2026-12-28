const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const raiz = path.resolve(__dirname, '..');
const ctx = vm.createContext({ console });
vm.runInContext(fs.readFileSync(path.join(raiz, 'cronometros.js'), 'utf8'), ctx);
vm.runInContext(fs.readFileSync(path.join(raiz, 'ficha.js'), 'utf8'), ctx);
vm.runInContext(fs.readFileSync(path.join(raiz, 'domain/catalogo-conta.js'), 'utf8'), ctx);
vm.runInContext(fs.readFileSync(path.join(raiz, 'conta.js'), 'utf8'), ctx);
const run = code => vm.runInContext(code, ctx);

const catalogo = () => ({
  treinoDiaId: 'peito',
  preferencias: { modo: 'manual', duracaoMs: 90000, nomePreferido: 'João' },
  personalizados: [{ id: 'custom-1', nome: 'Meu exercício', grupo: 'Peito', equipamento: 'Polia', unilateral: false, custom: true }],
  treinos: [{
    id: 'peito', nome: 'A: Peito', etapa: 'A', atual: null,
    exercicios: [{ id: 'supino', guiaId: 'supino', nome: 'Supino', imagem: 'data:image/png;base64,AAAA', series: [{ carga: '', reps: '', concluida: false }] }],
    historico: [{
      nome: 'A: Peito', fim: '2026-12-24T20:00:00.000Z', volume: 1280, duracaoMs: 1934000,
      exercicios: [{ id: 'supino', nome: 'Supino', series: [{ numero: 1, carga: '32', reps: 10 }] }]
    }]
  }]
});

test('UUID determinístico: mesma chave, mesmo ID; usuário diferente, ID diferente', () => {
  assert.equal(run(`uuidDeterministico('ficha:u1:peito')`), run(`uuidDeterministico('ficha:u1:peito')`));
  assert.notEqual(run(`uuidDeterministico('ficha:u1:peito')`), run(`uuidDeterministico('ficha:u2:peito')`));
  assert.match(run(`uuidDeterministico('x')`), /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-a[0-9a-f]{3}-[0-9a-f]{12}$/);
});

test('linhas do catálogo: imagem própria fica local e nome preferido sincroniza', () => {
  const linhas = run(`linhasDoCatalogo(${JSON.stringify(catalogo())}, 'u1', '2026-12-24T21:00:00.000Z')`);
  assert.equal(linhas.fichas.length, 1);
  assert.equal(linhas.fichas[0].exercicios[0].imagem, undefined);
  assert.equal(linhas.sessoes.length, 1);
  assert.equal(linhas.sessoes[0].ficha_id, linhas.fichas[0].id);
  assert.equal(linhas.personalizados.length, 1);
  assert.equal(linhas.preferencias.dados.nomePreferido, 'João');
  // Importar de novo gera exatamente os mesmos IDs (idempotente).
  const deNovo = run(`linhasDoCatalogo(${JSON.stringify(catalogo())}, 'u1', '2026-12-25T21:00:00.000Z')`);
  assert.equal(deNovo.fichas[0].id, linhas.fichas[0].id);
  assert.equal(deNovo.sessoes[0].id, linhas.sessoes[0].id);
});

test('resumo local conta fichas e treinos finalizados para a prévia', () => {
  assert.deepEqual({ ...run(`resumoLocal(${JSON.stringify(catalogo())})`) }, { fichas: 1, sessoes: 1 });
  assert.deepEqual({ ...run('resumoLocal(null)') }, { fichas: 0, sessoes: 0 });
});

test('fila de envio substitui o mesmo registro em vez de duplicar', () => {
  const fila = run(`enfileirar(enfileirar([], { tabela: 'fichas', linha: { id: 'a', nome: 'Um' } }),
    { tabela: 'fichas', linha: { id: 'a', nome: 'Dois' } })`);
  assert.equal(fila.length, 1);
  assert.equal(fila[0].linha.nome, 'Dois');
});

test('mesclar remoto junta histórico sem apagar o local nem duplicar sessão', () => {
  const local = catalogo();
  const remoto = {
    preferencias: { dados: { nomePreferido: 'João', tema: 'claro' }, treino_dia_id: 'peito' },
    fichas: [{ id_local: 'costas', nome: 'C: Costas', etapa: 'C', descanso_apos: false, exercicios: [{ id: 'puxada', nome: 'Puxada', series: [{ carga: '', reps: '', concluida: false }] }] }],
    sessoes: [
      { id_local_ficha: 'peito', nome: 'A: Peito', fim: '2026-12-24T20:00:00.000Z', volume: 1280, tempos: {}, exercicios: [] },
      { id_local_ficha: 'costas', nome: 'C: Costas', fim: '2026-12-23T20:00:00.000Z', volume: 900, tempos: { duracaoMs: 1000 }, exercicios: [{ id: 'puxada', nome: 'Puxada', series: [{ numero: 1, carga: '40', reps: 8 }] }] }
    ],
    personalizados: []
  };
  const resultado = run(`mesclarRemoto(${JSON.stringify(local)}, ${JSON.stringify(remoto)})`);
  assert.equal(resultado.catalogo.preferencias.tema, 'claro');
  assert.equal(resultado.catalogo.treinos.length, 2);
  assert.equal(resultado.sessoesNovas, 1); // a de peito já existia local
  assert.equal(resultado.catalogo.treinos[0].historico.length, 1);
  assert.equal(resultado.catalogo.treinos[1].historico.length, 1);
  assert.doesNotThrow(() => run(`validarCatalogo(${JSON.stringify(resultado.catalogo)})`));
});

test('mesclar em aparelho vazio traz fichas, histórico e nome preferido da conta', () => {
  const linhas = run(`linhasDoCatalogo(${JSON.stringify(catalogo())}, 'u1')`);
  const remoto = {
    preferencias: linhas.preferencias,
    fichas: linhas.fichas, sessoes: linhas.sessoes, personalizados: linhas.personalizados
  };
  const resultado = run(`mesclarRemoto(null, ${JSON.stringify(remoto)})`);
  assert.equal(resultado.catalogo.treinos.length, 1);
  assert.equal(resultado.catalogo.treinos[0].historico.length, 1);
  assert.equal(resultado.catalogo.preferencias.nomePreferido, 'João');
  assert.equal(resultado.catalogo.personalizados.length, 1);
  assert.doesNotThrow(() => run(`validarCatalogo(${JSON.stringify(resultado.catalogo)})`));
});

test('aceites: criar conta exige termos, maioridade e privacidade', () => {
  assert.equal(run(`aceitesCompletos({ termos: true, maioridade: true, privacidade: true })`), true);
  assert.equal(run(`aceitesCompletos({ termos: true, maioridade: true, privacidade: false })`), false);
  assert.equal(run(`aceitesCompletos({})`), false);
  const meta = run(`metadadosAceite('2026-12-24T18:00:00.000Z')`);
  assert.equal(meta.termos_aceitos_em, '2026-12-24T18:00:00.000Z');
  assert.equal(meta.privacidade_aceita_em, '2026-12-24T18:00:00.000Z');
  assert.equal(meta.maioridade_confirmada, true);
  assert.equal(meta.documentos_versao, '2026-12-24');
});

test('Turnstile: token vai em gotrue_meta_security; sem token, corpo intacto', () => {
  const com = run(`comCaptcha({ email: 'a@b.c', password: 'x' }, 'token-123')`);
  assert.equal(com.gotrue_meta_security.captcha_token, 'token-123');
  assert.equal(com.email, 'a@b.c');
  const sem = run(`comCaptcha({ email: 'a@b.c' }, '')`);
  assert.equal(sem.gotrue_meta_security, undefined);
});

test('erro de conta mostra o motivo real em português simples', () => {
  const msg = (erro, modo) => run(`mensagemErroConta(${JSON.stringify(erro)}, ${JSON.stringify(modo)})`);
  assert.equal(msg({ status: 422, codigo: 'weak_password', message: 'Password should be at least 8 characters.' }, 'criar'),
    'A senha precisa ter pelo menos 8 caracteres.');
  assert.equal(msg({ status: 422, message: 'User already registered' }, 'criar'),
    'Já existe uma conta com esse e-mail. Tente entrar.');
  assert.equal(msg({ status: 400, codigo: 'invalid_credentials', message: 'Invalid login credentials' }, 'entrar'),
    'E-mail ou senha não conferem.');
  assert.equal(msg({ status: 429, message: 'rate limit' }, 'entrar'),
    'Muitas tentativas seguidas. Aguarde um pouco e tente de novo.');
  assert.match(msg({ message: 'Failed to fetch' }, 'entrar'), /Sem conexão/);
});

test("sair e trocar de conta não reutiliza nome ou catálogo da conta v1", () => {
  const dados = new Map();
  const localStorage = { getItem: k => dados.get(k) ?? null, setItem: (k, v) => dados.set(k, v) };
  const abrir = () => vm.runInNewContext(fs.readFileSync(path.join(raiz, "ficha.js"), "utf8") +
    "\nperfilAtual", { localStorage });
  const entrar = id => {
    dados.set("periodx.conta.v1", JSON.stringify({ user: { id } }));
    dados.set("periodx.contaImportado.v1", id);
    return abrir();
  };
  const a = entrar("a");
  assert.equal(a.ficha, "periodx.ficha.v1");
  dados.delete("periodx.conta.v1");
  dados.delete("periodx.contaImportado.v1");
  const visitante = abrir();
  const b = entrar("b");
  for (const campo of ["nome", "ficha"]) {
    assert.equal(new Set([a[campo], b[campo], visitante[campo]]).size, 3);
  }
  assert.equal(entrar("a").ficha, a.ficha);
});

test("sessão nova mantém identidade ao restaurar e a ficha não envia séries em andamento", () => {
  const c = catalogo();
  c.treinos[0].historico[0].idSessao = "e07894ea-f0b7-4e2e-92a0-8589cf552eb3";
  c.treinos[0].exercicios[0].series[0].carga = "55";
  const linhas = run(`linhasDoCatalogo(${JSON.stringify(c)}, "a")`);
  assert.equal(linhas.fichas[0].exercicios[0].series[0].carga, "");
  linhas.sessoes[0].fim = "2026-12-24T17:00:00-03:00";
  const restaurado = run(`mesclarRemoto(null, ${JSON.stringify(linhas)}).catalogo`);
  const reenvio = run(`linhasDoCatalogo(${JSON.stringify(restaurado)}, "a")`);
  assert.equal(linhas.sessoes[0].id, reenvio.sessoes[0].id);
  assert.equal(run(`mesclarRemoto(${JSON.stringify(c)}, ${JSON.stringify(linhas)}).sessoesNovas`), 0);
});

test("encerramento mantém a sessão de origem e guarda só séries concluídas", () => {
  const ambiente = vm.createContext({});
  for (const arquivo of ["cronometros.js", "ficha.js", "metricas.js", "domain/sessao.js"]) {
    vm.runInContext(fs.readFileSync(path.join(raiz, arquivo), "utf8"), ambiente);
  }
  const c = catalogo();
  const treino = c.treinos[0];
  treino.atual = "supino";
  treino.cronometros = ambiente.criarCronometros(1000);
  treino.exercicios[0].series.push({ carga: "22,5", reps: "8", concluida: true });
  const antigo = JSON.stringify(treino);
  const id = "e07894ea-f0b7-4e2e-92a0-8589cf552eb3";
  const resultado = ambiente.encerrarFicha(treino, c.preferencias, 5000, id);
  assert.equal(JSON.stringify(treino), antigo);
  assert.equal(resultado.historico.at(-1).volume, 180);
  assert.equal(resultado.historico.at(-1).idSessao, id);
  assert.equal(resultado.historico.at(-1).exercicios[0].series.length, 1);
  assert.equal(resultado.exercicios[0].series[1].carga, "");
  assert.doesNotThrow(() => ambiente.validarCatalogo({ ...c, treinos: [resultado] }));
});

test("atalho anterior respeita zero, rascunhos, séries concluídas e ausência de histórico", () => {
  const ambiente = vm.createContext({});
  for (const arquivo of ["metricas.js", "domain/sessao.js"]) {
    vm.runInContext(fs.readFileSync(path.join(raiz, arquivo), "utf8"), ambiente);
  }
  const atual = { carga: "", reps: "", concluida: false };
  const anterior = { carga: "0", reps: 12 };
  const copiar = s => ({ ...ambiente.camposDaReferencia(s, anterior) });
  assert.deepEqual(copiar(atual), { carga: "0", reps: "12" });
  assert.deepEqual(copiar({ ...atual, carga: "15,5" }), { reps: "12" });
  assert.deepEqual(copiar({ ...atual, concluida: true }), {});
  assert.deepEqual({ ...ambiente.camposDaReferencia(atual, null) }, {});
  const ex = [{ series: [atual, { ...atual, carga: "0" }, { ...anterior, concluida: true }] }];
  assert.match(ambiente.confirmarEncerramento(ex), /1 de 3.*Pendentes: 2.*\nHá 1 série preenchida/);
});
