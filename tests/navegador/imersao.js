async (principal) => {
  const casos = [];
  const erros = [];
  const inicio = Date.parse("2026-12-22T14:00:00Z");
  const nomeLongo = "Remada unilateral com halter em banco inclinado e pausa de dois segundos no topo do movimento";
  await principal.clock.install({ time: inicio - 60000 });
  await principal.clock.pauseAt(inicio);
  const page = await principal.context().newPage();
  page.setDefaultTimeout(6000);
  page.on("pageerror", e => erros.push(e.message));
  const id = nome => page.locator("#" + nome);
  const tocar = async alvo => {
    if (await page.evaluate(() => navigator.maxTouchPoints > 0)) await alvo.tap();
    else await alvo.click();
  };
  const clicar = nome => tocar(id(nome));
  const avancar = ms => principal.clock.fastForward(ms);
  const dados = () => page.evaluate(() => JSON.parse(localStorage.getItem("periodx.ficha.v1")));
  const treino = async () => (await dados()).treinos[0];
  function exigir(ok, motivo) { if (!ok) throw new Error(motivo); }
  async function escolher(anterior, valor) {
    await tocar(page.getByRole("button", { name: "Modo imersão", exact: true }));
    const marcado = page.locator('#opcoes-imersao [aria-pressed="true"]');
    exigir(await marcado.getAttribute("data-modo") === anterior, "Seleção incorreta ao abrir o diálogo");
    await tocar(page.locator('[data-modo="' + valor + '"]'));
  }
  async function preencher(carga, reps) {
    await id("carga-imersao").fill(carga);
    await id("reps-imersao").fill(reps);
  }

  await page.goto(new URL("/treino.html", principal.url()).href);
  await page.evaluate(nomeLongo => {
    const vazia = { carga: "", reps: "", concluida: false };
    const exercicios = [
      { id: "a", nome: "Puxada alta", series: [vazia, vazia] },
      { id: "b", nome: nomeLongo, series: [vazia] }
    ];
    localStorage.setItem("periodx.ficha.v1", JSON.stringify({
      treinoDiaId: "teste", treinos: [{ id: "teste", nome: "Costas", atual: null, exercicios }]
    }));
  }, nomeLongo);
  await page.reload();
  await clicar("iniciar-treino");
  for (const [width, height] of [[320,568], [400,800], [1024,768], [393,852]]) {
    await page.setViewportSize({ width, height });
    const visivel = await page.evaluate(() => {
      const caixa = s => document.querySelector(s).getBoundingClientRect();
      const b = caixa("#modo-imersao"), h = caixa("#titulo-sessao"), t = caixa("#tempo-total");
      return b.top >= 0 && b.height >= 44 && b.bottom < innerHeight && b.right <= innerWidth &&
        b.left >= h.right && Math.abs(b.right - caixa(".barra-sessao").right) < 1 &&
        t.top >= Math.max(h.bottom, b.bottom) &&
        t.bottom < innerHeight && document.documentElement.scrollWidth <= innerWidth;
    });
    exigir(visivel, "Cabeçalho sem espaço em " + width);
  }
  await escolher("desativado", "desativado");
  exigir(await id("imersao").isHidden(), "Primeiro acesso deve ser normal");
  await escolher("desativado", "completo");
  exigir(await id("imersao").isVisible() && await id("iniciar-imersao").innerText() === "Iniciar primeira série" &&
    await id("tempo-serie").isHidden() && (await treino()).cronometros.fase === "aguardando",
    "Escolher a imersão deve abrir a série sem iniciar o relógio");
  await clicar("sair-imersao");
  casos.push("Cabeçalho acessível em 320, 393, 400 e 1024 px, seleção inicial desativada");

  await clicar("iniciar-serie");
  await page.locator("#corpo-series input").first().fill("32,5");
  await avancar(3000);
  await escolher("desativado", "serie");
  const botao = await id("concluir-imersao").boundingBox();
  const timer = await id("tempo-serie").boundingBox();
  exigir(timer.y >= botao.y + botao.height && await id("tempo-serie").textContent() === "00:03",
    "O cronômetro da série deve aparecer abaixo da ação e usar o início real");
  exigir(await id("carga-imersao").inputValue() === "32,5" && await id("modo-imersao").isHidden(),
    "A imersão deve usar os dados digitados e ocultar o cabeçalho");
  await preencher("42,5", "0");
  await clicar("concluir-imersao");
  exigir(await id("erro-imersao").isVisible() && !(await treino()).exercicios[0].series[0].concluida,
    "Repetições inválidas não podem concluir a série");
  await id("reps-imersao").fill("8");
  await clicar("sair-imersao");
  exigir(await page.locator("#corpo-series input").first().inputValue() === "42,5" &&
    await id("tempo-ativo").textContent() === "00:03", "Perdeu edição ou tempo ativo ao sair");
  await escolher("desativado", "serie");
  exigir(await id("tempo-serie").textContent() === "00:03", "Reentrar zerou o tempo da série");
  await clicar("concluir-imersao");
  exigir(await id("imersao").isHidden() && await id("valor-descanso").textContent() === "01:30" &&
    await id("volume-total").textContent() === "340", "A série deve voltar à tela normal em descanso");
  await avancar(7000);
  await clicar("iniciar-serie");
  exigir(await id("posicao-imersao").textContent() === "Série 2 de 2", "A imersão deve voltar na segunda série");
  exigir(await id("tempo-serie").textContent() === "00:00", "O timer acumulou tempo de outra série");
  await avancar(65000);
  exigir(await id("tempo-serie").textContent() === "01:05", "Falha na passagem do minuto");
  casos.push("Cronômetro abaixo de Concluir série, reentrada, reinício e passagem do minuto");
  casos.push("Só durante a série, edição, validação, saída e retorno na próxima série");

  await preencher("35", "10");
  await clicar("sair-imersao");
  await escolher("desativado", "completo");
  const balao = page.locator(".balao-imersao");
  const antes = await balao.boundingBox();
  if (await page.evaluate(() => navigator.maxTouchPoints > 0)) {
    const caixa = await id("concluir-imersao").boundingBox();
    const toque = () => page.touchscreen.tap(caixa.x + caixa.width / 2, caixa.y + caixa.height / 2);
    await toque();
    await toque();
  } else await id("concluir-imersao").dblclick();
  const depois = await balao.boundingBox();
  exigir(await id("tempo-serie").isHidden(), "O descanso não deve mostrar o tempo da série");
  exigir(Math.abs(antes.y - depois.y) <= 1 && antes.height === depois.height, "O balão mudou de posição");
  exigir((await treino()).cronometros.fase === "descanso" && await id("volume-total").textContent() === "690" &&
    (await id("proxima-imersao").textContent()).includes("Remada unilateral"), "Toque duplo alterou a próxima etapa");
  await avancar(13000);
  await clicar("pausa-imersao");
  await avancar(100000);
  exigir(await id("saldo-imersao").textContent() === "01:17" && await id("pausa-imersao").innerText() === "Retomar",
    "A pausa deve congelar o descanso");
  await clicar("sair-imersao");
  exigir(await id("valor-descanso").textContent() === "01:17" && await id("controle-descanso").getAttribute("data-acao") === "retomar",
    "A saída perdeu o tempo ou o estado de pausa");
  await escolher("desativado", "serie");
  exigir(await id("modo-imersao").isVisible(), "Só durante a série não deve abrir no descanso");
  await escolher("serie", "completo");
  await page.reload();
  await clicar("iniciar-treino");
  exigir(await id("saldo-imersao").textContent() === "01:17", "A recarga perdeu a pausa");
  await clicar("pausa-imersao");
  await avancar(2000);
  exigir(await id("saldo-imersao").textContent() === "01:15", "A retomada perdeu o saldo");
  await clicar("iniciar-imersao");
  exigir(await id("nome-imersao").textContent() === nomeLongo &&
    (await treino()).cronometros.descansoMs === 22000, "Falha ao adiantar o próximo exercício");
  casos.push("Imersão completa, toque duplo, posição, pausa, saída, troca, recarga e avanço antecipado");

  await preencher("20", "10");
  async function confirmar(aceitar) {
    const dialogo = await page.waitForEvent("dialog");
    exigir(dialogo.message().startsWith("Finalizar o treino?"), "Confirmação inesperada");
    if (aceitar) await dialogo.accept();
    else await dialogo.dismiss();
  }
  await Promise.all([confirmar(false), clicar("concluir-imersao")]);
  exigir(await id("imersao").isHidden() && (await treino()).cronometros.fase === "pronta" &&
    await id("valor-descanso").textContent() === "00:00" && await id("iniciar-serie").isDisabled(),
    "A última série deixou disponível um intervalo ou uma série inexistente");
  await Promise.all([confirmar(true), clicar("finalizar-ultimo")]);
  const historico = (await treino()).historico;
  exigir(historico.length === 1 && historico[0].volume === 890 && historico[0].descansoMs === 22000,
    "Finalização duplicada ou com totais incorretos");
  await clicar("iniciar-treino");
  exigir((await dados()).preferencias.imersao === "completo", "A escolha não foi preservada");
  await clicar("iniciar-serie");
  exigir(await id("imersao").isVisible() && await id("carga-imersao").inputValue() === "",
    "O treino seguinte deve lembrar apenas o modo e começar com valores limpos");
  casos.push("Última série, cancelamento, confirmação, histórico único e preferência no treino seguinte");

  await preencher("10", "5");
  await clicar("concluir-imersao");
  await avancar(95000);
  exigir(await id("saldo-imersao").textContent() === "00:00" && await id("pausa-imersao").isHidden() &&
    await id("iniciar-imersao").isVisible(), "O descanso vencido deve aguardar a próxima série");
  await clicar("iniciar-imersao");
  const relogio = (await treino()).cronometros;
  exigir(relogio.fase === "atividade" && relogio.ociosoMs === 5000, "A imersão alterou a regra de ociosidade");
  casos.push("Fim natural do descanso preserva o excedente e aguarda início manual");

  await page.setViewportSize({ width: 320, height: 568 });
  await preencher("25,5", "8");
  const posicao = await balao.boundingBox();
  await clicar("concluir-imersao");
  await avancar(9000);
  const intervalo = await balao.boundingBox();
  await clicar("sair-imersao");
  await avancar(3000);
  exigir(await id("valor-descanso").textContent() === "01:18" &&
    (await dados()).preferencias.imersao === "desativado", "A saída interrompeu o descanso em curso");
  await clicar("iniciar-serie");
  exigir(await id("titulo-exercicio").textContent() === nomeLongo &&
    await id("concluir-serie").isEnabled() && (await treino()).cronometros.descansoMs === 102000,
    "Ao sair no descanso, o início normal deve abrir a próxima série pendente");
  await page.locator("#corpo-series input").first().fill("32,5");
  await escolher("desativado", "completo");
  const proximo = await balao.boundingBox();
  exigir(await id("carga-imersao").inputValue() === "32,5" &&
    await id("nome-imersao").textContent() === nomeLongo, "A reentrada perdeu o exercício ou a edição");
  exigir([intervalo, proximo].every(c => Math.abs(posicao.y - c.y) <= 1 && posicao.height === c.height),
    "O nome longo deslocou o balão em 320 px");
  casos.push("Saída no descanso em curso, próximo exercício na tela normal e balão estável em 320 px");
  await clicar("sair-imersao");
  await clicar("anterior-exercicio");
  await page.locator("#corpo-series input").first().focus();
  await escolher("desativado", "serie");
  exigir(await id("imersao").isVisible() && await id("carga-imersao").inputValue() === "32,5" &&
    (await treino()).exercicios[0].series.every(s => s.concluida),
    "Consultar uma série concluída não pode apagar o rascunho nem reabrir um registro");
  casos.push("Ativação após consultar um exercício concluído mantém o rascunho da série pendente");
  await page.evaluate(() => {
    const exercicios = ["Primeiro", "Segundo"].map(nome => ({
      id: nome, nome, dupla: 1,
      series: Array.from({ length: 2 }, () => ({ carga: "10", reps: "8", concluida: false }))
    }));
    localStorage.setItem("periodx.ficha.v1", JSON.stringify({
      treinoDiaId: "par", treinos: [{ id: "par", nome: "Par", etapa: "P", descansoApos: true, exercicios }]
    }));
  });
  await page.reload();
  await clicar("iniciar-treino");
  await escolher("desativado", "completo");
  await clicar("iniciar-imersao");
  for (let n = 1; n <= 2; n++) {
    await avancar(10000);
    exigir(await id("nome-imersao").textContent() === "Primeiro" &&
      await id("posicao-imersao").textContent() === "Série " + n + " de 2", "Rodada incorreta");
    await id("concluir-imersao").dblclick();
    exigir(await id("nome-imersao").textContent() === "Segundo" &&
      await id("tempo-serie").textContent() === "00:00" && (await treino()).cronometros.fase === "atividade",
      "O segundo movimento deve começar imediatamente, uma única vez");
    await avancar(8000);
    if (n === 1) {
      await clicar("concluir-imersao");
      exigir(await id("saldo-imersao").textContent() === "01:30" &&
        (await id("proxima-imersao").textContent()).includes("Primeiro · Série 2"), "Destino incorreto após a dupla");
      await avancar(5000);
      await clicar("iniciar-imersao");
    } else await Promise.all([confirmar(true), clicar("concluir-imersao")]);
  }
  const registro = (await treino()).historico[0];
  exigir(registro.ativoMs === 36000 && registro.descansoMs === 5000 && registro.volume === 320,
    "Totais incorretos após duas rodadas");
  casos.push("Dupla sem intervalo interno, descanso entre rodadas, toque duplo e histórico");
  exigir(!erros.length, erros.join(", "));
  return casos;
}
