const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const raiz = path.resolve(__dirname, '..');
const ctx = vm.createContext({ console });
vm.runInContext(fs.readFileSync(path.join(raiz, 'cronometros.js'), 'utf8'), ctx);
vm.runInContext(fs.readFileSync(path.join(raiz, 'ficha.js'), 'utf8'), ctx);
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

test('junção recusada: só sessões depois do login sobem, antigos ficam', () => {
  const cat = catalogo();
  cat.treinos[0].historico.push({
    nome: 'A: Peito', fim: '2026-12-29T20:00:00.000Z', volume: 4645, duracaoMs: 4440000, exercicios: []
  });
  const linhas = run(`linhasDoCatalogo(${JSON.stringify(cat)}, 'u1')`);
  const itens = run(`itensSincronizacaoParcial(${JSON.stringify(linhas)}, '2026-12-28T12:00:00.000Z')`);
  const sessoes = itens.filter(i => i.tabela === 'sessoes');
  assert.equal(sessoes.length, 1);
  assert.equal(sessoes[0].linha.fim, '2026-12-29T20:00:00.000Z');
  assert.equal(itens.some(i => i.tabela === 'fichas'), true); // estrutura p/ FK
  assert.equal(itens.some(i => i.tabela === 'preferencias'), false);
  // Sem marco de login, nenhuma sessão antiga sobe por engano.
  assert.equal(run(`itensSincronizacaoParcial(${JSON.stringify(linhas)}, null)`)
    .filter(i => i.tabela === 'sessoes').length, 0);
});

test('status honesto: parcial nunca diz sincronização ativa cheia', () => {
  assert.match(run(`rotuloEstadoSync('parcial', 0)`), /ainda não foram juntados/);
  assert.match(run(`rotuloEstadoSync('parcial', 3)`), /3 item/);
  assert.match(run(`rotuloEstadoSync('sincronizado', 0)`), /Sincronização ativa/);
});

test('todas as abas carregam sincronização (e cronometros antes de ficha)', () => {
  for (const pagina of ['index.html', 'treino.html', 'progressao.html', 'comunidade.html', 'periodizacao.html']) {
    const html = fs.readFileSync(path.join(raiz, pagina), 'utf8');
    assert.match(html, /conta-config\.js/, pagina);
    assert.match(html, /conta\.js/, pagina);
    assert.ok(html.indexOf('cronometros.js') < html.indexOf('ficha.js'), pagina);
  }
  const index = fs.readFileSync(path.join(raiz, 'index.html'), 'utf8');
  assert.match(index, /id="conta-sincronizar"/);
});
