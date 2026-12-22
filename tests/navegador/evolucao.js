async (principal) => {
  const origem = new URL(principal.url()).origin;
  const page = await principal.context().newPage();
  const chave = "periodx.ficha.v1";
  const casos = [], erros = [];
  const id = nome => page.locator("#" + nome);
  const linha = n => id("corpo-series").locator("tr").nth(n - 1);
  const carga = n => linha(n).locator('[data-campo="carga"]');
  const reps = n => linha(n).locator('[data-campo="reps"]');
  const menos = linha(1).getByRole("button", { name: /^Diminuir repetições, série 1, Puxada alta/ });
  const mais = linha(1).getByRole("button", { name: /^Aumentar repetições, série 1, Puxada alta/ });
  const ler = () => page.evaluate(chave => localStorage.getItem(chave), chave);
  const ref = () => id("resumo-sessao-anterior").textContent();
  const hoje = () => id("resumo-hoje").textContent();
  const texto = () => id("diferenca-serie").textContent();
  const conferir = (ok, motivo) => { if (!ok) throw new Error(motivo); };
  const gravar = valor => page.evaluate(([chave, valor]) => localStorage.setItem(chave, valor), [chave, valor]);
  page.setDefaultTimeout(6000);
  page.on("pageerror", e => erros.push(e.message));
  page.on("request", req => {
    if (req.method() !== "GET" || !req.url().startsWith(origem + "/") || req.url().includes("?")) erros.push(req.url());
  });
  await page.goto(origem + "/treino.html");
  await id("iniciar-treino").click();
  conferir(!await ref() && (await texto()).includes("Sem registro"), "Primeiro treino sem referência");
  const dados = JSON.parse(await ler());
  const ficha = dados.treinos[0];
  const ex = ficha.exercicios[0];
  const repetido = { ...ex, id: "segundo" };
  const novo = { ...ex, id: "novo" };
  ficha.exercicios = [ex, repetido, novo];
  const serie = (numero, carga, reps) => ({ numero, carga, reps });
  const registro = (exercicio, ...series) => ({ ...exercicio, series });
  const sessao = (nome, dia, volume, ...exercicios) => ({
    nome, fim: "2025-06-0" + dia + "T15:00:00Z", volume, exercicios
  });
  ficha.historico = [
    sessao(ficha.nome, 1, 970, registro(ex, serie(2, "35", 10), serie(1, "40", 8)),
      registro(repetido, serie(1, "30", 10))),
    sessao(ficha.nome, 2, 400, registro(repetido, serie(1, "50", 8)))
  ];
  dados.treinos[1].historico = [sessao("Outra rotina", 3, 600, registro(ex, serie(1, "60", 10)))];
  const antigo = JSON.stringify(ficha.historico);
  await gravar(JSON.stringify(dados));
  await page.reload();
  await id("iniciar-treino").click();
  await id("iniciar-serie").click();
  conferir(await ref() === "40 kg × 8" && !await reps(1).inputValue(), "Referência de outra sessão ou campo preenchido");
  await carga(1).fill("40");
  await reps(1).fill("9");
  const uma = "Uma repetição a mais com a mesma carga.";
  const empate = "Mesma carga e mesmas 8 repetições.";
  conferir(await texto() === uma && await hoje() === "40 kg × 9", "Aumento");
  for (const [botao, resultado] of [[menos, empate], [menos, "Uma repetição a menos com a mesma carga."],
    [mais, empate], [mais, uma]]) {
    await botao.click();
    conferir(await hoje() === "40 kg × " + await reps(1).inputValue() &&
      await carga(1).inputValue() === "40" && !await reps(2).inputValue(), "Só muda a repetição em foco");
    conferir(await texto() === resultado && await ref() === "40 kg × 8", "Passo ou referência incorretos");
  }
  await menos.press("Space");
  await mais.press("Enter");
  conferir(await texto() === uma && await mais.evaluate(b => b === document.activeElement), "Teclado ou foco");
  for (const width of [320, 360, 390, 1024]) {
    await page.setViewportSize({ width, height: 820 });
    const ok = await page.evaluate(() => {
      const controles = [...document.querySelectorAll("#corpo-series input, #corpo-series button")];
      return document.documentElement.scrollWidth <= innerWidth && controles.every((el, i) => {
        const r = el.getBoundingClientRect();
        return r.width >= 44 && r.height >= (el.matches("input") ? 48 : 44) && r.right <= innerWidth &&
          (!i || controles[i - 1].closest("tr") !== el.closest("tr") || controles[i - 1].getBoundingClientRect().right <= r.left + .1);
      });
    });
    await page.locator(".cartao-exercicio").screenshot({ path: "output/playwright/comparador-" + width + ".png" });
    conferir(ok, "Largura ou sobreposição em " + width + ": " + await linha(1).evaluate(l =>
      [...l.querySelectorAll("button,input")].map(el => el.getBoundingClientRect().width).join("/")));
  }
  casos.push("Referência equivalente, digitação, quatro passos, foco, teclado e alvos em 320, 360, 390 e 1024 px");
  await carga(1).fill("42,5");
  await reps(1).fill("7");
  conferir(await texto() === "2,5 kg a mais e uma repetição a menos.", "Mudança conjunta");
  await reps(1).fill("0");
  conferir(await hoje() === "42,5 kg × —" && await id("diferenca-serie").getAttribute("data-estado") === "erro",
    "O resumo não pode apresentar um valor inválido como realizado");
  conferir(await mais.isDisabled() && !(await texto()).includes("a menos"), "Valor inválido");
  await reps(1).fill("");
  await mais.click();
  conferir(await menos.isDisabled() && await reps(1).inputValue() === "1", "Mínimo");
  await reps(1).fill("30");
  await mais.click();
  conferir(await reps(1).inputValue() === "31", "Acima de 30");
  await carga(1).fill("40");
  await reps(1).fill("9");
  await reps(2).focus();
  conferir(await hoje() === "— kg × —" && await id("titulo-hoje").textContent() === "Hoje · Série 2",
    "Resumo da série anterior ficou na tela");
  await carga(2).fill("35");
  await linha(2).locator(".passo-reps").last().click();
  conferir(await hoje() === "35 kg × 1" && await ref() === "35 kg × 10" && await reps(1).inputValue() === "9",
    "Incremento em outra série");
  await reps(2).fill("");
  await carga(2).fill("");
  casos.push("Resumos simultâneos, isolamento de linhas, troca de série e descarte de valores inválidos");
  conferir(await ref() === "35 kg × 10" && (await texto()).startsWith("Preencha"), "Mudança de série");
  await id("adicionar-serie").click();
  conferir(!await ref() && (await texto()).includes("Sem registro"), "Série extra");
  await id("proximo-exercicio").click();
  conferir(await ref() === "50 kg × 8", "Segunda ocorrência");
  await id("proximo-exercicio").click();
  await id("ultima-sessao-exercicio").locator("summary").click();
  conferir(!await ref() && (await id("registro-anterior").innerText()).includes("Outra rotina"), "Substituição e outra ficha");
  casos.push("Mudança de peso, valores inválidos, mínimo, 31 repetições, série extra, repetição, substituição e outra ficha");
  await id("anterior-exercicio").click();
  await id("anterior-exercicio").click();
  await id("concluir-serie").click();
  conferir(await id("volume-total").textContent() === "360" && await ref() === "35 kg × 10", "Conclusão e avanço");
  await mais.click();
  conferir(await id("volume-total").textContent() === "0" && await id("finalizar-treino").isDisabled(), "Reconfirmação");
  await menos.click();
  await page.reload();
  await id("iniciar-treino").click();
  conferir(await texto() === uma && await reps(1).inputValue() === "9" && await hoje() === "40 kg × 9", "Retomada");
  await id("iniciar-serie").click();
  await id("concluir-serie").click();
  await reps(2).fill("11");
  await carga(2).fill("35");
  const antes = await ler();
  await page.evaluate(() => {
    const salvar = Storage.prototype.setItem;
    window.recuperarTeste = () => { Storage.prototype.setItem = salvar; };
    Storage.prototype.setItem = () => { throw new DOMException("Quota", "QuotaExceededError"); };
  });
  await id("opcoes-sessao").locator("summary").click();
  page.on("dialog", dialogo => dialogo.accept());
  await id("finalizar-treino").click();
  conferir(await ler() === antes && await id("area-sessao").isVisible() && await id("aviso-save").isVisible(), "Falha de gravação");
  await page.evaluate(() => window.recuperarTeste());
  await id("opcoes-sessao").locator("summary").click();
  await id("finalizar-treino").click();
  const resultado = JSON.parse(await ler()).treinos[0].historico;
  conferir(JSON.stringify(resultado.slice(0, -1)) === antigo && resultado.at(-1).volume === 360 &&
    resultado.at(-1).exercicios[0].series.length === 1, "Integridade do histórico");
  conferir((await id("detalhes-historico").innerText()).includes(uma), "Comparação ao finalizar");
  casos.push("Edição, retomada, falha de gravação recuperável e histórico imutável com apenas séries confirmadas");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await id("iniciar-treino").click();
  await id("iniciar-serie").click();
  await carga(2).fill("0");
  await reps(2).fill("12");
  conferir(!await ref() && (await texto()).includes("Sem registro"), "Não preencher lacuna com sessão antiga");
  conferir(await mais.evaluate(b => getComputedStyle(b).transitionDuration === "0s"), "Movimento reduzido");
  await id("concluir-serie").press("Enter");
  conferir(await linha(2).locator(".status-serie").getAttribute("aria-pressed") === "true" &&
    await linha(1).locator(".status-serie").getAttribute("aria-pressed") === "false", "Confirmar somente a linha selecionada");
  casos.push("Lacuna sem recuo, movimento reduzido e confirmação por teclado da segunda série com carga zero");
  await page.goto(origem + "/index.html");
  await page.setViewportSize({ width: 390, height: 840 });
  await id("evolucao-series").locator("summary").click();
  const painel = id("evolucao-series");
  await painel.getByText(new RegExp(uma)).waitFor();
  conferir((await painel.innerText()).includes("#1") &&
    (await id("sessao-evolucao").locator("option:checked").textContent()).includes("#3") &&
    /\d{2}\/\d{2}\/\d{4}/.test(await id("identificacao-sessao").innerText()), "Identificação das sessões");
  await painel.screenshot({ path: "output/playwright/historico-series.png" });
  await id("sessao-evolucao").selectOption("2");
  conferir((await painel.innerText()).includes("20 kg a mais") && !(await painel.innerText()).includes(uma.replace(".", "")),
    "Troca de sessão sem misturar ocorrências");
  await page.setViewportSize({ width: 320, height: 760 });
  conferir(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "Histórico estreito");
  await gravar("{");
  await page.goto(origem + "/treino.html");
  await id("iniciar-treino").click();
  conferir(await texto() === "Histórico indisponível." && await ler() === "{", "Leitura inválida preservada");
  conferir(!erros.length, erros.join(", "));
  casos.push("Home por sessão, identificação, falha de leitura e apenas GET locais sem parâmetros");
  return casos;
}
