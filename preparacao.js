function botaoAcao(rotulo, texto, acao) {
  const botao = document.createElement("button");
  botao.type = "button";
  botao.className = "treino-controle";
  botao.setAttribute("aria-label", rotulo);
  botao.textContent = texto;
  botao.addEventListener("click", acao);
  return botao;
}

const editor = document.querySelector("#editor-ficha");
const caixaNomes = document.querySelector("#editar-exercicios");
const editarNome = document.querySelector("#editar-nome");
const avisoEditor = document.querySelector("#aviso-editor");
let fichaEditada;
let origemEditor;
let novosPersonalizados = [];
const abas = [...document.querySelectorAll(".abas-treino [role=tab]")];
function selecionarAba(aba, focar = false) {
  for (const item of abas) {
    const ativa = item === aba;
    item.setAttribute("aria-selected", String(ativa));
    item.tabIndex = ativa ? 0 : -1;
    document.getElementById(item.getAttribute("aria-controls")).hidden = !ativa;
  }
  if (focar) aba.focus();
}
abas.forEach((aba, i) => {
  aba.addEventListener("click", () => selecionarAba(aba));
  aba.addEventListener("keydown", evento => {
    const destinos = {
      ArrowRight: (i + 1) % abas.length, ArrowLeft: (i + abas.length - 1) % abas.length,
      Home: 0, End: abas.length - 1
    };
    if (destinos[evento.key] === undefined) return;
    evento.preventDefault();
    selecionarAba(abas[destinos[evento.key]], true);
  });
});

const menuPreparacao = document.querySelector(".opcoes-preparacao");
menuPreparacao.addEventListener("keydown", evento => {
  if (evento.key === "Escape" && menuPreparacao.open) {
    menuPreparacao.open = false;
    menuPreparacao.querySelector("summary").focus();
  }
});
document.addEventListener("click", evento => {
  if (!menuPreparacao.contains(evento.target)) menuPreparacao.open = false;
});
const opcoes = document.querySelector("#nomes-guiados");
for (const guia of guiasDeExercicio) opcoes.append(new Option(guia.nome));
const modalGuia = document.querySelector("#guia-exercicio");
const biblioteca = document.querySelector("#biblioteca");
const buscaExercicio = document.querySelector("#buscar-exercicio");
const filtroGrupo = document.querySelector("#filtro-grupo");
const filtroEquipamento = document.querySelector("#filtro-equipamento");
const modalPersonalizado = document.querySelector("#personalizado");
const formPersonalizado = document.querySelector("#form-personalizado");
const nomePersonalizado = document.querySelector("#nome-personalizado");
const adicionarExercicio = document.querySelector("#adicionar-exercicio");
let substituirLinha;
let itensBiblioteca = [];

function abrirGuia(ex) {
  document.querySelector("#nome-guia").textContent = ex.nome;
  document.querySelector("#grupo-guia").textContent = ex.grupo || guiaDoExercicio(ex)?.grupo || "Exercício próprio";
  document.querySelector("#conteudo-guia").replaceChildren(montarGuia(ex, true));
  modalGuia.showModal();
}

function contagem(valor, singular, plural) {
  return valor + " " + (valor === 1 ? singular : plural);
}
function resumoDoPlano(plano) {
  const series = plano.exercicios.reduce((total, ex) => total + ex.series.length, 0);
  return contagem(plano.exercicios.length, "exercício", "exercícios") + " · " +
    contagem(series, "série planejada", "séries planejadas");
}
function prescricao(ex) {
  const faixa = ex.repeticoes;
  const reps = faixa ? (faixa.min === faixa.max ? faixa.min : faixa.min + "–" + faixa.max) + " reps" : "reps livres";
  const dupla = ex.dupla ? "Dupla " + ex.dupla + " · " : "";
  return dupla + contagem(ex.series.length, "série", "séries") + " · " + reps;
}

function linhaDeExercicio(ex, posicao) {
  const li = document.createElement("li");
  const botao = document.createElement("button");
  botao.type = "button";
  botao.className = "linha-exercicio";
  botao.setAttribute("aria-haspopup", "dialog");
  botao.append(montarMiniatura(ex));
  const texto = document.createElement("span");
  texto.className = "texto-exercicio";
  const titulo = document.createElement("strong");
  if (posicao) {
    const numero = document.createElement("span");
    numero.className = "numero-exercicio";
    numero.textContent = posicao + ". ";
    titulo.append(numero);
  }
  titulo.append(ex.nome);
  const legenda = document.createElement("small");
  legenda.textContent = posicao ? prescricao(ex) : guiaDoExercicio(ex)?.grupo || "Exercício próprio";
  texto.append(titulo, legenda);
  botao.append(texto, icone("chevron-right"));
  botao.addEventListener("click", () => abrirGuia(ex));
  li.append(botao);
  return li;
}

function itensDoEditor() {
  const itens = [...guiasDeExercicio, ...(catalogo.personalizados || []), ...novosPersonalizados];
  const nomes = new Set(itens.map(item => normalizarNome(item.nome)));
  // Fichas antigas podem conter movimentos livres, anteriores ao cadastro de personalizados.
  for (const treino of catalogo.treinos) {
    for (const ex of [...treino.exercicios, ...(treino.proximoPlano?.exercicios || [])]) {
      const nome = normalizarNome(ex.nome);
      if (nomes.has(nome)) continue;
      const guia = guiaDoExercicio(ex);
      itens.push({ nome: ex.nome, id: guia?.id || null, grupo: guia?.grupo || "Exercício próprio",
        equipamento: guia?.equipamento, imagem: ex.imagem });
      nomes.add(nome);
    }
  }
  return itens;
}

function preencherOpcoes(campo, rotulo, valores) {
  const distintos = [...new Set(valores.filter(Boolean))].sort((a, b) => a.localeCompare(b, "pt-BR"));
  campo.replaceChildren(new Option(rotulo, ""), ...distintos.map(valor => new Option(valor, valor)));
}

function abrirBiblioteca(linha = null) {
  substituirLinha = linha;
  itensBiblioteca = itensDoEditor();
  document.querySelector("#titulo-biblioteca").textContent = linha ? "Substituir exercício" : "Adicionar exercício";
  preencherOpcoes(filtroGrupo, "Todos os grupos", itensBiblioteca.map(item => item.grupo));
  preencherOpcoes(filtroEquipamento, "Todos os equipamentos", itensBiblioteca.map(item => item.equipamento));
  buscaExercicio.value = "";
  atualizarBiblioteca();
  biblioteca.showModal();
  buscaExercicio.focus();
}

function escolherExercicio(item) {
  const ex = { ...criarExercicio(item.nome), guiaId: item.id, imagem: item.imagem };
  if (substituirLinha) ex.series = Array.from({ length: Number(substituirLinha.dataset.quantidade) }, criarSerie);
  const novo = adicionarCampo(ex);
  if (substituirLinha) {
    // A prescrição pertence à posição da ficha. A identidade e os registros pertencem ao movimento.
    const novaLinha = novo.closest(".exercicio-editor");
    for (const campo of novaLinha.querySelectorAll("[data-limite]")) {
      campo.value = substituirLinha.querySelector("[data-limite=" + campo.dataset.limite + "]").value;
    }
    substituirLinha.replaceWith(novaLinha);
  }
  avisoEditor.textContent = "";
  biblioteca.close();
  const linhaFinal = novo.closest(".exercicio-editor");
  abrirExercicio(linhaFinal);
  linhaFinal.scrollIntoView({ block: "nearest" });
  novo.focus({ preventScroll: true });
}

function atualizarBiblioteca() {
  const termo = normalizarNome(buscaExercicio.value);
  const filtrados = itensBiblioteca.filter(item =>
    (!filtroGrupo.value || item.grupo === filtroGrupo.value) &&
    (!filtroEquipamento.value || item.equipamento === filtroEquipamento.value) &&
    normalizarNome([item.nome, item.grupo, item.equipamento, ...(item.aliases || []),
      ...(item.secundarios || [])].join(" ")).includes(termo));
  const listaBiblioteca = document.querySelector("#exercicios-biblioteca");
  listaBiblioteca.replaceChildren(...filtrados.map(item => {
    const ex = { nome: item.nome, guiaId: item.id, grupo: item.grupo, imagem: item.imagem };
    const li = document.createElement("li");
    const botao = botaoAcao("Selecionar " + item.nome, "", () => escolherExercicio(item));
    botao.className = "linha-exercicio";
    const texto = document.createElement("span");
    texto.className = "texto-exercicio";
    const titulo = document.createElement("strong");
    titulo.textContent = item.nome;
    const legenda = document.createElement("small");
    legenda.textContent = [item.grupo, item.equipamento, botao.disabled ? "Na ficha" : ""].filter(Boolean).join(" · ");
    texto.append(titulo, legenda);
    botao.append(montarMiniatura(ex), texto, icone("plus"));
    const guia = botaoAcao("Ver guia de " + item.nome, "", () => abrirGuia(ex));
    guia.className = "botao-icone";
    guia.setAttribute("aria-haspopup", "dialog");
    guia.append(icone("image"));
    li.append(botao, guia);
    return li;
  }));
  listaBiblioteca.hidden = filtrados.length === 0;
  document.querySelector("#nenhum-exercicio").hidden = filtrados.length > 0;
}
buscaExercicio.addEventListener("input", atualizarBiblioteca);
filtroGrupo.addEventListener("change", atualizarBiblioteca);
filtroEquipamento.addEventListener("change", atualizarBiblioteca);
document.querySelector("#criar-personalizado").addEventListener("click", () => {
  formPersonalizado.reset();
  nomePersonalizado.setCustomValidity("");
  nomePersonalizado.value = buscaExercicio.value.trim();
  preencherOpcoes(document.querySelector("#grupo-personalizado"), "Selecione", guiasDeExercicio.map(item => item.grupo));
  preencherOpcoes(document.querySelector("#equipamento-personalizado"), "Selecione",
    [...guiasDeExercicio.map(item => item.equipamento), "Outros"]);
  modalPersonalizado.showModal();
  nomePersonalizado.focus();
});
document.querySelector("#cancelar-personalizado").addEventListener("click", () => modalPersonalizado.close());
nomePersonalizado.addEventListener("input", () => nomePersonalizado.setCustomValidity(""));
formPersonalizado.addEventListener("submit", evento => {
  evento.preventDefault();
  const nome = nomePersonalizado.value.trim();
  if (!nome || itensBiblioteca.some(item =>
    [item.nome, ...(item.aliases || [])].some(valor => normalizarNome(valor) === normalizarNome(nome)))) {
    nomePersonalizado.setCustomValidity(nome ? "Este exercício já está na biblioteca." : "Informe o nome do exercício.");
    nomePersonalizado.reportValidity();
    return;
  }
  const item = { id: "custom-" + novoId(), nome, grupo: document.querySelector("#grupo-personalizado").value,
    equipamento: document.querySelector("#equipamento-personalizado").value,
    unilateral: document.querySelector("#lado-personalizado").value === "unilateral", custom: true };
  novosPersonalizados.push(item);
  modalPersonalizado.close();
  escolherExercicio(item);
});

function usarFichaHoje(treino) {
  if (treino.avancar) treino = { ...treino, avancar: false };
  if (!salvar(treino, catalogo.preferencias, treino.id)) {
    irAte(avisoSave);
    return;
  }
  estado = treino;
  exercicios = estado.exercicios;
  selecionarAba(abas[0]);
  atualizarFicha();
  irAte(tituloFicha);
}

function duplicarFicha(treino) {
  const plano = planoDaFicha(treino);
  const copia = {
    id: novoId(), nome: plano.nome + " (cópia)", atual: null,
    exercicios: plano.exercicios.map(ex => ({
      ...ex, id: novoId(), series: Array.from({ length: ex.series.length }, criarSerie)
    }))
  };
  if (!salvar(copia)) {
    irAte(avisoSave);
    return;
  }
  atualizarCatalogo();
}

function excluirFicha(treino) {
  if (treino.atual || catalogo.treinos.length === 1 ||
      !window.confirm(`Excluir a ficha ${planoDaFicha(treino).nome}? O histórico desta ficha também será removido deste navegador.`)) return;
  const treinos = catalogo.treinos.filter(item => item.id !== treino.id);
  const treinoDiaId = treino.id === catalogo.treinoDiaId ? treinos[0].id : catalogo.treinoDiaId;
  const atualizado = { ...catalogo, treinoDiaId, treinos };
  if (!persistirCatalogo(atualizado)) {
    irAte(avisoSave);
    return;
  }
  atualizarFicha();
}

function atualizarCatalogo() {
  const hoje = diaDoCiclo(catalogo);
  const itens = catalogo.treinos.flatMap(t => {
    const plano = planoDaFicha(t);
    const li = document.createElement("li");
    li.className = "cartao";
    const texto = document.createElement("div");
    const nome = document.createElement("h2");
    nome.textContent = plano.nome;
    const legenda = document.createElement("p");
    legenda.className = "legenda-ficha";
    legenda.textContent = resumoDoPlano(plano);
    if (t.atual) legenda.append(" · Sessão em andamento");
    texto.append(nome, legenda);
    const editar = botaoAcao("Personalizar " + plano.nome, "", evento => abrirEditor(t, evento.currentTarget));
    editar.className = "botao-icone";
    editar.dataset.editarId = t.id;
    editar.setAttribute("aria-haspopup", "dialog");
    editar.append(icone("pencil"));
    const acoes = document.createElement("div");
    acoes.className = "acoes-ficha-catalogo";
    const duplicar = botaoAcao("Duplicar " + plano.nome, "Duplicar", () => duplicarFicha(t));
    const excluir = botaoAcao("Excluir " + plano.nome, "Excluir", () => excluirFicha(t));
    excluir.disabled = Boolean(t.atual) || catalogo.treinos.length === 1;
    if (t.atual) excluir.title = "Finalize a sessão antes de excluir a ficha.";
    else if (catalogo.treinos.length === 1) excluir.title = "Mantenha pelo menos uma ficha.";
    acoes.append(editar, duplicar, excluir);
    li.append(texto, acoes);
    if (!hoje.descanso && t.id === hoje.treino.id) {
      const selo = document.createElement("span");
      selo.className = "ficha-hoje";
      selo.append(icone("check"), "Treino do dia");
      li.append(selo);
    } else {
      li.append(botaoAcao("Usar " + plano.nome + " como treino do dia", "Usar hoje", () => usarFichaHoje(t)));
    }
    if (!t.etapa || !t.descansoApos) return [li];
    const descanso = document.createElement("li");
    descanso.className = "dia-descanso";
    descanso.append(icone("pause"), "Descanso");
    return [li, descanso];
  });
  document.querySelector("#fichas-disponiveis").replaceChildren(...itens);
}

let viradaCiclo;
let diaExibido;
function mostrarCiclo({ dias, indice, descanso, treino }) {
  clearTimeout(viradaCiclo);
  diaExibido = indice;
  const area = document.querySelector("#ciclo-treino");
  area.hidden = indice < 0;
  if (area.hidden) return;
  const meiaNoite = new Date().setHours(24, 0, 0, 0);
  viradaCiclo = setTimeout(conferirDia, meiaNoite - Date.now());
  const titulo = "Dia " + (indice + 1) + " de " + dias.length;
  document.querySelector("#dia-ciclo").textContent = titulo + (descanso ? " · Descanso" : " · Ciclo de treino");
  document.querySelector("#dias-ciclo").replaceChildren(...dias.map((dia, i) => {
    const item = document.createElement("li");
    if (dia) item.textContent = dia.etapa;
    else {
      item.className = "descanso";
      item.append(icone("pause"));
    }
    item.title = dia?.nome ?? "Descanso";
    item.setAttribute("aria-label", item.title);
    if (i === indice) item.setAttribute("aria-current", "step");
    return item;
  }));
  const nota = document.querySelector("#nota-ciclo");
  const duplas = treino.exercicios.some((ex, i) => parceiroDaDupla(treino.exercicios, i) > i);
  nota.hidden = !descanso && !duplas;
  nota.textContent = descanso ? "Amanhã · " + treino.nome :
    "Faça os dois exercícios de cada dupla em sequência. Descanse ao terminar a dupla.";
}

function atualizarFicha() {
  const hoje = diaDoCiclo(catalogo);
  estado = hoje.treino;
  exercicios = estado?.exercicios ?? [];
  botaoIniciar.disabled = !estado;
  document.querySelector("#sem-ficha").hidden = Boolean(estado) || leituraBloqueada;
  document.querySelector("#nova-ficha").disabled = leituraBloqueada;
  document.querySelector("#vazio-meus").hidden = Boolean(estado);
  for (const item of ficha.children) {
    if (item.id !== "sem-ficha") item.hidden = !estado;
  }
  if (!estado) {
    ritmoInicial.mostrar({ duracaoMs: 0, ativoMs: 0, descansoMs: 0, pausasMs: 0, ociosoMs: 0,
      seriesPrevistas: 0, tolerancia: toleranciaPadrao, toleranciaTotalMs: 0 });
    atualizarCatalogo();
    return;
  }
  mostrarCiclo(hoje);
  const plano = planoDaFicha(estado);
  ficha.querySelector(".nome-treino").textContent = plano.nome;
  document.querySelector("#contagem-ficha").textContent = resumoDoPlano(plano);
  document.querySelector("#aviso-proximo-plano").hidden = !estado.proximoPlano;
  document.querySelector(".sessao-ficha").textContent = estado.nome;
  const ultima = consultarHistorico({ treinos: [estado] }).ultimaSessao;
  ficha.querySelector(".link-historico").textContent = ultima ? "Último treino de " + ultima.nome : "Último treino";
  mostrarSessaoHistorica(ultima, estado);
  ritmoResumo.mostrar(ultima);
  ritmoResumo.expandir(false);
  if (leituraBloqueada) document.querySelector("#resumo-historico").textContent = "Histórico indisponível.";
  lista.replaceChildren(...plano.exercicios.map((ex, i) => linhaDeExercicio(ex, i + 1)));
  indiceAtual = Math.max(0, exercicios.findIndex(ex => ex.id === estado.atual));
  atualizarAcaoDaSessao();
  if (hoje.descanso && !estado.atual) botaoIniciar.textContent = "Antecipar treino de amanhã";
  if (!areaSessao.hidden) atualizarExercicio();
  atualizarCatalogo();
}


// A ordem só é aplicada à ficha quando o usuário salva o formulário.
function moverLinha(linha, destino) {
  const linhas = [...caixaNomes.children];
  const origem = linhas.indexOf(linha);
  if (destino < 0 || destino >= linhas.length || destino === origem) return;
  if (destino < origem) linhas[destino].before(linha);
  else linhas[destino].after(linha);
  atualizarEditor();
  linha.querySelector(".linha-editor").focus({ preventScroll: true });
}

// Acordeão do editor: um exercício aberto por vez. Recolhido vira linha
// compacta (arrastar, número, nome, resumo, menu); aberto mostra os campos.
function resumoEditor(linha) {
  const quantidade = Number(linha.dataset.quantidade) || 4;
  const minimo = linha.querySelector("[data-limite=min]")?.value;
  const maximo = linha.querySelector("[data-limite=max]")?.value;
  const reps = !minimo && !maximo ? "reps livres"
    : (maximo && maximo !== minimo ? minimo + "–" + maximo : minimo) + " reps";
  const dupla = linha.dataset.dupla ? "Dupla " + linha.dataset.dupla + " · " : "";
  return dupla + contagem(quantidade, "série", "séries") + " · " + reps;
}

function atualizarEditor() {
  [...caixaNomes.children].forEach((linha, i) => {
    const nome = linha.querySelector("input[data-id]").value.trim() || "Novo exercício";
    const aberta = linha.classList.contains("aberto");
    linha.querySelector(".numero-editor").textContent = String(i + 1).padStart(2, "0");
    linha.querySelector(".nome-editor").textContent = nome;
    linha.querySelector(".resumo-editor").textContent = aberta ? "editando agora" : resumoEditor(linha);
    linha.querySelector(".linha-editor").setAttribute("aria-label", (aberta ? "Recolher " : "Editar ") + nome);
    linha.querySelector(".menu-exercicio summary")?.setAttribute("aria-label", "Opções de " + nome);
  });
  const total = caixaNomes.children.length;
  document.querySelector("#contagem-editor").textContent = total ? total + " na ficha" : "";
}

function abrirExercicio(linha, abrir = true) {
  for (const outra of caixaNomes.children) {
    if (outra === linha) continue;
    outra.classList.remove("aberto");
    outra.querySelector(".corpo-editor").hidden = true;
    outra.querySelector(".linha-editor").setAttribute("aria-expanded", "false");
    const menu = outra.querySelector(".menu-exercicio");
    if (menu) menu.open = false;
  }
  linha.classList.toggle("aberto", abrir);
  linha.querySelector(".corpo-editor").hidden = !abrir;
  linha.querySelector(".linha-editor").setAttribute("aria-expanded", String(abrir));
  if (!abrir) {
    const menu = linha.querySelector(".menu-exercicio");
    if (menu) menu.open = false;
  }
  atualizarEditor();
}

function configurarArraste(alca, linha) {
  alca.addEventListener("pointerdown", e => {
    if (e.isPrimary && e.button === 0) alca.setPointerCapture(e.pointerId);
  });
  function alvo(e) {
    return document.elementFromPoint(e.clientX, e.clientY)?.closest(".exercicio-editor");
  }
  function limpar() { caixaNomes.querySelector(".destino-arraste")?.classList.remove("destino-arraste"); }
  alca.addEventListener("pointermove", e => {
    if (!alca.hasPointerCapture(e.pointerId)) return;
    const borda = editor.getBoundingClientRect();
    if (e.clientY < borda.top + 48) editor.scrollBy(0, -20);
    if (e.clientY > borda.bottom - 48) editor.scrollBy(0, 20);
    limpar();
    alvo(e)?.classList.add("destino-arraste");
  });
  alca.addEventListener("pointerup", e => {
    if (alca.hasPointerCapture(e.pointerId)) moverLinha(linha, [...caixaNomes.children].indexOf(alvo(e)));
  });
  alca.addEventListener("lostpointercapture", limpar);
}

function controlesPrescricao(linha, ex) {
  let quantidade = ex?.series.length || 4;
  const campos = document.createElement("div");
  campos.className = "prescricao-editor";
  const quant = document.createElement("div");
  quant.className = "quantidade-editor";
  const rotulo = document.createElement("span");
  rotulo.textContent = "Séries planejadas";
  const valor = document.createElement("output");
  valor.setAttribute("aria-label", "Quantidade de séries");
  const menos = botaoAcao("Remover série planejada", "−", () => mudar(-1));
  const mais = botaoAcao("Adicionar série planejada", "+", () => mudar(1));
  function mudar(delta) {
    quantidade = Math.max(1, quantidade + delta);
    valor.value = String(quantidade);
    linha.dataset.quantidade = valor.value;
    menos.disabled = quantidade === 1;
    if (linha.querySelector(".resumo-editor")) atualizarEditor();
  }
  mudar(0);
  quant.append(rotulo, menos, valor, mais);
  campos.append(quant);
  for (const [chave, titulo] of [["min", "Reps mínimas"], ["max", "Reps máximas"]]) {
    const label = document.createElement("label");
    const campo = document.createElement("input");
    campo.type = "number";
    campo.inputMode = "numeric";
    campo.min = "1";
    campo.step = "1";
    campo.dataset.limite = chave;
    campo.placeholder = chave === "min" ? "Livre" : "Igual à mínima";
    campo.value = ex?.repeticoes?.[chave] ?? "";
    campo.addEventListener("input", () => {
      for (const n of campos.querySelectorAll("input")) n.setCustomValidity("");
      atualizarEditor();
    });
    label.append(titulo, campo);
    campos.append(label);
  }
  return campos;
}

function adicionarCampo(ex) {
  const linha = document.createElement("div");
  linha.className = "exercicio-editor";
  const input = document.createElement("input");
  input.required = true;
  input.maxLength = 100;
  input.placeholder = "Nome do exercício";
  input.setAttribute("aria-label", "Nome do exercício");
  input.setAttribute("list", "nomes-guiados");
  input.dataset.id = ex?.id || "";
  input.value = ex?.nome || "";
  if (ex?.dupla) linha.dataset.dupla = ex.dupla;
  const mover = delta => moverLinha(linha, [...caixaNomes.children].indexOf(linha) + delta);
  // Cabeçalho do acordeão: no recolhido aparecem arrastar e o menu de opções;
  // no aberto, só número, nome e chevron (sem linha de controles).
  const cabecalho = document.createElement("div");
  cabecalho.className = "cabecalho-editor";
  const alca = document.createElement("span");
  alca.className = "alca-arraste";
  alca.append(icone("grip-vertical"));
  alca.title = "Arrastar para reordenar";
  alca.setAttribute("aria-hidden", "true");
  configurarArraste(alca, linha);
  const linhaBotao = document.createElement("button");
  linhaBotao.type = "button";
  linhaBotao.className = "linha-editor";
  linhaBotao.setAttribute("aria-expanded", "false");
  const numero = document.createElement("span");
  numero.className = "numero-editor";
  const texto = document.createElement("span");
  texto.className = "texto-editor";
  const nomeEditor = document.createElement("strong");
  nomeEditor.className = "nome-editor";
  const resumoEditorEl = document.createElement("small");
  resumoEditorEl.className = "resumo-editor";
  texto.append(nomeEditor, resumoEditorEl);
  const seta = icone("chevron-down");
  seta.classList.add("seta-editor");
  linhaBotao.append(numero, texto, seta);
  linhaBotao.addEventListener("click", () => abrirExercicio(linha, !linha.classList.contains("aberto")));
  const menu = document.createElement("details");
  menu.className = "menu-exercicio";
  const menuBotao = document.createElement("summary");
  menuBotao.className = "botao-icone";
  menuBotao.title = "Opções do exercício";
  menuBotao.append(icone("ellipsis"));
  const painelMenu = document.createElement("div");
  painelMenu.className = "painel-menu-exercicio";
  function itemMenu(rotulo, simbolo, acao, classe = "") {
    const botao = botaoAcao(rotulo, "", () => { menu.open = false; acao(); });
    botao.className = classe;
    botao.append(icone(simbolo), rotulo);
    return botao;
  }
  const substituir = itemMenu("Substituir exercício", "rotate-ccw", () => abrirBiblioteca(linha));
  substituir.setAttribute("aria-haspopup", "dialog");
  painelMenu.append(substituir,
    itemMenu("Subir exercício", "arrow-up", () => mover(-1)),
    itemMenu("Descer exercício", "arrow-down", () => mover(1)),
    itemMenu("Remover exercício", "trash-2", () => {
      if (caixaNomes.children.length === 1) {
        avisoEditor.textContent = "A ficha precisa de pelo menos um exercício.";
        return;
      }
      const vizinha = linha.nextElementSibling || linha.previousElementSibling;
      linha.remove();
      atualizarEditor();
      vizinha.querySelector(".linha-editor").focus();
    }, "remover-exercicio"));
  menu.append(menuBotao, painelMenu);
  menu.addEventListener("keydown", evento => {
    if (evento.key === "Escape" && menu.open) {
      menu.open = false;
      menuBotao.focus();
      evento.stopPropagation();
    }
  });
  cabecalho.append(alca, linhaBotao, menu);
  const corpo = document.createElement("div");
  corpo.className = "corpo-editor";
  corpo.hidden = true;
  const detalhes = document.createElement("details");
  const resumo = document.createElement("summary");
  resumo.textContent = "Ilustração";
  const visual = document.createElement("div");
  const rotulo = document.createElement("label");
  rotulo.textContent = "Usar uma imagem própria";
  const arquivo = document.createElement("input");
  arquivo.type = "file";
  arquivo.accept = "image/png,image/jpeg,image/webp";
  rotulo.append(arquivo);
  const seletorGuia = document.createElement("select");
  seletorGuia.append(new Option("Sem guia da biblioteca", ""));
  const idGuia = ex?.guiaId === undefined && ex ? guiaDoExercicio(ex)?.id : ex?.guiaId;
  for (const guia of guiasDeExercicio.filter(item => item.ilustracao)) {
    seletorGuia.append(new Option(guia.nome, guia.id));
  }
  function selecionarGuia(id, nome) {
    // Preserva também guias sem imagens e vínculos de versões anteriores.
    if (id && ![...seletorGuia.options].some(opcao => opcao.value === id)) {
      seletorGuia.append(new Option(nome, id));
    }
    seletorGuia.value = id || "";
  }
  selecionarGuia(idGuia, ex?.nome);
  const rotuloGuia = document.createElement("label");
  rotuloGuia.append("Guia do exercício", seletorGuia);
  let imagem = ex?.imagem;
  let nomeDaImagem = normalizarNome(input.value);
  function atualizarPrevia() {
    linha.dataset.guiaId = seletorGuia.value;
    const disponivel = Boolean(imagem || guiasPorId.get(seletorGuia.value)?.ilustracao);
    detalhes.hidden = !disponivel;
    if (!disponivel) detalhes.open = false;
    visual.replaceChildren(montarGuia({ nome: input.value, guiaId: seletorGuia.value, imagem }));
    if (imagem) linha.dataset.imagem = imagem;
    else delete linha.dataset.imagem;
    removerImagem.hidden = !imagem;
  }
  const removerImagem = botaoAcao("Remover imagem própria", "Remover imagem", () => {
    imagem = null;
    arquivo.value = "";
    delete arquivo.dataset.carregando;
    atualizarPrevia();
  });
  arquivo.addEventListener("change", async () => {
    const file = arquivo.files[0];
    if (!file) return;
    const nomeInicial = normalizarNome(input.value);
    const selecaoAtual = () => linha.isConnected && arquivo.files[0] === file &&
      nomeInicial === normalizarNome(input.value);
    arquivo.dataset.carregando = "true";
    const url = URL.createObjectURL(file);
    try {
      if (!["image/jpeg","image/png","image/webp"].includes(file.type)) throw Error();
      const img = new Image();
      img.src = url;
      await img.decode();
      if (!selecaoAtual()) return;
      const escala = Math.min(1, 720 / Math.max(img.width, img.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(img.width * escala));
      canvas.height = Math.max(1, Math.round(img.height * escala));
      canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
      imagem = canvas.toDataURL("image/webp", .78);
      nomeDaImagem = nomeInicial;
      avisoEditor.textContent = "";
      atualizarPrevia();
    } catch {
      if (selecaoAtual()) avisoEditor.textContent = "Escolha uma imagem PNG, JPEG ou WebP válida.";
    } finally {
      URL.revokeObjectURL(url);
      if (arquivo.files[0] === file) delete arquivo.dataset.carregando;
    }
  });
  seletorGuia.addEventListener("change", atualizarPrevia);
  input.addEventListener("input", () => {
    if (nomeDaImagem !== normalizarNome(input.value)) imagem = null;
    const reconhecido = guiasPorNome.get(normalizarNome(input.value));
    if (reconhecido) selecionarGuia(reconhecido.id, reconhecido.nome);
    atualizarPrevia();
    atualizarEditor();
  });
  detalhes.append(resumo, rotuloGuia, visual, rotulo, removerImagem);
  corpo.append(input, controlesPrescricao(linha, ex), detalhes);
  linha.append(cabecalho, corpo);
  caixaNomes.append(linha);
  atualizarPrevia();
  atualizarEditor();
  return input;
}

function abrirEditor(treino = null, origem = document.activeElement) {
  fichaEditada = treino;
  origemEditor = origem;
  novosPersonalizados = [];
  const plano = planoDaFicha(treino);
  editarNome.value = plano?.nome || "";
  document.querySelector("#titulo-editor").textContent = plano ? "Editar " + plano.nome : "Nova ficha";
  document.querySelector("#nota-editor").hidden = !treino?.atual;
  avisoEditor.textContent = "";
  caixaNomes.replaceChildren();
  if (plano) plano.exercicios.forEach(adicionarCampo);
  if (caixaNomes.firstElementChild) abrirExercicio(caixaNomes.firstElementChild);
  else atualizarEditor();
  editor.showModal();
  editarNome.focus();
}
document.querySelector("#criar-primeira").onclick = evento => abrirEditor(null, evento.currentTarget);
document.querySelector("#nova-ficha").addEventListener("click", evento => abrirEditor(null, evento.currentTarget));
document.querySelector("#editar-do-dia").addEventListener("click", evento => abrirEditor(estado, evento.currentTarget));
document.querySelector("#cancelar-edicao").addEventListener("click", () => editor.close());
document.querySelector("#fechar-editor").addEventListener("click", () => editor.close());
document.addEventListener("click", evento => {
  for (const menu of document.querySelectorAll(".menu-exercicio[open]")) {
    if (!menu.contains(evento.target)) menu.open = false;
  }
});
editor.addEventListener("close", () => {
  if (origemEditor?.isConnected) {
    origemEditor.focus();
    return;
  }
  const botoes = document.querySelectorAll("#fichas-disponiveis [data-editar-id]");
  const retorno = [...botoes].find(b => b.dataset.editarId === fichaEditada?.id);
  (retorno || document.querySelector("#nova-ficha")).focus();
});
adicionarExercicio.addEventListener("click", () => abrirBiblioteca());
const formFicha = document.querySelector("#form-ficha");
formFicha.addEventListener("invalid", evento => {
  const linha = evento.target.closest(".exercicio-editor");
  if (linha) abrirExercicio(linha);
  const grupo = evento.target.closest("details");
  if (grupo) grupo.open = true;
}, true);

formFicha.addEventListener("submit", evento => {
  evento.preventDefault();
  if (caixaNomes.querySelector("[data-carregando]")) {
    avisoEditor.textContent = "Aguarde o carregamento da imagem.";
    return;
  }
  const campos = [...caixaNomes.querySelectorAll("input[data-id]")];
  if (!campos.length) {
    avisoEditor.textContent = "Adicione pelo menos um exercício à ficha.";
    adicionarExercicio.focus();
    return;
  }
  for (const campo of [editarNome, ...campos]) {
    if (!campo.value.trim()) {
      campo.value = "";
      const linha = campo.closest(".exercicio-editor");
      if (linha) abrirExercicio(linha);
      campo.reportValidity();
      return;
    }
  }
  const planoAnterior = planoDaFicha(fichaEditada);
  const exerciciosEditados = [];
  for (const campo of campos) {
    const linha = campo.closest(".exercicio-editor");
    const minimo = linha.querySelector("[data-limite=min]");
    const maximo = linha.querySelector("[data-limite=max]");
    const repeticoes = !minimo.value && !maximo.value ? undefined : {
      min: minimo.valueAsNumber, max: maximo.value ? maximo.valueAsNumber : minimo.valueAsNumber
    };
    if (!repeticoesValidas(repeticoes)) {
      const incorreto = !minimo.value || !Number.isSafeInteger(minimo.valueAsNumber) ? minimo : maximo;
      incorreto.setCustomValidity("Informe repetições inteiras e uma máxima maior ou igual à mínima.");
      abrirExercicio(linha);
      incorreto.reportValidity();
      return;
    }
    const nome = campo.value.trim();
    const anterior = planoAnterior?.exercicios.find(ex => ex.id === campo.dataset.id);
    const ex = anterior || criarExercicio(nome);
    const quantidade = Number(linha.dataset.quantidade);
    const series = Array.from({ length: quantidade }, (_, i) =>
      !fichaEditada?.atual && ex.series[i] ? ex.series[i] : criarSerie());
    exerciciosEditados.push({ ...ex, nome, series, repeticoes,
      guiaId: linha.dataset.guiaId || null, imagem: linha.dataset.imagem });
  }
  // Um registro legado pode guardar campos preenchidos mesmo sem exercício atual.
  const removeDados = !fichaEditada?.atual && planoAnterior?.exercicios.some(ex => {
    const novo = exerciciosEditados.find(item => item.id === ex.id);
    return ex.series.slice(novo?.series.length || 0).some(s => s.carga || s.reps || s.concluida);
  });
  if (removeDados && !window.confirm("Remover os exercícios ou séries excluídos e seus registros?")) return;
  const plano = { nome: editarNome.value.trim(), exercicios: exerciciosEditados };
  let editada;
  if (!fichaEditada) editada = { id: novoId(), atual: null, ...plano };
  else if (fichaEditada.atual) editada = { ...fichaEditada, proximoPlano: plano };
  else editada = { ...fichaEditada, ...plano };
  const personalizados = novosPersonalizados.length
    ? [...(catalogo.personalizados || []), ...novosPersonalizados] : catalogo.personalizados;
  if (!salvar(editada, undefined, undefined, personalizados)) {
    avisoEditor.textContent = avisoSave.textContent;
    return;
  }
  const novaFicha = !fichaEditada;
  fichaEditada = editada;
  if (!estado || editada.id === estado.id) {
    estado = editada;
    exercicios = estado.exercicios;
    atualizarFicha();
  } else atualizarCatalogo();
  if (novaFicha && catalogo.treinos.length === 1) selecionarAba(abas[0]);
  if (novaFicha && catalogo.treinos.length > 1) {
    selecionarAba(abas[1]);
    origemEditor = null;
  }
  editor.close();
});

atualizarFicha();
if (leituraBloqueada) document.querySelector("#aviso-series").textContent = avisoSave.textContent;
function abrirPeloAtalho() {
  if (location.hash === "#criar" && !estado && !leituraBloqueada) {
    history.replaceState(history.state, "", location.pathname + location.search);
    abrirEditor(null, document.querySelector("#criar-primeira"));
    return;
  }
  if (location.hash !== "#iniciar") return;
  history.replaceState(history.state, "", location.pathname + location.search);
  selecionarAba(abas[0]);
  if (leituraBloqueada) irAte(avisoSave);
  else if (estado && !diaDoCiclo(catalogo).descanso) botaoIniciar.click();
}
window.addEventListener("hashchange", abrirPeloAtalho);
abrirPeloAtalho();

// Uma aba em segundo plano pode atravessar a meia-noite.
function conferirDia() {
  if (document.hidden || !areaSessao.hidden || editor.open || modalGuia.open) return;
  const dia = diaDoCiclo(catalogo);
  if (dia.treino !== estado || dia.indice !== diaExibido) atualizarFicha();
}
document.addEventListener("visibilitychange", conferirDia);
window.addEventListener("pageshow", conferirDia);
editor.addEventListener("close", conferirDia);
modalGuia.addEventListener("close", conferirDia);

// Um editor, um guia aberto ou uma sessão mantêm o próprio contexto. O salvamento
// detecta divergências nessas telas. A preparação em repouso pode reler o catálogo.
window.addEventListener("storage", evento => {
  if ((evento.key !== chaveFicha && evento.key !== null) || !areaSessao.hidden ||
      editor.open || modalGuia.open || !avisoSave.hidden) return;
  try {
    const bruto = localStorage.getItem(chaveFicha);
    if (bruto === ultimoSalvo) return;
    const recebido = lerCatalogo(bruto);
    catalogo = recebido ?? catalogoVazio();
    ultimoSalvo = bruto;
    atualizarFicha();
  } catch {
    leituraBloqueada = true;
    mostrarFalha("Não foi possível abrir os dados atualizados em outra aba. Recarregue após conferir o armazenamento.");
  }
});
