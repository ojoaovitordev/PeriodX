// Tema claro/escuro: padrão escuro, escolha em preferencias.tema
// (catálogo local + backup + sincronização na conta), com reserva
// em periodx.tema para aplicar sem flash já na abertura da página.
const chaveTema = "periodx.tema";

function temaValido(tema) {
  return tema === "claro" || tema === "escuro";
}

function temaAtual() {
  return document.documentElement.dataset.tema === "claro" ? "claro" : "escuro";
}

function aplicarTema(tema) {
  const valor = temaValido(tema) ? tema : "escuro";
  document.documentElement.dataset.tema = valor;
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.content = valor === "claro" ? "#f4f6f2" : "#08090a";
  window.dispatchEvent(new CustomEvent("periodx:tema", { detail: valor }));
  return valor;
}

// Salva no catálogo (preferencias.tema) e na reserva local; logado,
// a sincronização sobe as preferências como faz com o nome preferido.
function definirTema(tema) {
  const valor = aplicarTema(tema);
  try { localStorage.setItem(chaveTema, valor); } catch { /* segue só na tela */ }
  try {
    const catalogo = lerCatalogo();
    if (catalogo) {
      const preferencias = { modo: "manual", duracaoMs: descansoPadraoMs, ...catalogo.preferencias, tema: valor };
      localStorage.setItem(chaveFicha, JSON.stringify(validarCatalogo({ ...catalogo, preferencias })));
    }
  } catch { /* a reserva local já guardou a escolha */ }
  if (typeof sincronizarAgora === "function") sincronizarAgora().catch(() => {});
  return valor;
}

function alternarTema() {
  return definirTema(temaAtual() === "claro" ? "escuro" : "claro");
}

// Ao abrir: o catálogo manda; a reserva cobre quem ainda não tem catálogo.
function restaurarTema() {
  let tema = null;
  try { tema = lerCatalogo()?.preferencias?.tema; } catch { /* usa a reserva */ }
  if (!temaValido(tema)) {
    try { tema = localStorage.getItem(chaveTema); } catch { /* padrão escuro */ }
  }
  aplicarTema(tema);
}

if (typeof document !== "undefined") {
  document.addEventListener("DOMContentLoaded", restaurarTema);
  window.addEventListener("periodx:catalogo-restaurado", restaurarTema);
  window.addEventListener("storage", evento => {
    if (evento.key === chaveTema || evento.key === "periodx.ficha.v1") restaurarTema();
  });
}
