// Símbolos locais compartilhados pelos controles gerados em JavaScript.
function icone(nome) {
  const ns = "http://www.w3.org/2000/svg";
  const desenho = document.createElementNS(ns, "svg");
  desenho.classList.add("icone");
  desenho.setAttribute("aria-hidden", "true");
  desenho.setAttribute("focusable", "false");
  const uso = document.createElementNS(ns, "use");
  uso.setAttribute("href", "assets/icones.svg#" + nome);
  desenho.append(uso);
  return desenho;
}
