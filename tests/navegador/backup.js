async (principal) => {
  const origem = new URL(principal.url()).origin;
  const page = await principal.context().newPage();
  const chave = "periodx.ficha.v1";
  const casos = [];
  const erros = [];
  page.setDefaultTimeout(6000);
  page.on("pageerror", erro => erros.push(erro.message));
  const botao = nome => page.getByRole("button", { name: nome, exact: true });
  const modal = page.getByRole("dialog", { name: "Restaurar backup" });
  const ler = () => page.evaluate(chave => localStorage.getItem(chave), chave);

  function conferir(condicao, mensagem) {
    if (!condicao) throw new Error(mensagem);
  }
  async function escolher(conteudo) {
    const [seletor] = await Promise.all([
      page.waitForEvent("filechooser"),
      botao("Importar backup").click()
    ]);
    await seletor.setFiles({ name: "periodx-teste.json", mimeType: "application/json", buffer: Buffer.from(conteudo) });
  }
  async function baixar(nome) {
    const [download] = await Promise.all([page.waitForEvent("download"), botao(nome).click()]);
    const partes = [];
    for await (const parte of await download.createReadStream()) partes.push(parte);
    return { nome: download.suggestedFilename(), texto: Buffer.concat(partes).toString("utf8") };
  }

  await page.setViewportSize({ width: 320, height: 760 });
  await page.goto(origem + "/index.html#backup-local");
  await botao("Exportar backup").click();
  await page.getByText("Ainda não há dados salvos neste navegador.").waitFor();
  conferir(await ler() === null, "Exportar sem registros não pode criar uma ficha.");
  const imagem = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 2;
    canvas.getContext("2d").fillRect(0, 0, 2, 2);
    return canvas.toDataURL("image/png");
  });
  const ficha = {
    id: "costas", nome: "Força de teste", atual: "ex1",
    cronometros: { inicioMs: Date.now() - 40_000, descanso: { fase: "pausado", restanteMs: 23_000 } },
    exercicios: [{ id: "ex1", nome: "Puxada alta", imagem, series: [{ carga: "20,5", reps: "8", concluida: true }] }],
    historico: [{
      nome: "Força de teste", fim: "2026-11-24T15:00:00.000Z", volume: 180, duracaoMs: 125_000,
      exercicios: [{ id: "ex1", nome: "Puxada alta", series: [{ numero: 1, carga: "18", reps: 10 }] }]
    }]
  };
  const catalogo = {
    treinoDiaId: "costas",
    treinos: [ficha, {
      id: "peito", nome: "Peito de teste", atual: null,
      exercicios: [{ id: "px1", nome: "Flexão de braços", series: [{ carga: "", reps: "", concluida: false }] }]
    }, {
      id: "pernas", nome: "Pernas de teste", atual: null,
      exercicios: [{ id: "ag1", nome: "Agachamento com halter", series: [{ carga: "", reps: "", concluida: false }] }]
    }]
  };
  const original = JSON.stringify(catalogo);
  await escolher(original);
  await modal.getByText("O arquivo contém 3 fichas e 1 treino finalizado.").waitFor();
  conferir(await modal.getByRole("button", { name: "Baixar dados atuais" }).isHidden() &&
    await ler() === null, "A primeira importação deve aguardar confirmação, sem dados anteriores para baixar.");
  await botao("Restaurar backup").click();
  await page.getByText("Backup restaurado neste navegador.").waitFor();
  conferir(await ler() === original, "Importar em uma origem vazia deve salvar o catálogo intacto.");
  casos.push("Origem vazia e importação de um catálogo válido com confirmação");

  const exportado = await baixar("Exportar backup");
  const envelope = JSON.parse(exportado.texto);
  conferir(/^periodx-backup-\d{4}-\d{2}-\d{2}\.json$/.test(exportado.nome) &&
    envelope.formato === "periodx.backup" && envelope.versao === 1 &&
    JSON.stringify(envelope.catalogo) === original, "O arquivo baixado deve conter todas as fichas, séries, imagens e histórico.");

  const outra = await page.context().newPage();
  await outra.goto(origem + "/index.html");
  const gravarOutraAba = texto => outra.evaluate(({ chave, texto }) => localStorage.setItem(chave, texto), { chave, texto });
  const diferente = nome => JSON.stringify({
    ...catalogo, treinos: [{ ...ficha, nome }, ...catalogo.treinos.slice(1)]
  });
  const atual = diferente("Registros atuais");
  await gravarOutraAba(atual);
  await escolher(exportado.texto);
  await modal.getByText(/As fichas, as séries em andamento, o histórico e as imagens salvas serão substituídos/).waitFor();
  const caixa = await modal.boundingBox();
  conferir(caixa.x >= 0 && caixa.x + caixa.width <= 320, "O diálogo precisa caber em 320 px.");
  conferir(await page.evaluate(() => document.activeElement.id === "cancelar-backup"), "Cancelar deve receber o foco inicial.");
  const copia = await baixar("Baixar dados atuais");
  conferir(JSON.stringify(JSON.parse(copia.texto).catalogo) === atual, "A cópia no diálogo deve guardar os dados atuais.");
  await page.keyboard.press("Escape");
  await modal.waitFor({ state: "hidden" });
  await page.waitForFunction(() => document.activeElement.id === "importar-backup");
  conferir(await ler() === atual, "Cancelar com Escape precisa preservar o conteúdo salvo.");
  casos.push("Download do backup, cópia dos dados atuais e cancelamento acessível em 320 px");

  await page.setViewportSize({ width: 400, height: 760 });
  await escolher(exportado.texto);
  await botao("Restaurar backup").click();
  await page.getByText("Backup restaurado neste navegador.").waitFor();
  await page.locator(".home-treino-nome").filter({ hasText: /^Força de teste$/ }).waitFor();
  await page.locator("#detalhes-historico summary").click();
  await page.locator("#resumo-historico").filter({ hasText: /1 série · 180 kg · Duração 02:05/ }).waitFor();
  conferir(await ler() === original, "Restaurar o arquivo exportado deve reproduzir o catálogo original.");
  await page.getByRole("link", { name: "Ver treino do dia" }).click();
  await botao("Continuar treino do dia").click();
  conferir(await page.getByRole("textbox", { name: /^Carga em kg/ }).inputValue() === "20,5" &&
    await botao("Série 1 concluída").getAttribute("aria-pressed") === "true", "O treino em andamento precisa voltar com as séries salvas.");
  conferir(await botao("Iniciar próxima série").isVisible() && await page.locator("#valor-descanso").textContent() === "00:23",
    "Ao continuar a ficha legada, o descanso deve partir do tempo restante exportado.");
  const retomado = await ler();
  const fichaRetomada = JSON.parse(retomado).treinos[0];
  conferir(JSON.stringify(fichaRetomada.exercicios) === JSON.stringify(ficha.exercicios) &&
    JSON.stringify(fichaRetomada.historico) === JSON.stringify(ficha.historico),
    "A migração dos cronômetros deve preservar séries, imagens e histórico.");
  await page.locator("#guia-atual").getByRole("img", { name: /^Ilustração personalizada/ }).evaluate(img => img.decode());
  await botao("Opções da sessão").click();
  await page.getByRole("link", { name: "Backup local" }).click();
  await page.waitForURL("**/index.html#backup-local");
  conferir(await ler() === retomado, "Navegar entre as páginas deve preservar os dados retomados.");
  casos.push("Restauração do próprio arquivo exportado e retomada com série, histórico, imagem e descanso pausado");

  const fichaInvalida = { ...ficha, exercicios: [{ ...ficha.exercicios[0], imagem: "data:image/svg+xml;base64,AAAA" }] };
  for (const invalido of ["{", JSON.stringify({ ...envelope, versao: 2 }),
    JSON.stringify({ ...catalogo, treinos: [fichaInvalida] })]) {
    await escolher(invalido);
    await page.getByText("Não foi possível ler um backup válido do PeriodX neste arquivo.").waitFor();
    conferir(await modal.isHidden() && await ler() === retomado, "Um arquivo inválido não pode abrir confirmação nem gravar dados.");
  }
  await page.locator("#arquivo-backup").evaluate(input => {
    const dados = new DataTransfer();
    const bytes = new Uint8Array(16 * 1024 * 1024 + 1);
    dados.items.add(new File([bytes], "grande.json", { type: "application/json" }));
    input.files = dados.files;
    input.dispatchEvent(new Event("change", { bubbles: true }));
  });
  await page.getByText("O arquivo excede o limite de 16 MiB.").waitFor();
  conferir(await ler() === retomado, "O limite deve rejeitar o arquivo antes de gravar.");
  casos.push("Rejeição de JSON inválido, versão desconhecida, imagem proibida e arquivo acima do limite");

  await escolher(exportado.texto);
  await modal.waitFor();
  const gravacaoNova = diferente("Gravação de outra aba");
  await gravarOutraAba(gravacaoNova);
  await botao("Restaurar backup").click();
  await page.getByText(/Os dados locais mudaram em outra aba/).waitFor();
  conferir(await ler() === gravacaoNova && await modal.isHidden(), "Mudança entre prévia e confirmação deve preservar a gravação concorrente.");
  await escolher(exportado.texto);
  await modal.waitFor();
  await page.evaluate(chave => {
    const gravar = Storage.prototype.setItem;
    Storage.prototype.setItem = function (nome, valor) {
      if (nome === chave) throw new DOMException("Quota de teste", "QuotaExceededError");
      return gravar.call(this, nome, valor);
    };
  }, chave);
  await botao("Restaurar backup").click();
  await modal.getByText(/Não foi possível gravar o backup/).waitFor();
  conferir(await ler() === gravacaoNova && await modal.isVisible(), "Falha de quota deve manter tanto os dados atuais como a prévia.");
  await page.reload();
  casos.push("Proteção contra conflito entre abas e falha simulada de quota");

  const corrompido = "{\ud800";
  await gravarOutraAba(corrompido);
  await page.getByText(/Não foi possível ler os dados locais/).waitFor();
  const bruto = await baixar("Exportar backup");
  conferir(bruto.nome.startsWith("periodx-dados-originais-") && JSON.parse(bruto.texto).conteudo === corrompido,
    "O download deve preservar o valor malformado com exatidão.");
  await escolher(bruto.texto);
  await page.getByText(/Não foi possível ler um backup válido/).waitFor();
  conferir(await ler() === corrompido, "A cópia corrompida não pode ser importada como backup válido.");
  const fichaLegada = { ...ficha };
  delete fichaLegada.cronometros;
  await escolher(JSON.stringify(fichaLegada));
  await modal.getByText("O arquivo contém 1 ficha e 1 treino finalizado.").waitFor();
  conferir(await ler() === corrompido, "O valor corrompido deve permanecer até a confirmação.");
  await botao("Restaurar backup").click();
  await page.getByText("Backup restaurado neste navegador.").waitFor();
  conferir(JSON.parse(await ler()).treinos[0].nome === "Força de teste" &&
    await page.getByText(/Não foi possível ler os dados locais/).isHidden(), "Restaurar uma ficha legada válida precisa recuperar o acesso.");
  casos.push("Exportação exata do valor corrompido e recuperação confirmada de uma ficha legada");

  conferir(erros.length === 0, "Erros JavaScript no navegador: " + erros.join(", "));
  return casos;
}
