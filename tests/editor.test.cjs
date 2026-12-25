const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const raiz = path.resolve(__dirname, '..');
const preparacao = fs.readFileSync(path.join(raiz, 'preparacao.js'), 'utf8');
const treino = fs.readFileSync(path.join(raiz, 'treino.js'), 'utf8');
const css = fs.readFileSync(path.join(raiz, 'preparacao.css'), 'utf8');

test('editor é acordeão de um só aberto, sem linha de controles no expandido', () => {
  assert.match(preparacao, /function abrirExercicio\(linha, abrir = true\)/);
  assert.match(preparacao, /outra\.querySelector\("\.corpo-editor"\)\.hidden = true/);
  assert.doesNotMatch(preparacao, /controles-editor/);
  assert.match(css, /\.exercicio-editor\.aberto :is\(\.alca-arraste, \.menu-exercicio\) \{ display: none; \}/);
});

test('substituir, reordenar e remover ficam no menu do exercício recolhido', () => {
  for (const rotulo of ['Substituir exercício', 'Subir exercício', 'Descer exercício', 'Remover exercício']) {
    assert.match(preparacao, new RegExp(`itemMenu\\("${rotulo}"`));
  }
  assert.match(preparacao, /configurarArraste\(alca, linha\)/);
});

test('ilustração só aparece quando há imagem própria ou guia com ilustração', () => {
  assert.match(preparacao, /const disponivel = Boolean\(imagem \|\| guiasPorId\.get\(seletorGuia\.value\)\?\.ilustracao\)/);
  assert.match(preparacao, /detalhes\.hidden = !disponivel/);
});

test('exercício adicionado à ficha começa com 4 séries', () => {
  assert.match(treino, /function criarExercicio\(nome\) \{\n  return \{ id: novoId\(\), nome, series: Array\.from\(\{ length: 4 \}, criarSerie\) \};/);
  assert.match(preparacao, /let quantidade = ex\?\.series\.length \|\| 4;/);
});
