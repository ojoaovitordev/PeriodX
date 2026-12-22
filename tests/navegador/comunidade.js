async (principal) => {
  const page = await principal.context().newPage();
  const origem = new URL(principal.url()).origin;
  const nomes = ["Início", "Treino", "Comunidade", "Progressão", "Periodização"];
  const menu = page.getByRole("navigation", { name: "Navegação principal" });
  const link = nome => menu.getByRole("link", { name: nome, exact: true });
  function conferir(condicao, mensagem) {
    if (!condicao) throw new Error(mensagem);
  }

  async function verificarRodape(atual) {
    const itens = menu.getByRole("link");
    const rotulos = (await itens.allTextContents()).map(texto => texto.trim());
    conferir(rotulos.join("|") === nomes.join("|"), "Ordem inesperada no rodapé de " + atual);
    conferir(await menu.locator('[aria-current="page"]').count() === 1 &&
      await link(atual).getAttribute("aria-current") === "page", "Página ativa incorreta em " + atual);
    conferir(await link("Progressão").isDisabled() && await link("Periodização").isDisabled(),
      "Os recursos futuros devem estar identificados como indisponíveis.");

    for (const width of [320, 360, 390, 430]) {
      await page.setViewportSize({ width, height: 740 });
      const dimensoes = await itens.evaluateAll(elementos => elementos.map(elemento => {
        const caixa = elemento.getBoundingClientRect();
        const texto = document.createRange();
        texto.selectNodeContents(elemento.querySelector("span"));
        const rotulo = texto.getBoundingClientRect();
        return { largura: caixa.width, altura: caixa.height,
          cabe: rotulo.left >= caixa.left - 1 && rotulo.right <= caixa.right + 1 };
      }));
      const cabePagina = await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
      conferir(cabePagina && dimensoes.every(item => item.cabe && item.largura >= 44 && item.altura >= 44 &&
        Math.abs(item.largura - dimensoes[0].largura) < 1),
        "Rótulo ou área de toque fora da coluna em " + atual + " a " + width + " px: " + JSON.stringify(dimensoes));
    }
  }

  await page.goto(origem);
  await verificarRodape("Início");
  await link("Comunidade").press("Enter");
  await page.getByRole("heading", { name: "Em desenvolvimento" }).waitFor();
  await verificarRodape("Comunidade");
  await link("Treino").click();
  await verificarRodape("Treino");
  await link("Comunidade").click();
  await link("Início").click();
  conferir(await link("Início").getAttribute("aria-current") === "page", "A volta ao Início falhou.");
  await page.close();
  return ["Rodapé em três páginas com cinco itens, navegação por teclado e toque em 320, 360, 390 e 430 px"];
}
