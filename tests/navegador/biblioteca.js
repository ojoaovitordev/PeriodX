async (principal) => {
  const page = await principal.context().newPage();
  const origem = new URL(principal.url()).origin;
  const casos = [];
  const erros = [];
  page.setDefaultTimeout(6000);
  page.on("pageerror", erro => erros.push(erro.message));
  page.on("response", resposta => {
    if (resposta.status() >= 400) erros.push(resposta.status() + " " + resposta.url());
  });
  const el = id => page.locator("#" + id);
  const botao = nome => page.getByRole("button", { name: nome, exact: true });
  const linhas = el("editar-exercicios").locator(".exercicio-editor");
  const busca = el("buscar-exercicio");
  const resultados = el("exercicios-biblioteca").getByRole("button", { name: /^Selecionar / });
  const ler = () => page.evaluate(() => JSON.parse(localStorage.getItem("periodx.ficha.v1")));
  const exigir = (ok, motivo) => { if (!ok) throw new Error(motivo); };

  async function criarPersonalizado(nome) {
    await botao("Criar exercício personalizado").click();
    await el("nome-personalizado").fill(nome);
    await el("grupo-personalizado").selectOption("Ombros");
    await el("equipamento-personalizado").selectOption("Halter");
    await el("lado-personalizado").selectOption("unilateral");
    await botao("Usar na ficha").click();
  }

  await page.setViewportSize({ width: 320, height: 740 });
  await page.goto(origem + "/treino.html");
  const original = JSON.stringify(await ler());
  await botao("Adicionar ficha").click();
  await el("editar-nome").fill("Circuito de teste");
  await botao("Salvar ficha").click();
  exigir(await el("aviso-editor").innerText() === "Adicione pelo menos um exercício à ficha.",
    "A criação de uma ficha vazia deve receber um aviso.");
  await botao("Adicionar exercício").click();
  exigir(await busca.evaluate(input => input === document.activeElement), "A biblioteca deve abrir na busca.");
  const todas = await resultados.count();
  exigir(todas >= 100 && todas <= 150, "A biblioteca inicial deve ter entre 100 e 150 exercícios.");
  const nomes = await resultados.evaluateAll(botoes => botoes.map(b => b.getAttribute("aria-label")));
  exigir(new Set(nomes).size === todas, "A biblioteca não pode repetir um exercício dos modelos.");
  await busca.fill("puxada alta pronada");
  exigir(await resultados.count() === 1, "O nome alternativo deve encontrar a puxada alta.");
  await botao("Ver guia de Puxada alta").click();
  await el("conteudo-guia").locator("img").first().evaluate(img => img.decode());
  await botao("Fechar guia").click();
  await busca.fill("maquina");
  exigir(await botao("Selecionar Peck deck").isVisible(), "Buscar equipamento deve ignorar acentos.");
  await busca.fill("");
  await el("filtro-grupo").selectOption("Peitoral");
  await el("filtro-equipamento").selectOption("Halter");
  exigir(await resultados.count() === 4, "Combinar os filtros deve exibir quatro exercícios de peitoral com halter.");
  await busca.fill("supino reto");
  exigir(await resultados.count() === 1, "A busca e os dois filtros devem atuar juntos.");
  await busca.fill("inexistente");
  exigir(await el("nenhum-exercicio").isVisible(), "Uma busca vazia deve mostrar o estado correspondente.");
  await busca.fill("supino reto");
  await botao("Selecionar Supino reto com halteres").click();
  await botao("Adicionar exercício").click();
  await busca.fill("supino reto");
  await botao("Selecionar Supino reto com halteres").click();
  exigir(await linhas.count() === 2 &&
    await linhas.nth(0).getAttribute("data-guia-id") === "supino-reto-halteres" &&
    await linhas.nth(1).getAttribute("data-guia-id") === "supino-reto-halteres" &&
    await linhas.nth(0).locator("input[data-id]").getAttribute("data-id") !==
      await linhas.nth(1).locator("input[data-id]").getAttribute("data-id"),
    "Duas ocorrências do mesmo movimento devem manter IDs de linha independentes.");
  await botao("Adicionar exercício").click();
  await criarPersonalizado("Movimento temporário");
  await botao("Cancelar").click();
  exigir(JSON.stringify(await ler()) === original, "Cancelar deve descartar ficha e personalizado provisórios.");
  casos.push("Biblioteca contextual, guias, nomes alternativos, busca por equipamento, filtros combinados e cancelamento");

  await botao("Adicionar ficha").click();
  await el("editar-nome").fill("Circuito de teste");
  await botao("Adicionar exercício").click();
  await criarPersonalizado("Supino reto com barra");
  exigir(await el("nome-personalizado").evaluate(input => !input.validity.valid),
    "Criar um personalizado com nome de movimento existente deve ser impedido.");
  await el("nome-personalizado").fill("Elevação de teste");
  await botao("Usar na ficha").click();
  await botao("Adicionar exercício").click();
  await busca.fill("puxada alta pronada");
  await botao("Selecionar Puxada alta").click();
  const segunda = linhas.nth(1);
  exigir(await linhas.nth(0).locator(".corpo-editor").isHidden() &&
    await segunda.locator(".corpo-editor").isVisible(),
    "Adicionar um exercício deve recolher o anterior e abrir só o novo.");
  exigir(await segunda.getByLabel("Quantidade de séries").innerText() === "4",
    "Exercício adicionado à ficha deve começar com 4 séries.");
  exigir(await segunda.getByText("Ilustração", { exact: true }).isVisible(),
    "Exercício com ilustração disponível deve mostrar a seção Ilustração.");
  await segunda.getByRole("button", { name: "Adicionar série planejada" }).click();
  await segunda.getByLabel("Reps mínimas").fill("9");
  await segunda.getByLabel("Reps máximas").fill("12");
  await segunda.locator(".linha-editor").click();
  await segunda.locator(".menu-exercicio summary").click();
  await segunda.getByRole("button", { name: "Substituir exercício" }).click();
  await busca.fill("prancha frontal");
  await botao("Selecionar Prancha frontal").click();
  exigir(await segunda.getByLabel("Quantidade de séries").innerText() === "5" &&
    await segunda.getByLabel("Reps mínimas").inputValue() === "9" &&
    await segunda.getByLabel("Reps máximas").inputValue() === "12",
    "A substituição deve manter a prescrição da linha.");
  exigir(await segunda.getByText("Ilustração", { exact: true }).isHidden(),
    "Sem ilustração disponível, a seção Ilustração deve ficar escondida.");
  await segunda.getByRole("button", { name: "Remover série planejada" }).click();
  await segunda.locator(".linha-editor").click();
  await segunda.locator(".menu-exercicio summary").click();
  await segunda.getByRole("button", { name: "Subir exercício" }).press("Enter");
  await botao("Salvar ficha").click();
  const salvo = await ler();
  const ficha = salvo.treinos.find(t => t.nome === "Circuito de teste");
  const [prancha, proprio] = ficha.exercicios;
  const item = salvo.personalizados[0];
  exigir(salvo.personalizados.length === 1 && item.custom && item.grupo === "Ombros" &&
    item.equipamento === "Halter" && item.unilateral && item.id === proprio.guiaId,
    "Salvar deve gravar o personalizado e vincular seu ID à ficha.");
  exigir(prancha.guiaId === "prancha" && prancha.series.length === 4 &&
    prancha.repeticoes.min === 9 && prancha.repeticoes.max === 12 && ficha.exercicios.length === 2,
    "A ficha deve persistir ordem, vínculo e prescrição após substituir.");
  await botao("Duplicar Circuito de teste").click();
  const duplicado = (await ler()).treinos.find(t => t.nome === "Circuito de teste (cópia)");
  exigir(duplicado && duplicado.id !== ficha.id && duplicado.exercicios.length === ficha.exercicios.length &&
    duplicado.exercicios.every((ex, i) => ex.id !== ficha.exercicios[i].id &&
      ex.guiaId === ficha.exercicios[i].guiaId && ex.series.every(s => !s.carga && !s.reps && !s.concluida)),
    "Duplicar deve criar uma ficha limpa com IDs de ocorrência próprios.");
  const confirmarExclusao = page.waitForEvent("dialog").then(dialogo => dialogo.accept());
  await Promise.all([confirmarExclusao, botao("Excluir Circuito de teste (cópia)").click()]);
  exigir(!(await ler()).treinos.some(t => t.id === duplicado.id),
    "Excluir com confirmação deve remover somente a cópia escolhida.");
  casos.push("Ficha nova, validação de nome duplicado, personalizado local, substituição, prescrição e reordenação");

  await page.reload();
  await botao("Editar ficha do dia").click();
  await botao("Adicionar exercício").click();
  await busca.fill("elevacao de teste");
  exigir(await resultados.count() === 1, "O personalizado deve ficar disponível uma vez em outras fichas.");
  await botao("Selecionar Elevação de teste").click();
  await botao("Salvar ficha").click();
  const diaEditado = await ler();
  exigir(diaEditado.personalizados.length === 1 &&
    diaEditado.treinos.find(t => t.id === diaEditado.treinoDiaId).exercicios.at(-1).guiaId === item.id,
    "Outra ficha deve reutilizar o ID do personalizado.");
  await botao("Editar ficha do dia").click();
  await linhas.last().locator(".menu-exercicio summary").click();
  await linhas.last().getByRole("button", { name: "Remover exercício" }).click();
  await botao("Salvar ficha").click();
  const aposRemover = await ler();
  exigir(aposRemover.personalizados.length === 1 &&
    aposRemover.treinos.find(t => t.id === ficha.id).exercicios[1].guiaId === item.id &&
    !aposRemover.treinos.find(t => t.id === aposRemover.treinoDiaId).exercicios.some(ex => ex.guiaId === item.id),
    "Remover da ficha do dia deve preservar o personalizado e a composição das outras fichas.");
  exigir(await page.evaluate(() => document.activeElement.id === "editar-do-dia"),
    "Salvar pelo lápis do dia deve devolver o foco ao lápis.");
  exigir(!erros.length, "Erros de navegador: " + erros.join(", "));
  casos.push("Persistência, reutilização entre fichas, remoção independente e retorno do foco ao lápis");
  await page.close();
  return casos;
}
