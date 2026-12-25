// Aplica o tema salvo antes da primeira pintura (sem flash).
// Arquivo externo para a CSP nao precisar de script inline.
try {
  var temaSalvo = localStorage.getItem("periodx.tema");
  if (temaSalvo !== "claro" && temaSalvo !== "escuro") {
    var catalogoSalvo = JSON.parse(localStorage.getItem("periodx.ficha.v1") || "null");
    temaSalvo = catalogoSalvo && catalogoSalvo.preferencias && catalogoSalvo.preferencias.tema;
  }
  document.documentElement.dataset.tema = temaSalvo === "claro" ? "claro" : "escuro";
} catch (erro) {
  document.documentElement.dataset.tema = "escuro";
}
