// A Home e a tela de treino consultam a mesma ficha neste navegador.
const chaveSessaoConta = "periodx.conta.v1";
const chaveImportado = "periodx.contaImportado.v1";
const chaveDonoLegado = "periodx.donoLegado.v2";

function usuarioLocal() {
  const id = JSON.parse(localStorage.getItem(chaveSessaoConta))?.user?.id;
  return id && id === localStorage.getItem(chaveImportado) ? id : null;
}

// Mantém os bytes originais. Uma conta já vinculada na v1 continua dona
// das chaves antigas mesmo depois de sair ou trocar de usuário.
function perfilLocal(id) {
  const dono = localStorage.getItem(chaveDonoLegado);
  const sufixo = id ? (id === dono ? "" : ":conta:" + id)
    : localStorage.getItem("periodx.visitante.v2") || (dono ? ":visitante" : "");
  return { id, ficha: "periodx.ficha.v1" + sufixo, nome: "periodx.nomePreferido" + sufixo };
}

function abrirPerfil() {
  if (typeof localStorage === "undefined") return { ficha: "periodx.ficha.v1", nome: "periodx.nomePreferido" };
  try {
    const antigo = localStorage.getItem(chaveImportado);
    if (antigo && !localStorage.getItem("periodx.perfis.v2") && !localStorage.getItem(chaveDonoLegado)) localStorage.setItem(chaveDonoLegado, antigo);
    return perfilLocal(usuarioLocal());
  } catch {
    // Não gravar sobre uma ficha de proprietário desconhecido.
    return { bloqueado: true, ficha: "periodx.indisponivel", nome: "periodx.indisponivel.nome" };
  }
}

const perfilAtual = abrirPerfil();
const chaveFicha = perfilAtual.ficha;
const chaveNomePreferido = perfilAtual.nome;
if (typeof window !== "undefined" && window.addEventListener) {
  const conferirPerfil = () => {
    if (!perfilAtual.bloqueado && perfilLocal(usuarioLocal()).ficha !== chaveFicha) window.location.reload();
  };
  window.addEventListener("storage", conferirPerfil);
  window.addEventListener("pageshow", conferirPerfil);
}

function criarSerie() {
  return { carga: "", reps: "", concluida: false };
}

function fichaDoModelo({ id, nome, movimentos, etapa, descansoApos }) {
  return {
    id, nome, etapa, descansoApos, atual: null,
    exercicios: movimentos.map(([guiaId, nomeExercicio, quantidade = 3, dupla]) => ({
      id: guiaId, guiaId, nome: nomeExercicio, dupla, series: Array.from({ length: quantidade }, criarSerie)
    }))
  };
}

function catalogoVazio() {
  return { treinoDiaId: null, treinos: [] };
}

// A sequência depende da última conclusão, sem pular treinos pelos dias de ausência.
function diaDoCiclo(catalogo, agora = new Date()) {
  const atual = catalogo.treinos.find(t => t.id === catalogo.treinoDiaId);
  if (!atual) return { dias: [], indice: -1, descanso: false, treino: null };
  const dias = catalogo.treinos.filter(t => t.etapa).flatMap(t => t.descansoApos ? [t, null] : [t]);
  let indice = dias.indexOf(atual);
  const fim = atual.historico?.at(-1)?.fim;
  if (indice >= 0 && atual.avancar && !atual.atual && fim) {
    const amanha = new Date(fim);
    amanha.setHours(24, 0, 0, 0);
    if (agora >= amanha) {
      indice = (indice + 1) % dias.length;
      amanha.setDate(amanha.getDate() + 1);
      if (!dias[indice] && agora >= amanha) indice = (indice + 1) % dias.length;
    }
  }
  const descanso = indice >= 0 && !dias[indice];
  const treino = descanso ? dias[(indice + 1) % dias.length] : dias[indice] ?? atual;
  return { dias, indice, descanso, treino };
}

function parceiroDaDupla(exercicios, indice) {
  const dupla = exercicios[indice].dupla;
  if (!dupla) return -1;
  if (exercicios[indice + 1]?.dupla === dupla) return indice + 1;
  if (exercicios[indice - 1]?.dupla === dupla) return indice - 1;
  return -1;
}

function planoDaFicha(ficha) {
  return ficha?.proximoPlano ?? ficha;
}

// Valida tudo que será consumido pelas telas antes de aceitar o armazenamento.
function textoValido(valor) {
  return typeof valor === "string" && valor.trim().length > 0;
}

function normalizarNome(nome) {
  return nome.normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toLowerCase().replace(/\s+/g, " ");
}

// O registro local só contém classificação. Mídias próprias continuam validadas na ficha.
function validarPersonalizados(itens) {
  if (itens === undefined) return;
  if (!Array.isArray(itens)) throw new Error("Biblioteca personalizada inválida");
  const ids = new Set();
  const nomes = new Set();
  const campos = new Set(["id", "nome", "grupo", "equipamento", "unilateral", "custom"]);
  for (const item of itens) {
    if (!item || item.custom !== true || typeof item.id !== "string" ||
        !/^custom-[a-zA-Z0-9-]+$/.test(item.id) || ids.has(item.id) ||
        typeof item.unilateral !== "boolean" || Object.keys(item).some(campo => !campos.has(campo)) ||
        [item.nome, item.grupo, item.equipamento].some(valor => !textoValido(valor) || valor.length > 100)) {
      throw new Error("Exercício personalizado inválido");
    }
    const nome = normalizarNome(item.nome);
    if (nomes.has(nome)) throw new Error("Nome personalizado repetido");
    nomes.add(nome);
    ids.add(item.id);
  }
  return ids;
}

function validarHistorico(historico) {
  if (historico === undefined) return;
  if (!Array.isArray(historico)) throw new Error("Histórico inválido");
  for (const sessao of historico) {
    if (!sessao || !textoValido(sessao.nome) ||
        (sessao.idSessao !== undefined && !/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(sessao.idSessao)) ||
        typeof sessao.fim !== "string" || !Number.isFinite(Date.parse(sessao.fim)) ||
        !Number.isFinite(sessao.volume) || sessao.volume < 0 ||
        (sessao.tolerancia !== undefined && !toleranciaValida(sessao.tolerancia)) ||
        [sessao.duracaoMs, sessao.ativoMs, sessao.descansoMs, sessao.pausasMs, sessao.ociosoMs,
          sessao.preparacaoMs, sessao.pausaManualMs, sessao.seriesPrevistas, sessao.toleranciaTotalMs].some(
          tempo => tempo !== undefined && !milissegundosValidos(tempo)) ||
        !Array.isArray(sessao.exercicios) || !sessao.exercicios.length) {
      throw new Error("Sessão inválida");
    }
    const ids = new Set();
    for (const ex of sessao.exercicios) {
      if (!ex || !textoValido(ex.id) || ids.has(ex.id) || !textoValido(ex.nome) ||
          !Array.isArray(ex.series) || !ex.series.length) throw new Error("Registro inválido");
      ids.add(ex.id);
      const numeros = new Set();
      for (const serie of ex.series) {
        if (!serie || !Number.isSafeInteger(serie.numero) || serie.numero < 1 ||
            numeros.has(serie.numero) || typeof serie.carga !== "string" ||
            !/^\d+([.,]\d+)?$/.test(serie.carga.trim()) ||
            !Number.isFinite(Number(serie.carga.replace(",", "."))) ||
            !Number.isSafeInteger(serie.reps) || serie.reps < 1) {
          throw new Error("Série histórica inválida");
        }
        numeros.add(serie.numero);
      }
    }
  }
}

// Uma edição durante o treino fica vinculada à próxima sessão da mesma ficha.
function aplicarPlanoAposSessao(fichaEncerrada) {
  const { proximoPlano, ...ficha } = fichaEncerrada;
  if (!proximoPlano) return fichaEncerrada;
  return { ...ficha, nome: proximoPlano.nome, exercicios: proximoPlano.exercicios };
}

function repeticoesValidas(faixa) {
  return faixa === undefined || (faixa && Number.isSafeInteger(faixa.min) && faixa.min > 0 &&
    Number.isSafeInteger(faixa.max) && faixa.max >= faixa.min);
}

function validarExercicios(dados) {
  const ids = new Set();
  if (!dados || !textoValido(dados.nome) ||
      !Array.isArray(dados.exercicios) || !dados.exercicios.length ||
      !dados.exercicios.every(ex => {
        if (!ex || !textoValido(ex.id) || ids.has(ex.id)) return false;
        if (ex.dupla !== undefined && (!Number.isSafeInteger(ex.dupla) || ex.dupla < 1)) return false;
        ids.add(ex.id);
        // Imagens próprias são somente dados locais de formatos raster.
        if (ex.imagem != null && (typeof ex.imagem !== "string" ||
            !/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(ex.imagem))) return false;
        return textoValido(ex.nome) && (ex.guiaId == null || textoValido(ex.guiaId)) &&
          repeticoesValidas(ex.repeticoes) && Array.isArray(ex.series) && ex.series.length > 0 &&
          ex.series.every(s => s && typeof s.carga === "string" &&
            typeof s.reps === "string" && typeof s.concluida === "boolean");
      })) throw new Error("Ficha inválida");
  return ids;
}

function validarFicha(dados) {
  const ids = validarExercicios(dados);
  if ((dados.etapa !== undefined && (!textoValido(dados.etapa) || dados.etapa.length > 8)) ||
      [dados.descansoApos, dados.avancar].some(v => v !== undefined && typeof v !== "boolean")) {
    throw new Error("Ciclo inválido");
  }
  if (dados.proximoPlano !== undefined) {
    if (dados.atual == null) throw new Error("Plano futuro sem sessão aberta");
    validarExercicios(dados.proximoPlano);
    if (dados.proximoPlano.exercicios.some(ex => ex.series.some(s => s.carga || s.reps || s.concluida))) {
      throw new Error("O plano futuro contém séries já preenchidas");
    }
  }
  if (dados.atual != null && !ids.has(dados.atual)) throw new Error("Exercício atual inválido");
  if (dados.cronometros !== undefined && (dados.atual == null ||
      !cronometrosValidos(dados.cronometros) || dados.cronometros.fase === "finalizada")) {
    throw new Error("Cronômetros inválidos");
  }
  validarHistorico(dados.historico);
  return dados;
}

function validarCatalogo(dados) {
  if (!dados || typeof dados !== "object" || Array.isArray(dados)) throw new Error("Catálogo inválido");
  if (dados.preferencias !== undefined && !validarPreferencias(dados.preferencias)) {
    throw new Error("Preferências de treino inválidas");
  }
  // Apenas a ausência da propriedade identifica o formato antigo.
  if (!Object.hasOwn(dados, "treinos")) {
    return { treinoDiaId: "costas", treinos: [{ ...validarFicha(dados), id: "costas" }] };
  }
  if (!Array.isArray(dados.treinos) || !dados.treinos.length) throw new Error("Catálogo vazio");
  const personalizados = validarPersonalizados(dados.personalizados);
  const ids = new Set();
  for (const treino of dados.treinos) {
    validarFicha(treino);
    for (const plano of [treino, treino.proximoPlano]) {
      if (plano?.exercicios.some(ex => ex.guiaId?.startsWith("custom-") && !personalizados?.has(ex.guiaId))) {
        throw new Error("Exercício personalizado ausente");
      }
    }
    if (!textoValido(treino.id) || ids.has(treino.id)) throw new Error("ID de ficha inválido");
    ids.add(treino.id);
  }
  if (!ids.has(dados.treinoDiaId)) throw new Error("Ficha do dia ausente");
  return dados;
}

function gravarCatalogo(dados) {
  if (perfilAtual.bloqueado || perfilLocal(usuarioLocal()).ficha !== chaveFicha) {
    throw new Error("Perfil alterado. Reabra a página.");
  }
  const versao = JSON.stringify(dados);
  lerCatalogo(versao);
  localStorage.setItem(chaveFicha, versao);
  return versao;
}

function lerCatalogo(salvo = localStorage.getItem(chaveFicha)) {
  return salvo === null ? null : validarCatalogo(JSON.parse(salvo));
}

function mostrarUltimaSessao(ficha) {
  mostrarSessaoHistorica(ficha?.historico?.at(-1), ficha);
}

function identificarSessao(sessao, indice) {
  const data = new Date(sessao.fim).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });
  return sessao.nome + " · #" + (indice + 1) + " · " + data;
}


// Seção "Volume do treino" ao finalizar (só onde a página tem o espaço).
function mostrarVolumeTreino(sessao, ficha) {
  const secao = document.querySelector("#volume-treino");
  if (!secao) return;
  const resumo = sessao && typeof resumoVolume === "function" ? resumoVolume(ficha, sessao) : null;
  secao.hidden = !resumo;
  secao.replaceChildren();
  if (!resumo) return;
  const kg = valor => valor.toLocaleString("pt-BR", { maximumFractionDigits: 1 }) + " kg";
  const el = (tag, classe, texto) => {
    const node = document.createElement(tag);
    if (classe) node.className = classe;
    if (texto != null) node.textContent = texto;
    return node;
  };
  const titulo = el("h2", "volume-titulo", "Volume do treino");
  titulo.id = "titulo-volume-treino";
  const total = el("article", "volume-total");
  total.append(el("small", null, "VOLUME TOTAL · HOJE"), el("strong", null, kg(resumo.total)));
  if (resumo.delta != null) {
    const sinal = resumo.delta > 0 ? "▲ +" : resumo.delta < 0 ? "▼ −" : "● ";
    const pct = resumo.percentual == null ? "" :
      " (" + (resumo.percentual > 0 ? "+" : "") +
      resumo.percentual.toLocaleString("pt-BR", { maximumFractionDigits: 1 }) + "%)";
    total.append(el("p", "volume-delta" + (resumo.delta < 0 ? " caiu" : ""),
      sinal + kg(Math.abs(resumo.delta)) + pct + " vs. último treino da ficha"));
    const previa = el("p", "volume-previa");
    previa.append(el("span", null, "Total no último treino"), el("b", null, kg(resumo.totalAnterior)));
    total.append(previa);
  } else {
    total.append(el("p", "volume-delta", "Primeiro treino registrado desta ficha."));
  }
  if (resumo.ultimas.length > 1) {
    const barras = el("div", "volume-barras");
    barras.setAttribute("aria-hidden", "true");
    const maior = Math.max(...resumo.ultimas.map(u => u.volume), 1);
    for (const item of resumo.ultimas) {
      const coluna = el("span", item.atual ? "atual" : null);
      coluna.style.height = Math.max(8, item.volume / maior * 100) + "%";
      coluna.title = kg(item.volume);
      barras.append(coluna);
    }
    total.append(barras);
  }
  const grade = el("div", "volume-grade");
  for (const ex of resumo.exercicios) {
    const card = el("article", "volume-card");
    const barra = el("span", "volume-barra");
    barra.setAttribute("aria-hidden", "true");
    const preenchimento = el("i");
    preenchimento.style.width = Math.round(ex.proporcao * 100) + "%";
    barra.append(preenchimento);
    card.append(el("h3", null, ex.nome), el("strong", null, kg(ex.volume)),
      el("small", null, ex.series + (ex.series === 1 ? " série" : " séries")), barra);
    grade.append(card);
  }
  secao.append(titulo, total, grade);
  if (typeof dadosCard === "function") {
    const dados = dadosCard(sessao, resumo);
    const acoes = el("div", "card-acoes");
    const compartilhar = el("button", "card-botao principal", "Compartilhar card");
    compartilhar.type = "button";
    const copiar = el("button", "card-botao", "Copiar PNG sem fundo");
    copiar.type = "button";
    const status = el("p", "card-status");
    status.setAttribute("role", "status");
    const agir = async (botao, acao, mensagens) => {
      botao.disabled = true;
      status.textContent = "";
      try {
        status.textContent = mensagens[await acao(dados)] ?? "";
      } catch (erro) {
        if (erro?.name !== "AbortError") {
          status.textContent = "Não deu para gerar o card agora. Tente de novo.";
        }
      } finally {
        botao.disabled = false;
      }
    };
    compartilhar.addEventListener("click", () => agir(compartilhar, compartilharCard,
      { baixado: "Card baixado em PNG." }));
    copiar.addEventListener("click", () => agir(copiar, copiarCardSemFundo,
      { copiado: "PNG copiado. Agora cole por cima da foto no stories.",
        baixado: "PNG sem fundo baixado." }));
    const passos = el("ol", "card-passos");
    for (const passo of ["Toque em Copiar PNG sem fundo",
      "Abra o stories e escolha a foto do treino",
      "Toque em Colar — o card entra por cima da foto"]) {
      passos.append(el("li", null, passo));
    }
    acoes.append(compartilhar, copiar, status, passos);
    secao.append(acoes);
  }
  secao.append(el("p", "volume-nota",
    "Volume = carga × repetições das séries concluídas. Gasto estimado por MET 6 × 80 kg de referência × tempo em esforço e descanso."));
}

function mostrarSessaoHistorica(sessao, ficha) {
  const detalhes = document.querySelector("#detalhes-historico");
  const resumo = document.querySelector("#resumo-historico");
  const lista = detalhes.querySelector("ul");
  detalhes.hidden = !sessao;
  mostrarVolumeTreino(sessao, ficha);
  lista.replaceChildren();
  if (!sessao) {
    resumo.textContent = "Nenhum treino finalizado neste navegador.";
    return;
  }
  const data = identificarSessao(sessao, ficha.historico.indexOf(sessao));
  const quantidade = sessao.exercicios.reduce((total, ex) => total + ex.series.length, 0);
  const partes = [data, `${quantidade} ${quantidade === 1 ? "série" : "séries"}`,
    `${sessao.volume.toLocaleString("pt-BR")} kg`];
  for (const [rotulo, tempo] of [["Duração", sessao.duracaoMs], ["Em atividade", sessao.ativoMs], ["Descanso", sessao.descansoMs], ["Pausas cobertas", sessao.pausasMs], ["Tempo ocioso", sessao.ociosoMs]]) {
    if (tempo !== undefined) partes.push(`${rotulo} ${formatarTempo(Math.floor(tempo / 1000))}`);
  }
  if (sessao.preparacaoMs != null) partes.push("Preparação " + formatarTempo(Math.floor(sessao.preparacaoMs / 1000)));
  if (sessao.pausaManualMs != null) partes.push("Pausa manual " + formatarTempo(Math.floor(sessao.pausaManualMs / 1000)));
  resumo.textContent = partes.join(" · ");
  preencherComparacoes(lista, ficha, sessao);
}

function preencherComparacoes(lista, ficha, sessao) {
  lista.replaceChildren();
  const ocorrencias = new Map();
  for (const ex of sessao.exercicios) {
    const item = document.createElement("li");
    const titulo = document.createElement("strong");
    const ordem = (ocorrencias.get(ex.nome) ?? 0) + 1;
    ocorrencias.set(ex.nome, ordem);
    titulo.textContent = ex.nome + (ordem > 1 ? " · ocorrência " + ordem : "");
    item.append(titulo);
    const referencia = referenciaExercicio(ficha, ex, sessao);
    const origem = document.createElement("span");
    origem.textContent = referencia
      ? "Anterior · " + identificarSessao(referencia.sessao, referencia.indice)
      : "Primeiro registro deste exercício na ficha.";
    item.append(origem);
    for (const serie of [...ex.series].sort((a, b) => a.numero - b.numero)) {
      const atual = document.createElement("b");
      atual.textContent = "S" + serie.numero + " · " + descreverSerie(serie);
      item.append(atual);
      if (!referencia) continue;
      const anterior = serieEquivalente(referencia, serie.numero);
      const resultado = document.createElement("span");
      resultado.textContent = anterior
        ? "Antes " + descreverSerie(anterior) + " · " + compararSeries(anterior, serie)
        : "Sem registro anterior para esta série.";
      item.append(resultado);
    }
    lista.append(item);
  }
}
