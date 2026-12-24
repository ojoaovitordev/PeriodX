async (page) => {
  const chave = "periodx.ficha.v1";
  const conferir = (condicao, mensagem) => {
    if (!condicao) throw new Error(mensagem);
  };
  const casos = [];
  const erros = [];
  page.on("pageerror", erro => erros.push(erro.message));
  await page.clock.setFixedTime(new Date("2026-11-25T15:00:00Z"));
  await page.reload();
  const metricas = page.locator("#metricas-semana");
  const grafico = page.locator("#grafico-evolucao");
  const seletor = page.getByLabel("Exercício da ficha do dia");
  conferir(await metricas.isVisible() && await seletor.isHidden() && await grafico.isHidden() &&
    await page.getByText("Nenhum treino finalizado nesta semana.", { exact: true }).isVisible() &&
    await page.getByText("Finalize seu primeiro treino para ver o volume por dia.").isVisible() &&
    await page.getByRole("link", { name: "Criar minha ficha", exact: true }).getAttribute("href") === "treino.html#criar" &&
    await page.evaluate(chave => localStorage.getItem(chave), chave) === null,
  "A origem vazia precisa explicar os dois estados sem inventar números.");
  casos.push("Resumo e evolução têm estados vazios para quem começa");

  const exercicio = (id, nome) => ({ id, nome, series: [{ carga: "90", reps: "5", concluida: true }] });
  const registro = (id, nome, ...cargas) => ({
    id, nome, series: cargas.map((carga, i) => ({ numero: i + 1, carga, reps: 10 }))
  });
  const catalogo = { treinoDiaId: "hoje", treinos: [
    { id: "hoje", nome: "Costas", atual: "ex1", exercicios: [exercicio("ex1", "Remada")], historico: [
      { nome: "Costas", fim: "2026-11-24T12:00:00Z", volume: 325, duracaoMs: 65000, exercicios: [
        registro("ex1", "Remada", "20,5", "12"), registro("ex2", "Flexão", "0")
      ] },
      { nome: "Costas", fim: "2026-11-20T12:00:00Z", volume: 300, exercicios: [registro("ex1", "Remada", "30")] }
    ] },
    { id: "outra", nome: "Outra ficha", atual: null, exercicios: [exercicio("ex1", "Remada")], historico: [
      { nome: "Outra ficha", fim: "2026-11-23T12:00:00Z", volume: 500, exercicios: [registro("ex1", "Remada", "50")] }
    ] }
  ] };
  const outra = await page.context().newPage();
  await outra.goto(page.url());
  const gravar = valor => outra.evaluate(({ chave, valor }) => localStorage.setItem(chave, valor), { chave, valor });
  const bruto = JSON.stringify(catalogo);
  await gravar(bruto);
  await page.getByText("Tempo registrado em 1 de 2 treinos.").waitFor();
  conferir((await metricas.locator("dd").allTextContents()).join("/") === "2/825 kg/1 min" &&
    (await grafico.locator("li").allTextContents()).length === 7 &&
    (await grafico.locator("li").nth(1).getAttribute("title")).includes("325 kg") &&
    (await page.locator("#data-ultimo-treino").textContent()) === "Ontem",
    "O resumo, o volume diário e o último treino devem usar as datas reais em todas as fichas.");
  await page.getByRole("button", { name: "Ver detalhes" }).click();
  const dialogo = page.getByRole("dialog", { name: "Detalhes da semana" });
  conferir(await dialogo.getByText(/4 séries concluídas/).isVisible() &&
    await dialogo.getByText("Outra ficha").isVisible(), "Os detalhes devem incluir as sessões de todas as fichas.");
  await dialogo.getByRole("button", { name: "Fechar" }).click();
  await page.locator("#detalhes-historico summary").click();
  conferir(await page.getByText(/S1 · 20,5 kg × 10/).isVisible(), "A última ficha por data deve abrir as séries corretas.");
  await page.getByLabel("Indicador de evolução").selectOption("carga");
  conferir((await grafico.locator("li").allTextContents()).length === 2 &&
    (await grafico.locator("li").first().getAttribute("title")).includes("30 kg") &&
    await page.getByText("-9,5 kg entre a primeira e a última sessão exibidas.").isVisible(),
  "O gráfico deve comparar máximos em ordem cronológica sem misturar fichas.");
  casos.push("Dados de outra aba atualizam resumo semanal e evolução real");

  await seletor.focus();
  await seletor.press("End");
  await page.getByText("Registre outra sessão para comparar as cargas.").waitFor();
  conferir(await grafico.locator("li").count() === 1 && (await grafico.locator("li").getAttribute("title")).endsWith(" · 0 kg"),
    "Uma sessão com carga zero é um ponto real e ainda não permite comparação.");
  for (const width of [320, 360, 390, 414, 430, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 760 });
    conferir(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      "Os indicadores precisam caber em " + width + " px.");
  }
  casos.push("Seleção por teclado, carga zero, sessão única e oito larguras de 320 a 1440 px");

  await gravar("{");
  await page.locator("#aviso-semana").getByText("Resumo semanal indisponível.").waitFor();
  conferir(await metricas.isHidden() && await grafico.locator("li").count() === 0 &&
    await page.getByText("Evolução indisponível.").isVisible() &&
    await page.locator("#iniciar-treino-home").getAttribute("href") === null &&
    await page.evaluate(chave => localStorage.getItem(chave), chave) === "{",
  "Uma falha de leitura deve retirar os indicadores antigos e preservar o original.");
  await outra.close();
  conferir(!erros.length, erros.join("\n"));
  casos.push("Falha de leitura remove métricas antigas e preserva os dados");
  return casos;
}
