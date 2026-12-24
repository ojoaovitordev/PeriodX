// Única apresentação para sessão, preparação e histórico. O componente só lê dados.
function criarCardTempo(raiz) {
  const categorias = ["Atividade", "Descanso", "Pausas cobertas", "Ocioso"];
  const ids = ["tempo-ativo", "descanso-total", "tempo-pausas", "tempo-ocioso"];
  const aoVivo = raiz.id === "ritmo";
  const percentual = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 2 });
  const indisponivel = "Indisponível";
  const duracao = ms => ms == null ? indisponivel : formatarTempo(Math.floor(ms / 1000));
  const texto = (el, valor) => { if (el.textContent !== valor) el.textContent = valor; };
  raiz.classList.add("ritmo");
  raiz.innerHTML = `
    <button type="button" class="ritmo-abrir" aria-expanded="false" aria-controls="${raiz.id}-painel">
      <strong id="${raiz.id}-titulo"><svg aria-hidden="true" viewBox="0 0 24 24"><circle cx="12" cy="14" r="8"/><path d="M10 2h4m-2 0v4m6 2 2-2m-8 8 3-4"/></svg>Otimize seu tempo</strong>
      <span></span><small><b></b> após a tolerância</small>
    </button>
    <div class="ritmo-painel" id="${raiz.id}-painel" role="region" aria-labelledby="${raiz.id}-titulo" hidden>
      <p></p>
      <div class="ritmo-anel"><div>Tempo total<b></b></div></div>
      <div class="ritmo-tempos">${categorias.map((categoria, i) =>
        `<span>${categoria}<b${aoVivo ? ' id="' + ids[i] + '"' : ''}></b><small></small></span>`).join("")}</div>
      <p class="ritmo-reserva"><strong></strong><span></span></p>
      <p class="ritmo-saldo"><span${aoVivo ? ' id="saldo-tolerancia"' : ''}></span> <span></span></p>
    </div>`;
  const botao = raiz.querySelector("button");
  const painel = raiz.querySelector(".ritmo-painel");
  const anel = painel.querySelector(".ritmo-anel");
  const total = anel.querySelector("b");
  const parcelas = Array.from(painel.querySelectorAll(".ritmo-tempos span"), item => ({
    item, tempo: item.querySelector("b"), proporcao: item.querySelector("small")
  }));
  const cabecalho = botao.querySelector("span");
  const ocioso = botao.querySelector("b");
  const formula = painel.querySelector(".ritmo-reserva strong");
  const uso = painel.querySelector(".ritmo-reserva span");
  const saldo = painel.querySelector(".ritmo-saldo");

  function expandir(aberto, animar = false) {
    const inicio = painel.getBoundingClientRect().height;
    for (const animacao of painel.getAnimations()) animacao.cancel();
    botao.setAttribute("aria-expanded", String(aberto));
    painel.inert = !aberto;
    painel.hidden = false;
    if (!animar || matchMedia("(prefers-reduced-motion: reduce)").matches) {
      painel.hidden = !aberto;
      return;
    }
    const fim = aberto ? painel.scrollHeight : 0;
    const animacao = painel.animate([{height: inicio + "px"}, {height: fim + "px"}],
      {duration: 240, easing: "ease-out"});
    animacao.onfinish = () => { painel.hidden = botao.getAttribute("aria-expanded") === "false"; };
  }
  botao.onclick = () => expandir(botao.getAttribute("aria-expanded") !== "true", true);

  function mostrar(dados, relogio) {
    const fase = relogio?.fase;
    raiz.hidden = !dados;
    if (!dados) return;
    const { duracaoMs, ociosoMs, pausasMs, seriesPrevistas, tolerancia, toleranciaTotalMs: limite } = dados;
    const restante = limite == null || pausasMs == null ? null : Math.max(0, limite - pausasMs);
    const tempo = duracao(duracaoMs);
    texto(cabecalho, duracaoMs == null ? "Tempo indisponível" : tempo + " de treino");
    texto(ocioso, ociosoMs == null ? "Ociosidade indisponível" : duracao(ociosoMs) + " ociosos");
    texto(painel.firstElementChild, aoVivo ? "Treino em andamento" :
      raiz.id === "ritmo-inicial" ? "Nenhum treino iniciado" : "Treino finalizado");
    texto(total, tempo);
    total.classList.toggle("longo", tempo.length > 6);
    const ativa = fase === "atividade" ? "ativoMs" : fase === "descanso" ? "descansoMs" :
      fase === "pronta" && relogio.ociosoDesdeMs != null ? (restante > 0 ? "pausasMs" : "ociosoMs") : null;
    distribuicaoTempo(dados).forEach(({ chave, tempo, percentual: p, fim }, i) => {
      const linha = parcelas[i];
      texto(linha.tempo, duracao(tempo));
      texto(linha.proporcao, p == null ? "—" : percentual.format(p) + "%");
      linha.item.classList.toggle("em-curso", chave === ativa);
      anel.style.setProperty("--fim-" + i, fim + "%");
    });
    const plano = seriesPrevistas == null ? "Séries previstas indisponíveis" :
      seriesPrevistas + (seriesPrevistas === 1 ? " série prevista" : " séries previstas");
    const config = !tolerancia ? "· Tolerância indisponível" :
      tolerancia.tipo === "serie" ? "× " + tolerancia.valor + " s" : "· " + tolerancia.valor + " min por treino";
    texto(formula, plano + " " + config + (limite != null ? " = " + duracao(limite) + " de tolerância" : ""));
    const excedente = pausasMs == null || ociosoMs == null ? null : pausasMs + ociosoMs;
    texto(uso, excedente == null ? "Tolerância utilizada · " + duracao(pausasMs) + ". Tempo ocioso · " + duracao(ociosoMs) + "." :
      "Tempo além dos descansos programados · " + duracao(excedente) +
      ". A tolerância cobriu " + duracao(pausasMs) + ". Tempo ocioso acumulado · " + duracao(ociosoMs) + ".");
    texto(saldo.firstElementChild, "Tolerância restante · " + duracao(restante) + (limite != null ? " de " + duracao(limite) : ""));
    const neutros = [];
    if (dados.preparacaoMs > 0) neutros.push(duracao(dados.preparacaoMs) + " de preparação");
    if (dados.pausaManualMs > 0) neutros.push(duracao(dados.pausaManualMs) + " de pausa manual");
    texto(saldo.lastElementChild, neutros.length ? "Em grafite, " + neutros.join(" e ") + "." : "");
  }
  return { mostrar, expandir, botao };
}
