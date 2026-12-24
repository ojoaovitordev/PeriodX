async (principal) => {
  const origem = new URL(principal.url()).origin;
  const url = origem + "/treino.html";
  const contexto = principal.context();
  const chave = "periodx.ficha.v1";
  const inicio = Date.parse("2026-11-25T14:00:00Z");
  const casos = [];
  const erros = [];
  let page;

  async function abrirAba() {
    page = await contexto.newPage();
    page.setDefaultTimeout(6000);
    page.on("pageerror", erro => erros.push(erro.message));
    await page.setViewportSize({ width: 400, height: 760 });
    await page.goto(url);
  }
  const elemento = id => page.locator("#" + id);
  const botao = nome => page.getByRole("button", { name: nome, exact: true });
  const ler = () => page.evaluate(chave => localStorage.getItem(chave), chave);
  const ficha = async () => JSON.parse(await ler()).treinos.find(ficha => ficha.id === "costas");
  const avancar = ms => principal.clock.fastForward(ms);
  function conferir(condicao, mensagem) {
    if (!condicao) throw new Error(mensagem);
  }
  async function relogios(ativo, descanso) {
    const valores = await Promise.all(["tempo-ativo", "valor-descanso"].map(id => elemento(id).textContent()));
    conferir(valores[0] === ativo && valores[1] === descanso,
      `Esperado atividade ${ativo} e descanso ${descanso}, observado ${valores.join(" / ")}.`);
  }
  async function preencher(numero) {
    await page.getByRole("textbox", { name: new RegExp("^Carga em kg, série " + numero + ",") }).fill("25");
    await page.getByRole("textbox", { name: new RegExp("^Repetições, série " + numero + ",") }).fill("8");
  }
  async function continuar() {
    conferir(await elemento("area-sessao").isHidden(), "A tela inicial deve oferecer a retomada da ficha salva.");
    await botao("Continuar treino do dia").click();
    conferir(await elemento("preparacao").isHidden() && await elemento("iniciar-treino").isHidden(),
      "A preparação e o botão de continuar devem desaparecer durante a sessão.");
  }
  async function reabrirDepois(ms) {
    await page.close();
    await avancar(ms);
    await abrirAba();
    await continuar();
  }
  async function finalizar(aceitar) {
    await botao("Opções da sessão").click();
    await Promise.all([
      page.waitForEvent("dialog").then(async dialogo => {
        conferir(dialogo.message().startsWith("Finalizar o treino?"), "Confirmação inesperada.");
        if (aceitar) await dialogo.accept();
        else await dialogo.dismiss();
      }),
      elemento("finalizar-treino").click()
    ]);
  }
  async function preferencias() {
    await botao("Opções da sessão").click();
    await botao("Preferências de descanso").click();
  }
  async function selecionar(id, valor, manterAberto = false) {
    await preferencias();
    await elemento(id).selectOption(valor);
    if (!manterAberto) await botao("Concluído").click();
  }

  await principal.clock.install({ time: inicio - 60_000 });
  await principal.clock.pauseAt(inicio);
  await abrirAba();
  conferir((await ficha()).atual === null && await elemento("treino-do-dia").isVisible() &&
    await elemento("fichas-disponiveis").isHidden() && await elemento("area-sessao").isHidden(),
    "Uma ficha sem sessão deve apresentar a preparação.");
  await botao("Iniciar treino do dia").click();
  await avancar(8000);
  await relogios("00:00", "00:00");
  conferir(await elemento("tempo-total").textContent() === "00:08", "Tempo total deve incluir a espera inicial.");
  conferir(await elemento("duracao-descanso").inputValue() === "90" && await elemento("iniciar-treino").isHidden(),
    "Uma sessão nova deve aguardar em modo manual com descanso de 90 segundos.");
  await botao("Iniciar primeira série").press("Enter");
  await preencher(1);
  await avancar(10_000);
  await page.reload();
  await continuar();
  await relogios("00:10", "00:00");
  conferir(await elemento("estado-serie").textContent() === "Série em atividade.", "A série deve continuar em atividade.");
  await botao("Concluir série").click();
  await relogios("00:10", "01:30");
  conferir((await ficha()).exercicios[0].series[0].concluida, "A série e o descanso devem ser gravados juntos.");
  casos.push("Espera inicial, início por teclado, recarga em atividade e conclusão da primeira série");

  const opcoes = await elemento("duracao-descanso").locator("option").evaluateAll(opcoes => opcoes.map(o => o.value));
  conferir(["30", "60", "90", "120", "180", "personalizado"].every(opcao => opcoes.includes(opcao)),
    "As cinco durações e a duração personalizada devem estar disponíveis.");
  await selecionar("duracao-descanso", "30");
  await page.evaluate(chave => {
    const gravar = Storage.prototype.setItem;
    window.gravacoesDoTeste = 0;
    Storage.prototype.setItem = function (nome, valor) {
      if (nome === chave) window.gravacoesDoTeste++;
      return gravar.call(this, nome, valor);
    };
  }, chave);
  await avancar(6000);
  await relogios("00:10", "01:24");
  conferir(await page.evaluate(() => window.gravacoesDoTeste) === 0, "Atualizar o relógio não deve gravar o catálogo a cada segundo.");
  await page.reload();
  await continuar();
  await relogios("00:10", "01:24");
  conferir(await elemento("duracao-descanso").inputValue() === "30",
    "A próxima duração deve sobreviver ao recarregamento sem encurtar o intervalo atual.");
  await botao("Iniciar próxima série").click();
  await avancar(4000);
  await relogios("00:14", "00:00");
  await preencher(2);
  await botao("Concluir série").click();
  await relogios("00:14", "00:30");
  casos.push("Descanso recuperado após recarga, troca da próxima duração e início antecipado da série");

  await reabrirDepois(41_000);
  await relogios("00:14", "00:00");
  conferir(await elemento("estado-serie").textContent() === "Descanso concluído." &&
    await botao("Iniciar próxima série").isVisible(), "A expiração manual deve esperar um novo clique, inclusive com a aba fechada.");
  await avancar(10_000);
  await relogios("00:14", "00:00");
  await relogios("00:14", "00:00");
  await botao("Iniciar próxima série").click();
  await preencher(3);
  casos.push("Expiração com a aba fechada");

  await selecionar("duracao-descanso", "personalizado", true);
  const preferenciaAnterior = JSON.parse(await ler()).preferencias;
  for (const invalido of ["", "0", "-2", "2.5"]) {
    await elemento("segundos-personalizados").fill(invalido);
    conferir(await elemento("segundos-personalizados").getAttribute("aria-invalid") === "true" &&
      (await elemento("aviso-preferencias").textContent()).trim() && await elemento("concluir-serie").isDisabled() &&
      JSON.stringify(JSON.parse(await ler()).preferencias) === JSON.stringify(preferenciaAnterior),
      `O valor personalizado '${invalido}' deve bloquear a conclusão e preservar a preferência anterior.`);
  }
  await elemento("segundos-personalizados").fill("7");
  await botao("Concluído").click();
  await avancar(5000);
  await relogios("00:19", "00:00");
  // Dispare duas ativações do mesmo controle antes de outro tick do cronômetro.
  await elemento("concluir-serie").evaluate(botao => { botao.click(); botao.click(); });
  await relogios("00:19", "00:07");
  await botao("Próximo exercício").click();
  await reabrirDepois(17_000);
  await relogios("00:19", "00:00");
  conferir(await elemento("tempo-ocioso").textContent() === "00:00" &&
    await elemento("tempo-pausas").textContent() === "00:31", "O saldo cobre 21 + 10 segundos em intervalos distintos.");
  await preferencias();
  const previstas = (await ficha()).cronometros.seriesPrevistas;
  conferir(previstas > 0 && previstas < 31 && await elemento("valor-tolerancia").inputValue() === "30", "Reserva automática inicial.");
  await elemento("modo-tolerancia").selectOption("treino");
  conferir(await elemento("valor-tolerancia").inputValue() === "0", "O total fixo começa zerado.");
  await elemento("valor-tolerancia").fill("-1");
  conferir(await elemento("fechar-preferencias").isDisabled(), "Valor inválido não pode ser salvo.");
  await elemento("valor-tolerancia").fill("15");
  await botao("Concluído").click();
  await reabrirDepois(0);
  conferir(await elemento("saldo-tolerancia").textContent() === "Tolerância restante · 14:29 de 15:00", "O saldo deve sobreviver à recarga.");
  await preferencias();
  await elemento("modo-tolerancia").selectOption("serie");
  await elemento("valor-tolerancia").fill("1");
  await botao("Concluído").click();
  conferir(await elemento("tempo-ocioso").textContent() === "00:" + String(31-previstas).padStart(2,"0"), "Só o excedente da sessão fica ocioso.");
  casos.push("Reserva única automática, total fixo, alteração, validação e recarga");
  await botao("Iniciar próxima série").click();
  conferir(await elemento("titulo-exercicio").textContent() === "Remada cavalinho máquina" &&
    await elemento("estado-serie").textContent() === "Série em atividade." &&
    await elemento("duracao-descanso").inputValue() === "personalizado" &&
    await elemento("segundos-personalizados").inputValue() === "7",
    "Deve recuperar exercício e duração.");
  casos.push("Duração personalizada, valores inválidos e ociosidade automática no instante da expiração enquanto a aba estava fechada");

  const antesDeFinalizar = await ler();
  await finalizar(false);
  conferir(await ler() === antesDeFinalizar, "Cancelar precisa preservar a sessão.");
  await page.evaluate(chave => {
    const gravar = Storage.prototype.setItem;
    window.restaurarGravacaoDeTeste = () => { Storage.prototype.setItem = gravar; };
    Storage.prototype.setItem = function (nome, valor) {
      if (nome === chave) throw new DOMException("Quota simulada", "QuotaExceededError");
      return gravar.call(this, nome, valor);
    };
  }, chave);
  await finalizar(true);
  await elemento("aviso-save").getByText(/Falha ao salvar/).waitFor();
  conferir(await ler() === antesDeFinalizar && await elemento("area-sessao").isVisible() &&
    await elemento("estado-serie").textContent() === "Série em atividade.", "A falha não deve limpar a sessão nem interromper a série.");
  await page.evaluate(() => window.restaurarGravacaoDeTeste());
  await avancar(3000);
  await relogios("00:22", "00:00");
  let confirmacoes = 0;
  const aceitar = async dialogo => { confirmacoes++; await dialogo.accept(); };
  page.on("dialog", aceitar);
  await elemento("finalizar-treino").evaluate(botao => { botao.click(); botao.click(); });
  page.off("dialog", aceitar);
  const finalizada = await ficha();
  const historico = finalizada.historico[0];
  conferir(confirmacoes === 1 && finalizada.historico.length === 1 && !Object.hasOwn(finalizada, "cronometros") &&
    finalizada.atual === null && historico.ativoMs === 22_000 && historico.pausasMs === previstas * 1000 && historico.ociosoMs === (31-previstas) * 1000 && historico.descansoMs === 43_000 &&
    historico.duracaoMs === 104_000 && historico.volume === 600,
    "A finalização deve guardar uma única sessão de 104 s, com 22 s ativos, 31 s de pausas extras e 43 s de descanso.");
  conferir(await elemento("preparacao").isVisible() && await elemento("area-sessao").isHidden() &&
    await botao("Iniciar treino do dia").isVisible(), "Finalizar deve devolver a área inicial.");
  await page.getByRole("link", { name: "Início", exact: true }).click();
  await elemento("detalhes-historico").locator("summary").click();
  await elemento("resumo-historico").getByText(/Duração 01:44/).waitFor();
  await page.goto(url);
  await botao("Iniciar treino do dia").click();
  await relogios("00:00", "00:00");
  conferir(await elemento("segundos-personalizados").inputValue() === "7", "Uma nova sessão deve herdar as preferências.");
  casos.push("Cancelamento, falha de quota, finalização idempotente e tempos exatos no histórico");

  for (const largura of [320, 360, 390, 414, 430, 768, 1024, 1440]) {
    await page.setViewportSize({ width: largura, height: 760 });
    const medidas = await page.evaluate(() => {
      const caixa = seletor => document.querySelector(seletor).getBoundingClientRect();
      const caixas = [...document.querySelectorAll(".indicadores-sessao > div")].map(el => el.getBoundingClientRect());
      return {
        largura: document.documentElement.scrollWidth,
        painel: caixas.length === 3 && caixas.every((r, i) => r.width > 0 &&
          Math.abs(r.top - caixas[0].top) < 1 && (i === 0 || caixas[i - 1].right <= r.left + 1)),
        ordem: caixa("#titulo-sessao").bottom <= caixa(".indicadores-sessao").top &&
          caixa(".indicadores-sessao").bottom <= caixa("#titulo-exercicio").top &&
          caixa("#corpo-series").bottom <= caixa("#valor-descanso").top,
        tabela: caixa(".tabela-series").right <= document.documentElement.clientWidth &&
          caixa("input[data-campo]").height >= 44 && caixa(".status-serie").height >= 44,
        rodape: caixa("#anterior-exercicio").right <= caixa("#proximo-exercicio").left + 1 &&
          !document.querySelector(".menu-inferior").getClientRects().length
      };
    });
    conferir(medidas.largura === largura && medidas.painel && medidas.ordem && medidas.tabela && medidas.rodape,
      `Layout da sessão em ${largura} px: ${JSON.stringify(medidas)}.`);
  }
  casos.push("Três indicadores, campos de toque, ordem e navegação de foco em oito larguras de 320 a 1440 px");

  await botao("Iniciar primeira série").click();
  await preencher(1);
  await botao("Concluir série").click();
  await avancar(7000);
  await relogios("00:00", "00:00");
  conferir(await elemento("estado-serie").textContent() === "Descanso concluído.", "Deve aguardar o usuário.");
  await botao("Iniciar próxima série").click();
  await avancar(2000);
  await relogios("00:02", "00:00");
  await preencher(2);
  await botao("Concluir série").click();
  await avancar(9000);
  await relogios("00:02", "00:00");
  conferir(await elemento("estado-serie").textContent() === "Descanso concluído.", "A expiração manual em tela deve aguardar.");
  casos.push("Expiração em tela com tempo ocioso sem depender de recarregamento");

  const legada = {
    nome: "Ficha legada", atual: "ex1",
    exercicios: [{ id: "ex1", nome: "Puxada alta", series: [{ carga: "30", reps: "8", concluida: true }] }],
    historico: [{
      nome: "Ficha legada", fim: "2026-11-24T14:00:00Z", volume: 200,
      exercicios: [{ id: "ex1", nome: "Puxada alta", series: [{ numero: 1, carga: "25", reps: 8 }] }]
    }]
  };
  const bruto = JSON.stringify(legada);
  await page.evaluate(({ chave, bruto }) => localStorage.setItem(chave, bruto), { chave, bruto });
  await page.reload();
  conferir(await ler() === bruto && !(await elemento("resumo-historico").textContent()).includes("Duração"),
    "A leitura de uma ficha legada deve preservar o original.");
  await continuar();
  await relogios("00:00", "00:00");
  const retomada = await ficha();
  conferir(retomada.cronometros.inicioMs === await page.evaluate(() => Date.now()) &&
    JSON.stringify(retomada.exercicios) === JSON.stringify(legada.exercicios) &&
    JSON.stringify(retomada.historico) === JSON.stringify(legada.historico), "A migração deve preservar os registros antigos.");
  casos.push("Retomada de ficha legada sem inventar atividade ou duração no histórico");
  await botao("Iniciar descanso").click();
  await avancar(8000);
  await botao("Pausar descanso").click();
  await relogios("00:00", "01:22");
  await reabrirDepois(120_000);
  await relogios("00:00", "01:22");
  conferir((await ficha()).cronometros.descansoMs === 8000 && await botao("Retomar descanso").isVisible(),
    "Fechar a aba em pausa deve congelar tanto o saldo como o acumulado de descanso.");
  await selecionar("duracao-descanso", "30");
  await botao("Reiniciar descanso").click();
  await relogios("00:00", "01:30");
  await botao("Retomar descanso").click();
  await avancar(2000);
  await relogios("00:00", "01:28");
  await botao("Reiniciar descanso").click();
  await relogios("00:00", "01:30");
  conferir((await ficha()).cronometros.descansoMs === 10_000 &&
    await elemento("proximo-exercicio").isHidden() && await elemento("finalizar-ultimo").isVisible(),
    "Reiniciar preserva o descanso efetivo e o último exercício apresenta a ação de finalizar.");
  casos.push("Pausa, recarga, retomada e reinício conservam o intervalo, os acumulados e o acesso à finalização");
  conferir(!erros.length, erros.join("\n"));
  return casos;
}
