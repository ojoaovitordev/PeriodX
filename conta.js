// Conta opcional e sincronização (Supabase Auth + Postgres via REST).
// Sem conta, o app funciona como sempre: tudo local em periodx.ficha.v1.
// Com conta: grava local primeiro, fila de envio sobe quando houver rede,
// sessão em andamento só sincroniza ao finalizar. Imagem própria fica local.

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

function sessaoValida() {
  return import("./services/sync.mjs").then(({ exclusivo }) =>
    exclusivo("periodx.auth", renovarSessao));
}

async function renovarSessao() {
  const sessao = lerSessaoConta();
  if (!sessao?.access_token) return null;
  if (sessao.expires_at && sessao.expires_at * 1000 > Date.now() + 60_000) return sessao;
  try {
    const nova = await chamarSupabase("/auth/v1/token?grant_type=refresh_token", {
      metodo: "POST", corpo: { refresh_token: sessao.refresh_token }
    });
    if (lerSessaoConta()?.refresh_token !== sessao.refresh_token) return null;
    salvarSessaoConta(nova);
    return nova;
  } catch (erro) {
    if ([400, 401].includes(erro.status) && lerSessaoConta()?.refresh_token === sessao.refresh_token) {
      salvarSessaoConta(null);
      window.location.reload();
    } else {
      estadoSync = "aguardando";
    }
    return null;
  }
}

let estadoSync = "local"; // local | sincronizado | aguardando | erro
function mostrarEstadoSync() {
  const rotulos = {
    local: "Sem conta: seus dados estão só neste aparelho.",
    sincronizado: "Sincronização ativa — seu histórico fica salvo na conta.",
    aguardando: "Aguardando conexão — seus dados estão salvos neste aparelho.",
    erro: "Erro ao sincronizar — seus dados estão salvos neste aparelho."
  };
  for (const el of document.querySelectorAll("[data-estado-sync]")) el.textContent = rotulos[estadoSync];
}

async function sincronizarAgora() {
  if (!contaConfigurada() || !perfilAtual.id) return;
  try {
    const { sincronizar } = await import("./services/sync.mjs");
    const sessao = await sessaoValida();
    const id = perfilAtual.id;
    if (!sessao || sessao.user.id !== id) return;
    estadoSync = "aguardando";
    mostrarEstadoSync();
    estadoSync = await sincronizar({
      storage: localStorage, id,
      ativo: () => usuarioLocal() === id,
      listar: () => {
        const catalogo = lerCatalogo();
        return catalogo ? itensDaSincronizacao(linhasDoCatalogo(catalogo, id)) : [];
      },
      enviar: item => {
        const conflito = item.tabela === "preferencias" ? "user_id" : "id";
        return chamarSupabase(`/rest/v1/${item.tabela}?on_conflict=${conflito}`, {
          metodo: "POST", token: sessao.access_token, corpo: [item.linha],
          prefer: item.tabela === "sessoes"
            ? "resolution=ignore-duplicates,return=minimal"
            : "resolution=merge-duplicates,return=minimal"
        });
      }
    });
  } catch {
    estadoSync = "erro";
  } finally {
    mostrarEstadoSync();
  }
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

if (typeof document !== "undefined") {
  document.addEventListener("DOMContentLoaded", () => {
    mostrarEstadoSync();
    sincronizarAgora();
    window.addEventListener("online", () => sincronizarAgora());
    window.addEventListener("periodx:catalogo-restaurado", sincronizarAgora);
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
    if (!sessao && !perfilAtual.id) estadoSync = "local";
    mostrarEstadoSync();
  }

  async function depoisDeEntrar(sessao) {
    // Nenhuma leitura da conta anterior é usada para montar o perfil novo.
    const id = sessao.user.id;
    const remoto = await buscarRemoto(sessao);
    if (perfilAtual.bloqueado || perfilLocal(usuarioLocal()).ficha !== chaveFicha) throw new Error("Perfil mudou");
    const destino = perfilLocal(id);
    const anterior = localStorage.getItem(destino.ficha);
    const local = lerCatalogo(anterior);
    const visitante = !perfilAtual.id && lerCatalogo();
    const importar = visitante && !local && window.confirm(
      "Vincular os treinos locais deste aparelho a esta conta? Confirme apenas se forem seus. " +
      "Ao cancelar, eles continuam separados no perfil visitante."
    );
    if (localStorage.getItem(destino.ficha) !== anterior ||
        perfilLocal(usuarioLocal()).ficha !== chaveFicha) throw new Error("Perfil mudou");
    const base = importar ? visitante : local;
    const { catalogo } = mesclarRemoto(base, remoto);
    if (catalogo.treinos.length) {
      localStorage.setItem(destino.ficha, JSON.stringify(validarCatalogo(catalogo)));
    }
    if (catalogo.preferencias?.nomePreferido) {
      localStorage.setItem(destino.nome, catalogo.preferencias.nomePreferido);
    }
    if (importar) localStorage.setItem("periodx.visitante.v2", ":visitante:" + crypto.randomUUID());
    localStorage.setItem("periodx.perfis.v2", "1");
    localStorage.setItem(chaveImportado, id);
    salvarSessaoConta(sessao);
    window.location.reload();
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

  area.querySelector("#conta-sair").addEventListener("click", async () => {
    const sessao = lerSessaoConta();
    if (sessao) {
      await chamarSupabase("/auth/v1/logout", { metodo: "POST", token: sessao.access_token }).catch(() => {});
    }
    if (lerSessaoConta()?.user?.id !== sessao?.user?.id) return;
    salvarSessaoConta(null);
    localStorage.removeItem(chaveImportado);
    estadoSync = "local";
    window.location.reload();
  });

  area.querySelector("#conta-excluir").addEventListener("click", async () => {
    if (!window.confirm("Excluir sua conta e todos os dados dela no servidor? Os dados deste aparelho continuam aqui.")) return;
    const sessao = await sessaoValida();
    if (!sessao) return;
    try {
      await chamarSupabase("/rest/v1/rpc/excluir_minha_conta", { metodo: "POST", token: sessao.access_token, corpo: {} });
      if (lerSessaoConta()?.user?.id !== sessao.user.id) return;
      salvarSessaoConta(null);
      localStorage.removeItem(chaveImportado);
      localStorage.removeItem("periodx.sync.v2:" + sessao.user.id);
      estadoSync = "local";
      aviso.textContent = "Conta excluída do servidor. Os dados deste aparelho foram mantidos.";
      window.location.reload();
    } catch {
      aviso.textContent = "Não deu para excluir agora. Tente de novo com conexão.";
    }
  });

  aplicarModo("entrar");
  atualizar().catch(() => { estadoSync = "erro"; mostrarEstadoSync(); });
}
