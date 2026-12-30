// Conta opcional e sincronização (Supabase Auth + Postgres via REST).
// Sem conta, o app funciona como sempre: tudo local em periodx.ficha.v1.
// Com conta: grava local primeiro, fila de envio sobe quando houver rede,
// sessão em andamento só sincroniza ao finalizar. Imagem própria fica local.

const chaveSessaoConta = "periodx.conta.v1";
const chaveFilaEnvio = "periodx.fila.v1";
const chaveImportado = "periodx.contaImportado.v1";
// Recusar a junção inicial não desliga a sincronização: guarda desde quando
// esta conta está logada neste aparelho; treinos finalizados depois disso
// sobem normalmente, os antigos só sobem se a pessoa juntar depois.
const chaveSyncDesde = "periodx.contaSyncDesde.v1";

// ---------- lógica pura (testável sem navegador) ----------

// UUID determinístico a partir de uma chave estável: importar o mesmo
// aparelho duas vezes gera os mesmos IDs, então nada duplica no servidor.
function uuidDeterministico(chave) {
  let h1 = 0xdeadbeef, h2 = 0x41c6ce57, h3 = 0x9e3779b9, h4 = 0x85ebca6b;
  for (let i = 0; i < chave.length; i++) {
    const c = chave.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 2654435761);
    h2 = Math.imul(h2 ^ c, 1597334677);
    h3 = Math.imul(h3 ^ c, 3266489917);
    h4 = Math.imul(h4 ^ c, 668265263);
  }
  const hex = [h1, h2, h3, h4].map(h => (h >>> 0).toString(16).padStart(8, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-a${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

function exerciciosSemImagem(exercicios) {
  return (exercicios ?? []).map(({ imagem, ...resto }) => resto);
}

// Catálogo local -> linhas das tabelas, já com IDs estáveis por usuário.
function linhasDoCatalogo(catalogo, userId, agoraIso = new Date().toISOString()) {
  const fichas = [], sessoes = [], personalizados = [];
  (catalogo?.treinos ?? []).forEach((ficha, ordem) => {
    const plano = ficha.proximoPlano ?? ficha;
    const fichaId = uuidDeterministico(`ficha:${userId}:${ficha.id}`);
    fichas.push({
      id: fichaId, user_id: userId, id_local: ficha.id, nome: plano.nome,
      etapa: ficha.etapa ?? null, descanso_apos: !!ficha.descansoApos, ordem,
      exercicios: exerciciosSemImagem(plano.exercicios), atualizado_em: agoraIso, excluido_em: null
    });
    for (const sessao of ficha.historico ?? []) {
      sessoes.push({
        id: uuidDeterministico(`sessao:${userId}:${ficha.id}:${sessao.fim}:${sessao.nome}`),
        user_id: userId, ficha_id: fichaId, id_local_ficha: ficha.id,
        nome: sessao.nome, fim: sessao.fim, volume: sessao.volume,
        tempos: {
          duracaoMs: sessao.duracaoMs, ativoMs: sessao.ativoMs, descansoMs: sessao.descansoMs,
          pausasMs: sessao.pausasMs, ociosoMs: sessao.ociosoMs, preparacaoMs: sessao.preparacaoMs,
          pausaManualMs: sessao.pausaManualMs, seriesPrevistas: sessao.seriesPrevistas,
          tolerancia: sessao.tolerancia, toleranciaTotalMs: sessao.toleranciaTotalMs
        },
        exercicios: sessao.exercicios
      });
    }
  });
  for (const item of catalogo?.personalizados ?? []) {
    personalizados.push({
      id: uuidDeterministico(`personalizado:${userId}:${item.id}`),
      user_id: userId, id_local: item.id, nome: item.nome, grupo: item.grupo,
      equipamento: item.equipamento, unilateral: !!item.unilateral,
      atualizado_em: agoraIso, excluido_em: null
    });
  }
  const preferencias = {
    user_id: userId, dados: catalogo?.preferencias ?? {},
    treino_dia_id: catalogo?.treinoDiaId ?? null, atualizado_em: agoraIso
  };
  return { preferencias, fichas, sessoes, personalizados };
}

function resumoLocal(catalogo) {
  const treinos = catalogo?.treinos ?? [];
  return {
    fichas: treinos.length,
    sessoes: treinos.reduce((total, f) => total + (f.historico?.length ?? 0), 0)
  };
}

// Aceites do cadastro: os três são obrigatórios para criar conta.
const versaoDocumentos = "2026-12-24";
function aceitesCompletos(aceites) {
  return !!(aceites?.termos && aceites?.maioridade && aceites?.privacidade);
}
function metadadosAceite(agoraIso = new Date().toISOString()) {
  return {
    termos_aceitos_em: agoraIso,
    maioridade_confirmada: true,
    privacidade_aceita_em: agoraIso,
    documentos_versao: versaoDocumentos
  };
}

// Turnstile: o Supabase Auth lê o token em gotrue_meta_security.captcha_token
// (signup, login por senha e recuperação). Sem token, corpo vai como antes.
function comCaptcha(corpo, token) {
  return token ? { ...corpo, gotrue_meta_security: { captcha_token: token } } : corpo;
}

// Fila de envio: um item por registro; enfileirar de novo substitui o anterior.
function enfileirar(fila, item) {
  const chave = item.tabela + ":" + (item.linha.id ?? item.linha.user_id);
  return [...fila.filter(i => i.chave !== chave), { ...item, chave }];
}

function itensDaSincronizacao(linhas) {
  return [
    { tabela: "preferencias", linha: linhas.preferencias },
    ...linhas.fichas.map(linha => ({ tabela: "fichas", linha })),
    ...linhas.personalizados.map(linha => ({ tabela: "personalizados", linha })),
    ...linhas.sessoes.map(linha => ({ tabela: "sessoes", linha }))
  ];
}

// Sem a junção inicial: sobem fichas/personalizados (estrutura, idempotente)
// e só as sessões finalizadas depois do login neste aparelho.
function itensSincronizacaoParcial(linhas, desdeIso) {
  const desde = Date.parse(desdeIso ?? "");
  return [
    ...linhas.fichas.map(linha => ({ tabela: "fichas", linha })),
    ...linhas.personalizados.map(linha => ({ tabela: "personalizados", linha })),
    ...linhas.sessoes
      .filter(linha => Number.isFinite(desde) && Date.parse(linha.fim) > desde)
      .map(linha => ({ tabela: "sessoes", linha }))
  ];
}

function rotuloEstadoSync(estado, pendentes = 0) {
  if (estado === "parcial") return pendentes
    ? `Treinos novos sincronizam; ${pendentes} item(ns) aguardando envio. Os antigos deste aparelho ainda não foram juntados — toque em Sincronizar agora para juntar.`
    : "Treinos novos sincronizam. Os antigos deste aparelho ainda não foram juntados — toque em Sincronizar agora para juntar.";
  const rotulos = {
    local: "Sem conta: seus dados estão só neste aparelho.",
    sincronizando: "Sincronizando com a sua conta…",
    sincronizado: "Sincronização ativa — seu histórico fica salvo na conta.",
    aguardando: "Aguardando conexão — seus dados estão salvos neste aparelho.",
    erro: "Erro ao sincronizar — seus dados estão salvos neste aparelho."
  };
  return rotulos[estado] ?? rotulos.local;
}

// Junta o que veio do servidor no catálogo local sem apagar nada local:
// fichas novas entram, sessões novas entram no histórico da ficha certa.
function mesclarRemoto(catalogo, remoto) {
  const base = catalogo ?? { treinoDiaId: null, treinos: [] };
  const treinos = [...(base.treinos ?? [])];
  const porIdLocal = new Map(treinos.map(f => [f.id, f]));
  for (const linha of remoto.fichas ?? []) {
    if (linha.excluido_em || porIdLocal.has(linha.id_local)) continue;
    const ficha = {
      id: linha.id_local, nome: linha.nome, etapa: linha.etapa ?? undefined,
      descansoApos: !!linha.descanso_apos, atual: null,
      exercicios: linha.exercicios ?? [], historico: []
    };
    treinos.push(ficha);
    porIdLocal.set(ficha.id, ficha);
  }
  let sessoesNovas = 0;
  for (const linha of remoto.sessoes ?? []) {
    const ficha = porIdLocal.get(linha.id_local_ficha);
    if (!ficha) continue;
    ficha.historico = ficha.historico ?? [];
    if (ficha.historico.some(s => s.fim === linha.fim && s.nome === linha.nome)) continue;
    ficha.historico.push({
      nome: linha.nome, fim: linha.fim, volume: Number(linha.volume) || 0,
      ...Object.fromEntries(Object.entries(linha.tempos ?? {}).filter(([, v]) => v !== undefined && v !== null)),
      exercicios: linha.exercicios ?? []
    });
    ficha.historico.sort((a, b) => Date.parse(a.fim) - Date.parse(b.fim));
    sessoesNovas++;
  }
  const personalizados = [...(base.personalizados ?? [])];
  for (const linha of remoto.personalizados ?? []) {
    if (linha.excluido_em || personalizados.some(p => p.id === linha.id_local)) continue;
    personalizados.push({
      id: linha.id_local, nome: linha.nome, grupo: linha.grupo,
      equipamento: linha.equipamento, unilateral: !!linha.unilateral, custom: true
    });
  }
  const preferencias = { ...(remoto.preferencias?.dados ?? {}), ...(base.preferencias ?? {}) };
  if (!preferencias.nomePreferido && remoto.preferencias?.dados?.nomePreferido) {
    preferencias.nomePreferido = remoto.preferencias.dados.nomePreferido;
  }
  if (!preferencias.tema && ["claro", "escuro"].includes(remoto.preferencias?.dados?.tema)) {
    preferencias.tema = remoto.preferencias.dados.tema;
  }
  return {
    catalogo: {
      ...base,
      treinoDiaId: base.treinoDiaId ?? remoto.preferencias?.treino_dia_id ?? treinos[0]?.id ?? null,
      treinos, personalizados,
      ...(Object.keys(preferencias).length ? { preferencias } : {})
    },
    sessoesNovas
  };
}

// ---------- navegador: sessão, rede e telas ----------

function contaConfigurada() {
  return typeof PERIODX_SUPABASE !== "undefined" && !!PERIODX_SUPABASE.url && !!PERIODX_SUPABASE.chavePublica;
}

function lerSessaoConta() {
  try { return JSON.parse(localStorage.getItem(chaveSessaoConta)); } catch { return null; }
}

function salvarSessaoConta(sessao) {
  if (sessao) localStorage.setItem(chaveSessaoConta, JSON.stringify(sessao));
  else localStorage.removeItem(chaveSessaoConta);
}

// Erro do Supabase -> motivo em português simples, sem detalhe técnico.
function mensagemErroConta(erro, modo) {
  const texto = String(erro?.message ?? "").toLowerCase();
  const codigo = String(erro?.codigo ?? "").toLowerCase();
  if (codigo === "weak_password" || /password.*(at least|short|characters|weak)/.test(texto))
    return "A senha precisa ter pelo menos 8 caracteres.";
  if (codigo === "user_already_exists" || codigo === "email_exists" || /already registered|already exists/.test(texto))
    return "Já existe uma conta com esse e-mail. Tente entrar.";
  if (codigo === "email_not_confirmed" || /email not confirmed/.test(texto))
    return "Confirme sua conta pelo e-mail que enviamos e depois entre aqui.";
  if (codigo === "invalid_credentials" || /invalid login credentials/.test(texto))
    return "E-mail ou senha não conferem.";
  if (/invalid.*email|email.*invalid|unable to validate email/.test(texto))
    return "Confira o e-mail digitado e tente de novo.";
  if (erro?.status === 429 || codigo.includes("rate_limit") || /rate limit|too many/.test(texto))
    return "Muitas tentativas seguidas. Aguarde um pouco e tente de novo.";
  if (/captcha/.test(texto))
    return "A verificação de segurança não passou. Tente de novo.";
  if (erro?.status === 400 && modo !== "criar")
    return "E-mail ou senha não conferem, ou a conta ainda não foi confirmada pelo e-mail.";
  if (!erro?.status)
    return "Sem conexão agora. Seus dados seguem salvos neste aparelho.";
  return "Não deu para conectar agora. Seus dados seguem salvos neste aparelho.";
}

async function chamarSupabase(caminho, { metodo = "GET", corpo, token, prefer } = {}) {
  const resposta = await fetch(PERIODX_SUPABASE.url.replace(/\/$/, "") + caminho, {
    method: metodo,
    headers: {
      apikey: PERIODX_SUPABASE.chavePublica,
      Authorization: "Bearer " + (token ?? PERIODX_SUPABASE.chavePublica),
      "Content-Type": "application/json",
      ...(prefer ? { Prefer: prefer } : {})
    },
    ...(corpo !== undefined ? { body: JSON.stringify(corpo) } : {})
  });
  const texto = await resposta.text();
  const dados = texto ? JSON.parse(texto) : null;
  if (!resposta.ok) {
    const erro = new Error(dados?.msg ?? dados?.message ?? dados?.error_description ?? "Erro " + resposta.status);
    erro.status = resposta.status;
    erro.codigo = dados?.error_code ?? dados?.code ?? "";
    throw erro;
  }
  return dados;
}

async function sessaoValida() {
  const sessao = lerSessaoConta();
  if (!sessao?.access_token) return null;
  if (sessao.expires_at && sessao.expires_at * 1000 > Date.now() + 60_000) return sessao;
  try {
    const nova = await chamarSupabase("/auth/v1/token?grant_type=refresh_token", {
      metodo: "POST", corpo: { refresh_token: sessao.refresh_token }
    });
    salvarSessaoConta(nova);
    return nova;
  } catch {
    salvarSessaoConta(null);
    return null;
  }
}

function lerFila() {
  try { return JSON.parse(localStorage.getItem(chaveFilaEnvio)) ?? []; } catch { return []; }
}

function salvarFila(fila) {
  localStorage.setItem(chaveFilaEnvio, JSON.stringify(fila));
}

let estadoSync = "local"; // local | sincronizando | sincronizado | parcial | aguardando | erro
function mostrarEstadoSync() {
  const texto = rotuloEstadoSync(estadoSync, lerFila().length);
  for (const el of document.querySelectorAll("[data-estado-sync]")) el.textContent = texto;
}

function lerSyncDesde(userId) {
  try {
    const salvo = JSON.parse(localStorage.getItem(chaveSyncDesde));
    return salvo?.userId === userId ? salvo.desde : null;
  } catch { return null; }
}

function marcarSyncDesde(userId, desdeIso = new Date().toISOString()) {
  if (!lerSyncDesde(userId)) {
    localStorage.setItem(chaveSyncDesde, JSON.stringify({ userId, desde: desdeIso }));
  }
  return lerSyncDesde(userId);
}

async function enviarFila() {
  if (!contaConfigurada()) return;
  const sessao = await sessaoValida();
  if (!sessao) { estadoSync = "local"; mostrarEstadoSync(); return; }
  let fila = lerFila();
  if (!fila.length) {
    if (estadoSync !== "parcial") estadoSync = "sincronizado";
    mostrarEstadoSync();
    return 0;
  }
  estadoSync = "aguardando"; mostrarEstadoSync();
  const restantes = [];
  for (const item of fila) {
    try {
      const conflito = item.tabela === "preferencias" ? "user_id" : "id";
      await chamarSupabase(`/rest/v1/${item.tabela}?on_conflict=${conflito}`, {
        metodo: "POST", token: sessao.access_token, corpo: [item.linha],
        // Sessão é imutável: se já existe, ignora em vez de reescrever.
        prefer: item.tabela === "sessoes"
          ? "resolution=ignore-duplicates,return=minimal"
          : "resolution=merge-duplicates,return=minimal"
      });
    } catch (erro) {
      restantes.push(item);
      estadoSync = erro.status ? "erro" : "aguardando";
    }
  }
  salvarFila(restantes);
  if (!restantes.length && estadoSync !== "parcial") estadoSync = "sincronizado";
  mostrarEstadoSync();
  return restantes.length;
}

// Sincroniza nos dois sentidos ao abrir (e ao voltar a rede/aba):
// - junção inicial feita: baixa e mescla o remoto, depois sobe o catálogo;
// - junção recusada/pendente: sobe só treinos novos (desde o login),
//   sem baixar nem apagar nada; o botão Sincronizar agora junta tudo.
let sincronizando = null;
function sincronizarAgora() {
  if (sincronizando) return sincronizando;
  sincronizando = sincronizarDeVerdade().finally(() => { sincronizando = null; });
  return sincronizando;
}

async function sincronizarDeVerdade() {
  if (!contaConfigurada()) return;
  const sessao = await sessaoValida();
  if (!sessao) { estadoSync = "local"; mostrarEstadoSync(); return; }
  const juntado = localStorage.getItem(chaveImportado) === sessao.user.id;
  estadoSync = "sincronizando"; mostrarEstadoSync();
  if (juntado) {
    try {
      await baixarEMesclar(sessao);
    } catch (erro) {
      estadoSync = erro.status ? "erro" : "aguardando";
      mostrarEstadoSync();
      return;
    }
  }
  let catalogo = null;
  try { catalogo = lerCatalogo(); } catch { /* catálogo inválido não sobe */ }
  if (catalogo) {
    const linhas = linhasDoCatalogo(catalogo, sessao.user.id);
    const itens = juntado
      ? itensDaSincronizacao(linhas)
      : itensSincronizacaoParcial(linhas, marcarSyncDesde(sessao.user.id));
    let fila = lerFila();
    for (const item of itens) fila = enfileirar(fila, item);
    salvarFila(fila);
  }
  if (!juntado) estadoSync = "parcial";
  await enviarFila();
  if (!juntado && estadoSync !== "erro") estadoSync = "parcial";
  mostrarEstadoSync();
}

async function buscarRemoto(sessao) {
  const token = sessao.access_token;
  const [preferencias, fichas, sessoes, personalizados] = await Promise.all([
    chamarSupabase("/rest/v1/preferencias?select=*", { token }),
    chamarSupabase("/rest/v1/fichas?select=*&order=ordem", { token }),
    chamarSupabase("/rest/v1/sessoes?select=*&order=fim", { token }),
    chamarSupabase("/rest/v1/personalizados?select=*", { token })
  ]);
  return { preferencias: preferencias[0] ?? null, fichas, sessoes, personalizados };
}

async function baixarEMesclar(sessao) {
  const remoto = await buscarRemoto(sessao);
  let catalogo = null;
  try { catalogo = lerCatalogo(); } catch { /* segue sem local */ }
  const { catalogo: mesclado, sessoesNovas } = mesclarRemoto(catalogo, remoto);
  const mudou = sessoesNovas > 0 || mesclado.treinos.length !== (catalogo?.treinos?.length ?? 0);
  if (mesclado.treinos.length) {
    localStorage.setItem(chaveFicha, JSON.stringify(validarCatalogo(mesclado)));
    if (mesclado.preferencias?.nomePreferido) {
      localStorage.setItem("periodx.nomePreferido", mesclado.preferencias.nomePreferido);
    }
    if (["claro", "escuro"].includes(mesclado.preferencias?.tema)) {
      localStorage.setItem("periodx.tema", mesclado.preferencias.tema);
      if (typeof aplicarTema === "function") aplicarTema(mesclado.preferencias.tema);
    }
  }
  if (mudou) window.dispatchEvent(new Event("periodx:catalogo-restaurado"));
  return mesclado;
}

async function importarEDevolver(sessao) {
  await baixarEMesclar(sessao);
  localStorage.setItem(chaveImportado, sessao.user.id);
  localStorage.removeItem(chaveSyncDesde);
  await sincronizarAgora();
}

if (typeof document !== "undefined") {
  document.addEventListener("DOMContentLoaded", () => {
    mostrarEstadoSync();
    sincronizarAgora().catch(() => {});
    window.addEventListener("online", () => sincronizarAgora().catch(() => {}));
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible") sincronizarAgora().catch(() => {});
    });
    montarTelaConta();
  });
}

function montarTelaConta() {
  const area = document.querySelector("#area-conta");
  const tela = document.querySelector("#tela-conta");
  if (!area || !tela) return;
  const aviso = area.querySelector("#aviso-conta");
  const avisoTela = tela.querySelector("#aviso-tela-conta");
  const formulario = tela.querySelector("#form-conta");
  const deslogada = area.querySelector("#conta-deslogada");
  const logada = area.querySelector("#conta-logada");
  const emailLogado = area.querySelector("#conta-email");
  const titulo = tela.querySelector("#conta-titulo");
  const subtitulo = tela.querySelector("#conta-subtitulo");
  const abaEntrar = tela.querySelector("#aba-entrar");
  const abaCriar = tela.querySelector("#aba-criar");
  const aceites = tela.querySelector("#conta-aceites");
  const enviar = tela.querySelector("#conta-enviar");
  const avisoAceites = tela.querySelector("#conta-aviso-aceites");
  const recuperarLinha = tela.querySelector("#conta-recuperar-linha");
  const senhaCampo = tela.querySelector("#conta-senha");
  const caixaTurnstile = tela.querySelector("#conta-turnstile");
  let modo = "entrar";
  // Cloudflare Turnstile: só existe com site key preenchida em conta-config.js.
  const siteKeyTurnstile = typeof PERIODX_SUPABASE !== "undefined"
    ? (PERIODX_SUPABASE.turnstileSiteKey ?? "").trim() : "";
  let tokenTurnstile = "";
  let widgetTurnstile = null;

  function resetarTurnstile() {
    tokenTurnstile = "";
    if (widgetTurnstile !== null && window.turnstile) window.turnstile.reset(widgetTurnstile);
  }

  function montarTurnstile() {
    if (!siteKeyTurnstile || widgetTurnstile !== null) return;
    caixaTurnstile.hidden = false;
    const renderizar = () => {
      if (widgetTurnstile !== null || !window.turnstile) return;
      widgetTurnstile = window.turnstile.render(caixaTurnstile, {
        sitekey: siteKeyTurnstile,
        theme: document.documentElement.dataset.tema === "claro" ? "light" : "dark",
        language: "pt-BR",
        callback: token => { tokenTurnstile = token; },
        "expired-callback": () => { tokenTurnstile = ""; },
        "error-callback": () => { tokenTurnstile = ""; }
      });
    };
    if (window.turnstile) { renderizar(); return; }
    const script = document.createElement("script");
    script.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
    script.async = true;
    script.onload = renderizar;
    document.head.append(script);
  }

  // Sem site key: segue como antes. Com site key: exige token fresco.
  function exigirTurnstile() {
    if (!siteKeyTurnstile) return true;
    if (tokenTurnstile) return true;
    avisoTela.textContent = "Confirme a verificação para continuar.";
    return false;
  }

  function lerAceites() {
    return {
      termos: tela.querySelector("#aceite-termos").checked,
      maioridade: tela.querySelector("#aceite-maioridade").checked,
      privacidade: tela.querySelector("#aceite-privacidade").checked
    };
  }

  function aplicarModo(novo) {
    if (novo !== modo) resetarTurnstile();
    modo = novo;
    const criando = modo === "criar";
    abaEntrar.setAttribute("aria-selected", String(!criando));
    abaCriar.setAttribute("aria-selected", String(criando));
    titulo.textContent = criando ? "Crie sua conta." : "Que bom te ver de novo.";
    subtitulo.textContent = criando
      ? "Seu histórico salvo ao trocar de celular."
      : "Entre para sincronizar seu histórico.";
    aceites.hidden = !criando;
    recuperarLinha.hidden = criando;
    senhaCampo.autocomplete = criando ? "new-password" : "current-password";
    senhaCampo.placeholder = criando ? "Mínimo de 8 caracteres" : "••••••••";
    enviar.textContent = criando ? "Criar conta" : "Entrar";
    atualizarBotao();
  }

  function atualizarBotao() {
    const bloqueado = modo === "criar" && !aceitesCompletos(lerAceites());
    enviar.disabled = bloqueado;
    avisoAceites.hidden = !bloqueado;
  }

  abaEntrar.addEventListener("click", () => aplicarModo("entrar"));
  abaCriar.addEventListener("click", () => aplicarModo("criar"));
  aceites.addEventListener("change", atualizarBotao);
  area.querySelector("#abrir-conta").addEventListener("click", () => {
    aplicarModo("entrar");
    avisoTela.textContent = contaConfigurada() ? "" :
      "Conta ainda não ativada nesta versão. Seus dados seguem salvos neste aparelho.";
    montarTurnstile();
    tela.showModal();
  });
  tela.querySelector("#fechar-conta").addEventListener("click", () => tela.close());

  async function atualizar() {
    const sessao = contaConfigurada() ? await sessaoValida() : null;
    deslogada.hidden = !!sessao;
    logada.hidden = !sessao;
    if (sessao) emailLogado.textContent = sessao.user.email;
    // Status honesto: logado sem junção inicial é parcial, nunca "ativa" cheia.
    if (!sessao) estadoSync = "local";
    else if (localStorage.getItem(chaveImportado) !== sessao.user.id) estadoSync = "parcial";
    else if (estadoSync === "local") estadoSync = "sincronizando";
    mostrarEstadoSync();
  }

  async function depoisDeEntrar(sessao) {
    salvarSessaoConta(sessao);
    marcarSyncDesde(sessao.user.id);
    tela.close();
    await atualizar();
    if (localStorage.getItem(chaveImportado) === sessao.user.id) {
      await sincronizarAgora();
      return;
    }
    let catalogo = null;
    try { catalogo = lerCatalogo(); } catch { /* sem local válido */ }
    const resumo = resumoLocal(catalogo);
    const remoto = await buscarRemoto(sessao).catch(() => null);
    const temRemoto = remoto && (remoto.fichas.length || remoto.sessoes.length);
    const mensagem = temRemoto
      ? `Sua conta já tem ${remoto.fichas.length} ficha(s) e ${remoto.sessoes.length} treino(s). ` +
        `Neste aparelho há ${resumo.fichas} ficha(s) e ${resumo.sessoes} treino(s). Juntar os dois lados? Nada local é apagado.`
      : `Encontramos neste aparelho ${resumo.fichas} ficha(s) e ${resumo.sessoes} treino(s) finalizado(s). ` +
        "Enviar para a sua conta? Nada local é apagado.";
    if (window.confirm(mensagem)) {
      aviso.textContent = "Sincronizando…";
      await importarEDevolver(sessao);
      aviso.textContent = "Conta conectada e dados sincronizados.";
    } else {
      aviso.textContent = "Conta conectada. Treinos novos já sincronizam; para juntar os antigos, toque em Sincronizar agora.";
      await sincronizarAgora();
    }
  }

  formulario.addEventListener("submit", async evento => {
    evento.preventDefault();
    if (modo === "criar" && !aceitesCompletos(lerAceites())) { atualizarBotao(); return; }
    const email = tela.querySelector("#conta-email-campo").value.trim();
    const senha = senhaCampo.value;
    if (modo === "criar" && senha.length < 8) {
      avisoTela.textContent = "A senha precisa ter pelo menos 8 caracteres.";
      senhaCampo.focus();
      return;
    }
    if (!exigirTurnstile()) return;
    avisoTela.textContent = "Aguarde…";
    try {
      if (modo === "criar") {
        const dados = await chamarSupabase("/auth/v1/signup", {
          metodo: "POST",
          corpo: comCaptcha({ email, password: senha, data: metadadosAceite() }, tokenTurnstile)
        });
        if (dados.access_token) await depoisDeEntrar(dados);
        else avisoTela.textContent = "Conta criada. Confirme pelo e-mail que enviamos e depois entre aqui.";
      } else {
        const dados = await chamarSupabase("/auth/v1/token?grant_type=password", {
          metodo: "POST", corpo: comCaptcha({ email, password: senha }, tokenTurnstile)
        });
        await depoisDeEntrar(dados);
      }
    } catch (erro) {
      avisoTela.textContent = mensagemErroConta(erro, modo);
    } finally {
      resetarTurnstile(); // token é de uso único
    }
  });

  tela.querySelector("#conta-recuperar").addEventListener("click", async () => {
    const email = tela.querySelector("#conta-email-campo").value.trim();
    if (!email) { avisoTela.textContent = "Escreva seu e-mail acima para receber o link de recuperação."; return; }
    if (!exigirTurnstile()) return;
    try {
      await chamarSupabase("/auth/v1/recover", { metodo: "POST", corpo: comCaptcha({ email }, tokenTurnstile) });
      avisoTela.textContent = "Se houver conta com esse e-mail, o link de recuperação foi enviado.";
    } catch {
      avisoTela.textContent = "Não deu para enviar agora. Tente de novo com conexão.";
    } finally {
      resetarTurnstile();
    }
  });

  area.querySelector("#conta-sincronizar")?.addEventListener("click", async () => {
    const sessao = await sessaoValida();
    if (!sessao) { aviso.textContent = "Entre na conta para sincronizar."; return; }
    aviso.textContent = "Sincronizando…";
    try {
      await importarEDevolver(sessao);
      aviso.textContent = estadoSync === "sincronizado"
        ? "Tudo sincronizado com a sua conta."
        : "Sincronização em andamento; o que faltar sobe quando houver conexão.";
    } catch {
      aviso.textContent = "Não deu para sincronizar agora. Seus dados seguem neste aparelho.";
    }
    await atualizar();
  });

  area.querySelector("#conta-sair").addEventListener("click", async () => {
    const sessao = lerSessaoConta();
    if (sessao) {
      await chamarSupabase("/auth/v1/logout", { metodo: "POST", token: sessao.access_token }).catch(() => {});
    }
    salvarSessaoConta(null);
    localStorage.removeItem(chaveImportado);
    localStorage.removeItem(chaveSyncDesde);
    estadoSync = "local";
    aviso.textContent = "Você saiu. Os dados continuam neste aparelho.";
    await atualizar();
  });

  area.querySelector("#conta-excluir").addEventListener("click", async () => {
    if (!window.confirm("Excluir sua conta e todos os dados dela no servidor? Os dados deste aparelho continuam aqui.")) return;
    const sessao = await sessaoValida();
    if (!sessao) return;
    try {
      await chamarSupabase("/rest/v1/rpc/excluir_minha_conta", { metodo: "POST", token: sessao.access_token, corpo: {} });
      salvarSessaoConta(null);
      localStorage.removeItem(chaveImportado);
    localStorage.removeItem(chaveSyncDesde);
      salvarFila([]);
      estadoSync = "local";
      aviso.textContent = "Conta excluída do servidor. Os dados deste aparelho foram mantidos.";
      await atualizar();
    } catch {
      aviso.textContent = "Não deu para excluir agora. Tente de novo com conexão.";
    }
  });

  aplicarModo("entrar");
  atualizar().catch(() => {});
}
