async (principal) => {
  const origem = new URL(principal.url()).origin;
  const page = await principal.context().newPage();
  const erros = [];
  const casos = [];
  const larguras = [320, 360, 390, 414, 430, 768, 1024, 1440];
  page.setDefaultTimeout(6000);
  page.on("pageerror", erro => erros.push(erro.message));
  page.on("console", evento => { if (evento.type() === "error") erros.push(evento.text()); });
  page.on("response", resposta => {
    if (resposta.status() >= 400) erros.push(resposta.status() + " " + resposta.url());
  });
  const id = nome => page.locator("#" + nome);
  const botao = nome => page.getByRole("button", { name: nome, exact: true });
  const dados = () => page.evaluate(() => JSON.parse(localStorage.getItem("periodx.ficha.v1")));
  function exigir(condicao, mensagem) { if (!condicao) throw new Error(mensagem); }

  async function conferirLarguras(tela) {
    for (const width of larguras) {
      await page.setViewportSize({ width, height: 844 });
      const dimensoes = await page.evaluate(() => ({
        viewport: innerWidth, pagina: document.documentElement.scrollWidth,
        tabela: document.querySelector(".tabela-series")?.getBoundingClientRect().right || 0
      }));
      exigir(dimensoes.pagina <= width && dimensoes.tabela <= width + 1,
        tela + " ultrapassou a largura de " + width + " px.");
    }
    await page.setViewportSize({width:390, height:844});
  }

  await principal.clock.install({ time: new Date("2026-11-25T15:00:00Z") });
  await principal.clock.pauseAt(new Date("2026-11-25T15:01:00Z"));
  await page.goto(origem);
  exigir((await dados()).treinos.length === 3, "Catálogo de teste indisponível.");
  await conferirLarguras("Home");
  await page.getByRole("link", {name:"Ver treino do dia"}).click();
  await conferirLarguras("Treino");
  const card = id("ficha-expansivel");
  const resumo = id("resumo-ficha");
  const itens = card.locator(":scope > .lista-exercicios > li");
  exigir(await page.getByRole("tab").count() === 2 && !await card.evaluate(el => el.open) &&
    await itens.first().isHidden(),
    "A preparação deve abrir com duas abas e o card recolhido.");
  await resumo.press("Enter");
  await itens.first().waitFor({ state: "visible" });
  const itensRenderizados = await itens.allInnerTexts();
  exigir(itensRenderizados.length === 7 && itensRenderizados[0].includes("1. Puxada alta") &&
    itensRenderizados.at(-1).includes("7. Rosca martelo na polia"),
    "O card deve apresentar os sete exercícios da ficha na ordem prescrita.");
  await itens.first().getByRole("button").click();
  await botao("Fechar guia").click();
  exigir(await card.evaluate(el => el.open), "Consultar o guia deve manter o card aberto.");
  await resumo.click();
  await botao("Editar ficha do dia").click();
  await botao("Cancelar").click();
  exigir(!await card.evaluate(el => el.open) && await id("editar-do-dia").evaluate(el => el === document.activeElement),
    "O lápis deve editar sem expandir a ficha e recuperar o foco ao fechar.");
  casos.push("Card recolhido, expansão por teclado, consulta da lista e lápis com retorno independente");
  await page.getByRole("tab", {name:"Meus treinos"}).click();
  await botao("Personalizar Costas e Bíceps").click();
  const editor = page.getByRole("dialog");
  const linhas = editor.locator(".exercicio-editor");
  const segundoNome = await linhas.nth(1).getByLabel("Nome do exercício").inputValue();
  await editor.getByLabel("Nome da ficha").fill("Ficha do percurso");
  await linhas.nth(1).locator(".menu-exercicio summary").click();
  await linhas.nth(1).getByRole("button", {name:"Subir exercício"}).press("Enter");
  await botao("Salvar ficha").click();
  await page.getByRole("tab", {name:"Treino do dia"}).click();
  await id("resumo-ficha").click();
  await page.locator(".lista-exercicios > li").first().waitFor({ state: "visible" });
  exigir((await page.locator(".lista-exercicios > li").first().innerText()).includes(segundoNome),
    "O treino do dia deve refletir a ordem salva em Meus treinos.");
  await page.getByRole("navigation", {name:"Navegação principal"}).getByRole("link", {name:"Início"}).click();
  exigir(await page.locator(".home-treino-nome").innerText() === "Ficha do percurso",
    "A Home precisa ler o plano editado.");
  await id("iniciar-treino-home").click();
  await id("area-sessao").waitFor({state:"visible"});
  exigir(await id("titulo-exercicio").innerText() === segundoNome, "O CTA da Home deve iniciar na ordem salva.");
  casos.push("Home → Meus treinos → edição por teclado → ficha do dia → início direto da sessão");

  await conferirLarguras("Sessão");
  exigir(await page.locator(".menu-inferior").isHidden(), "O modo de foco deve recolher o menu principal.");
  await id("iniciar-serie").click();
  const primeira = page.locator("#corpo-series tr").first();
  const carga = primeira.getByRole("textbox", {name:/^Carga em kg/});
  const repeticoes = primeira.getByRole("textbox", {name:/^Repetições/});
  await carga.fill("20,5");
  await repeticoes.fill("8");
  await principal.clock.fastForward(3000);
  exigir(await repeticoes.evaluate(campo => campo === document.activeElement), "O relógio tomou o foco de digitação.");
  await primeira.locator(".status-serie").click();
  exigir(await id("volume-total").innerText() === "164", "20,5 kg × 8 deve somar 164 kg.");
  await principal.clock.fastForward(8000);
  await id("controle-descanso").click();
  const saldo = await id("valor-descanso").innerText();
  await principal.clock.fastForward(5000);
  exigir(await id("valor-descanso").innerText() === saldo && saldo === "01:22", "Pausar deve congelar o saldo.");
  await id("controle-descanso").click();
  await principal.clock.fastForward(3000);
  exigir(await id("valor-descanso").innerText() === "01:19", "Retomar deve continuar a contagem.");
  await id("proximo-exercicio").click();
  exigir(await id("titulo-exercicio").innerText() !== segundoNome, "O próximo exercício deve ser exibido.");
  await id("anterior-exercicio").click();
  await page.reload();
  const botaoRetomar = id("iniciar-treino");
  await page.waitForFunction(() => getComputedStyle(document.querySelector("#iniciar-treino")).color === "rgb(255, 255, 255)");
  const contraste = await botaoRetomar.evaluate(botao => {
    const estilo = getComputedStyle(botao);
    const ctx = document.createElement("canvas").getContext("2d");
    function luminancia(cor) {
      ctx.fillStyle = cor;
      ctx.fillRect(0, 0, 1, 1);
      return [...ctx.getImageData(0, 0, 1, 1).data].slice(0, 3)
        .map(valor => valor / 255)
        .map(v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4)
        .reduce((total, v, i) => total + v * [.2126, .7152, .0722][i], 0);
    }
    return { razao: (luminancia(estilo.color) + .05) / (luminancia(estilo.backgroundColor) + .05),
      texto: estilo.color, altura: botao.getBoundingClientRect().height };
  });
  exigir(contraste.texto === "rgb(255, 255, 255)" && contraste.razao >= 4.5 && contraste.altura >= 44,
    "A retomada deve exibir texto branco legível e área de toque confortável.");
  await id("iniciar-treino").click();
  exigir(await carga.inputValue() === "20,5" && await repeticoes.inputValue() === "8" &&
    await id("valor-descanso").innerText() === "01:19", "A retomada precisa conservar exercício, série e descanso.");
  casos.push("Oito larguras, foco no campo, volume decimal, pausa e retomada do descanso e da sessão");

  await botao("Opções da sessão").click();
  const confirmar = page.waitForEvent("dialog").then(async dialogo => {
    exigir(dialogo.type() === "confirm", "Finalizar com séries pendentes exige confirmação.");
    await dialogo.accept();
  });
  await Promise.all([confirmar, id("finalizar-treino").click()]);
  const concluido = await dados();
  const ficha = concluido.treinos.find(f => f.id === concluido.treinoDiaId);
  exigir(ficha.atual === null && ficha.historico.length === 1 && ficha.historico[0].volume === 164,
    "A finalização deve produzir uma sessão e limpar o treino atual após gravar.");
  await page.getByRole("navigation", {name:"Navegação principal"}).getByRole("link", {name:"Início"}).click();
  await page.locator("#detalhes-historico summary").click();
  exigir((await id("resumo-historico").innerText()).includes("164 kg") &&
    await id("total-treinos-semana").innerText() === "1" && await id("volume-semana").innerText() === "164 kg",
    "O histórico e os indicadores devem mostrar a sessão concluída.");
  await page.reload();
  exigir(JSON.stringify(await dados()) === JSON.stringify(concluido) &&
    await page.locator("#grafico-evolucao li").count() === 7, "Recarregar deve preservar histórico e gráfico.");
  exigir(!erros.length, "Erros no navegador: " + erros.join(", "));
  casos.push("Confirmar finalização → abrir histórico → conferir indicadores → recarregar sem duplicar");
  return casos;
}
