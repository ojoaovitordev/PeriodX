async (principal) => {
  // O CLI monitora as confirmações nativas da aba principal. Exercite-as em outra aba.
  const origem = new URL(principal.url()).origin;
  const page = await principal.context().newPage();
  const urlTreino = origem + "/treino.html";
  const chave = "periodx.ficha.v1";
  const casos = [];
  const falhas = [];
  const erros = [];
  page.setDefaultTimeout(6000);
  page.on("pageerror", erro => erros.push(erro.message));
  const elemento = id => page.locator("#" + id);
  const botao = nome => page.getByRole("button", { name: nome, exact: true });
  const linha = numero => elemento("corpo-series").getByRole("row").nth(numero - 1);
  const carga = numero => linha(numero).getByRole("textbox", { name: /^Carga em kg/ });
  const reps = numero => linha(numero).getByRole("textbox", { name: /^Repetições/ });
  const status = numero => botao(`Série ${numero} concluída`);
  const editor = page.getByRole("dialog");
  const linhasEditor = editor.locator(".exercicio-editor");
  const campoNome = numero => linhasEditor.nth(numero).getByLabel("Nome do exercício");
  const ler = aba => aba.evaluate(chave => localStorage.getItem(chave), chave);

  function conferir(condicao, mensagem) {
    if (!condicao) throw new Error(mensagem);
  }
  async function foco(seletor) {
    return page.evaluate(seletor => document.activeElement.matches(seletor), seletor);
  }
  function responderConfirmacao(aba, aceitar, texto) {
    const confirmado = aba.waitForEvent("dialog").then(async dialogo => {
      const mensagem = dialogo.message();
      if (aceitar) await dialogo.accept();
      else await dialogo.dismiss();
      conferir(mensagem.includes(texto), "Confirmação inesperada: " + mensagem);
    });
    return confirmado;
  }
  async function preencher(numero, peso, repeticoes) {
    await carga(numero).fill(peso);
    await reps(numero).fill(repeticoes);
  }

  await page.setViewportSize({ width: 1024, height: 768 });
  await page.goto(urlTreino);
  conferir(JSON.parse(await ler(page)).treinos.length === 3, "Fichas isoladas não carregadas.");
  await botao("Iniciar treino do dia").press("Enter");
  conferir(await foco("#titulo-sessao"), "Iniciar com Enter precisa focar o título da sessão.");
  conferir(await elemento("preparacao").isHidden() && await status(1).isDisabled(),
    "Abrir a sessão deve recolher a preparação e aguardar a primeira série.");
  await botao("Iniciar primeira série").press("Enter");
  await status(1).click();
  conferir(await foco("#corpo-series input[data-campo=carga]"), "Série inválida deve focar a carga.");
  conferir(await carga(1).getAttribute("aria-invalid") === "true", "A carga inválida precisa ser identificada.");
  await preencher(1, "20,5", "10");
  await status(1).press("Space");
  conferir((await elemento("volume-total").textContent()) === "205", "O volume deve aceitar carga decimal.");
  await botao("Adicionar série").click();
  conferir(await linha(4).count() === 1 && await carga(4).inputValue() === "", "A série adicional deve começar vazia.");
  await preencher(4, "35", "8");
  await botao("Duplicar última série").click();
  conferir(await carga(5).inputValue() === "35" && await reps(5).inputValue() === "8" &&
    await status(5).getAttribute("aria-pressed") === "false", "Duplicar deve copiar valores e manter a série pendente.");
  await botao("Próximo exercício").click();
  await botao("Iniciar próxima série").click();
  await preencher(1, "30", "8");
  await status(1).click();
  await preencher(2, "50", "10");
  await botao("Voltar à ficha").click();
  conferir(await foco("#resumo-ficha") && await elemento("area-sessao").isHidden(), "Voltar deve recolher a sessão e focar a ficha.");
  await page.reload();
  await botao("Continuar treino do dia").click();
  conferir(await elemento("titulo-exercicio").textContent() === "Remada cavalinho máquina" &&
    await carga(1).inputValue() === "30" && await status(1).getAttribute("aria-pressed") === "true" &&
    await elemento("volume-total").textContent() === "445", "Recarregar deve preservar exercício, séries e volume.");
  casos.push("Sessão por teclado, validação, adição, duplicação, navegação e retomada em 1024 px");

  await botao("Exercício anterior").click();
  await botao("Voltar à ficha").click();
  await botao("Editar ficha do dia").click();
  await linhasEditor.first().locator(".linha-editor").click();
  await linhasEditor.nth(1).scrollIntoViewIfNeeded();
  const alca = await linhasEditor.first().locator(".alca-arraste").boundingBox();
  const alvo = await linhasEditor.nth(1).boundingBox();
  await page.mouse.move(alca.x + alca.width / 2, alca.y + alca.height / 2);
  await page.mouse.down();
  await page.mouse.move(alvo.x + alvo.width / 2, alvo.y + alvo.height / 2, { steps: 10 });
  await page.mouse.up();
  conferir(await campoNome(0).inputValue() === "Remada cavalinho máquina", "Arrastar pela alça deve mudar a ordem.");
  await linhasEditor.nth(1).locator(".menu-exercicio summary").click();
  await linhasEditor.nth(1).getByRole("button", { name: "Subir exercício" }).press("Enter");
  conferir(await campoNome(0).inputValue() === "Puxada alta", "O botão Subir deve reordenar por teclado.");
  await linhasEditor.first().locator(".menu-exercicio summary").click();
  await linhasEditor.first().getByRole("button", { name: "Remover exercício" }).press("Enter");
  if (!await foco("#editar-exercicios .linha-editor")) falhas.push("Remover o exercício pelo teclado deixa o foco fora dos campos restantes.");
  const antesRemocao = await ler(page);
  await botao("Cancelar").click();
  conferir(await ler(page) === antesRemocao && await editor.isHidden(), "Cancelar a edição deve preservar a ficha.");
  await botao("Editar ficha do dia").click();
  await linhasEditor.first().locator(".linha-editor").click();
  await linhasEditor.first().locator(".menu-exercicio summary").click();
  await linhasEditor.first().getByRole("button", { name: "Remover exercício" }).press("Enter");
  await botao("Salvar ficha").click();
  const adiada = JSON.parse(await ler(page)).treinos.find(t => t.id === "costas");
  conferir(adiada.exercicios.length === 7 && adiada.proximoPlano.exercicios.length === 6,
    "A exclusão durante uma sessão deve alterar apenas o plano seguinte.");
  await page.reload();
  await botao("Continuar treino do dia").click();
  conferir(await elemento("titulo-exercicio").textContent() === "Puxada alta" &&
    await elemento("posicao-exercicio").textContent() === "1 de 7" && await carga(1).inputValue() === "20,5",
    "O exercício removido do plano futuro precisa continuar na sessão em andamento.");
  await botao("Próximo exercício").click();
  conferir(await carga(1).inputValue() === "30", "A outra série precisa continuar disponível.");
  casos.push("Reordenação por arraste e teclado, cancelamento e preservação da sessão ao editar a ficha");

  await elemento("guia-atual").getByRole("img", { name: /^Remada cavalinho/ }).evaluate(img => img.decode());
  await botao("Voltar à ficha").click();
  await botao("Editar ficha do dia").click();
  const primeira = linhasEditor.first();
  await primeira.getByText("Ilustração", { exact: true }).click();
  const arquivo = primeira.locator("input[type=file]");
  const imagemValida = Buffer.from(await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 2;
    canvas.getContext("2d").fillRect(0, 0, 2, 2);
    return canvas.toDataURL("image/png").split(",")[1];
  }), "base64");
  await arquivo.setInputFiles({ name: "invalida.png", mimeType: "image/png", buffer: Buffer.from("invalida") });
  await editor.getByText("Escolha uma imagem PNG, JPEG ou WebP válida.").waitFor();
  await arquivo.setInputFiles({ name: "guia.png", mimeType: "image/png", buffer: imagemValida });
  await primeira.getByRole("img", { name: /^Ilustração personalizada/ }).waitFor();
  await botao("Salvar ficha").click();
  await page.reload();
  await elemento("resumo-ficha").click();
  await elemento("ficha-expansivel").getByRole("button", { name: /1\. Remada cavalinho/ }).click();
  await elemento("guia-exercicio").getByRole("img", { name: /^Ilustração personalizada/ }).evaluate(img => img.decode());
  await botao("Fechar guia").click();
  casos.push("Ilustração padrão, rejeição de imagem inválida e persistência de imagem própria no plano futuro");

  await botao("Editar ficha do dia").click();
  await primeira.getByText("Ilustração", { exact: true }).click();
  await page.evaluate(() => {
    const decode = HTMLImageElement.prototype.decode;
    const pendente = new Promise(resolve => {
      window.liberarDecodificacaoDeTeste = () => {
        HTMLImageElement.prototype.decode = decode;
        resolve();
      };
    });
    HTMLImageElement.prototype.decode = function () {
      return pendente.then(() => decode.call(this));
    };
  });
  await arquivo.setInputFiles({ name: "substituta.png", mimeType: "image/png", buffer: imagemValida });
  await botao("Salvar ficha").click();
  await editor.getByText("Aguarde o carregamento da imagem.").waitFor();
  await primeira.getByRole("button", { name: "Remover imagem própria" }).click();
  await page.evaluate(() => window.liberarDecodificacaoDeTeste());
  await botao("Salvar ficha").click();
  if (await editor.isVisible()) {
    falhas.push("Remover uma imagem durante a leitura de outra bloqueia o salvamento da ficha.");
    await botao("Cancelar").click();
  }
  await botao("Continuar treino do dia").click();
  await elemento("guia-atual").getByRole("img", { name: /^Remada cavalinho/ }).evaluate(img => img.decode());
  casos.push("Cancelamento do carregamento de uma imagem própria");

  const home = await page.context().newPage();
  await home.goto(origem + "/index.html");
  const antesFinalizacao = await ler(page);
  await botao("Opções da sessão").click();
  await Promise.all([
    responderConfirmacao(page, false, "Finalizar o treino?"),
    botao("Finalizar treino").click()
  ]);
  conferir(await ler(page) === antesFinalizacao, "Cancelar a finalização deve preservar a sessão.");
  await botao("Opções da sessão").click();
  await Promise.all([
    responderConfirmacao(page, true, "Finalizar o treino?"),
    botao("Finalizar treino").click()
  ]);
  conferir(await elemento("area-sessao").isHidden() && await foco("#ritmo-resumo button"), "Finalizar deve recolher a sessão e focar o resumo.");
  conferir((await elemento("resumo-historico").textContent()).includes("2 séries · 445 kg"), "O histórico deve preservar as duas séries concluídas no plano original.");
  await home.locator("#detalhes-historico summary").click();
  await home.locator("#resumo-historico").filter({ hasText: /2 séries · 445 kg/ }).waitFor();
  conferir(await home.getByText("S1 · 30 kg × 8").isVisible(), "A Home aberta deve receber o histórico da outra aba.");
  await page.reload();
  await botao("Iniciar treino do dia").click();
  conferir(await carga(1).inputValue() === "" && await carga(2).inputValue() === "" &&
    (await elemento("resumo-sessao-anterior").textContent()) === "30 kg × 8" &&
    (await elemento("posicao-exercicio").textContent()) === "1 de 6", "Nova sessão deve ter campos vazios e a carga anterior.");
  casos.push("Cancelamento, finalização, histórico na ficha e na Home, e comparação com a sessão anterior");

  for (const largura of [320, 400, 1024]) {
    await page.setViewportSize({ width: largura, height: 760 });
    await home.setViewportSize({ width: largura, height: 760 });
    const cabe = aba => aba.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
    conferir(await cabe(page) && await cabe(home), `A página não deve rolar na horizontal em ${largura} px.`);
    await botao("Voltar à ficha").click();
    await botao("Editar ficha do dia").click();
    const caixa = await editor.boundingBox();
    conferir(caixa.x >= 0 && caixa.x + caixa.width <= largura, `O editor precisa caber em ${largura} px.`);
    await page.keyboard.press("Escape");
    conferir(await editor.isHidden() && await foco("#editar-do-dia"), "Escape deve fechar e devolver o foco ao lápis.");
    await botao("Continuar treino do dia").click();
  }
  casos.push("Home, treino e editor em 320, 400 e 1024 px");

  await preencher(1, "20", "8");
  await botao("Iniciar primeira série").click();
  await status(1).click();
  const outra = await page.context().newPage();
  outra.setDefaultTimeout(6000);
  await outra.goto(urlTreino);
  await outra.getByRole("button", { name: "Continuar treino do dia" }).click();
  await preencher(2, "27", "6");
  const novoSalvo = await ler(page);
  await outra.getByRole("button", { name: "Opções da sessão" }).click();
  await Promise.all([
    responderConfirmacao(outra, true, "Finalizar o treino?"),
    outra.getByRole("button", { name: "Finalizar treino" }).click()
  ]);
  await outra.getByText(/A ficha salva mudou em outra aba/).first().waitFor();
  conferir(await ler(outra) === novoSalvo && await outra.locator("#area-sessao").isVisible() &&
    await outra.getByRole("textbox", { name: /^Carga em kg, série 1,/ }).inputValue() === "20", "Conflito deve preservar as séries na tela e a nova gravação.");
  await outra.close();
  casos.push("Bloqueio de sobrescrita e de limpeza das séries quando outra aba grava");

  await botao("Voltar à ficha").click();
  await botao("Editar ficha do dia").click();
  await editor.getByLabel("Nome da ficha").fill("Ficha de regressão");
  await botao("Salvar ficha").click();
  await home.getByText("Ficha de regressão", { exact: true }).waitFor();
  const valido = await ler(page);
  await page.evaluate(chave => localStorage.setItem(chave, "{"), chave);
  await home.locator("#aviso-historico").filter({ hasText: /Não foi possível ler os dados locais/ }).waitFor();
  conferir(await home.locator("#detalhes-historico").isHidden(), "A Home deve ocultar detalhes quando os dados ficam inválidos.");
  if (await home.getByText("Ficha de regressão", { exact: true }).isVisible() ||
      (await home.locator("#nome-ultimo-treino").textContent()) !== "") {
    falhas.push("A Home conserva o nome e o título de histórico antigos quando a leitura falha.");
  }
  await page.reload();
  await elemento("aviso-save").waitFor();
  conferir(await elemento("iniciar-treino").isHidden(), "Sem catálogo válido não se oferece ficha fictícia.");
  conferir(await ler(page) === "{", "A tela de erro não pode sobrescrever o original inválido.");
  await page.evaluate(({ chave, valido }) => localStorage.setItem(chave, valido), { chave, valido });
  await page.reload();
  await botao("Continuar treino do dia").click();
  conferir(await elemento("aviso-save").isHidden() && await carga(1).inputValue() === "20", "Dados válidos repostos precisam voltar a abrir.");
  await home.close();
  casos.push("Aviso e preservação de dados inválidos, com recuperação após recarregar");

  conferir(erros.length === 0, "Erros JavaScript no navegador: " + erros.join(", "));
  conferir(falhas.length === 0, falhas.join("\n"));
  return casos;
}
