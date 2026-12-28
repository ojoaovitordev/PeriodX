const { chromium, webkit } = require("playwright");
const { criarServidor } = require("./servidor-local.cjs");
const assert = require("node:assert/strict");
const modelo = require("../tests/modelos.cjs")[0];

async function testar(motor, url) {
  const browser = await motor.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 320, height: 760 } });
    page.setDefaultTimeout(6000);
    const erros = [];
    page.on("pageerror", erro => erros.push(erro.message));
    await page.goto(url + "/treino.html");
    await page.evaluate(modelo => {
      const treino = fichaDoModelo(modelo);
      const { id, nome, guiaId } = treino.exercicios[0];
      treino.historico = [{ nome: treino.nome, fim: "2025-01-01T12:00:00Z", volume: 200,
        exercicios: [{ id, nome, guiaId, series: [{ numero: 1, carga: "20", reps: 10 }] }] }];
      gravarCatalogo({ treinoDiaId: treino.id, treinos: [treino] });
    }, modelo);
    await page.reload();
    const carga = page.locator("#corpo-series [data-campo=carga]").first();
    const reps = page.locator("#corpo-series [data-campo=reps]").first();
    const ler = () => page.evaluate(() => lerCatalogo().treinos[0]);
    await page.click("#iniciar-treino");
    await carga.fill("25");
    await page.click("#usar-referencia");
    assert.equal(await carga.inputValue(), "25");
    assert.equal(await reps.inputValue(), "10");
    assert.equal((await ler()).exercicios[0].series[0].concluida, false);
    await page.click("#iniciar-serie");
    await page.click("#concluir-serie");
    const antes = (await ler()).cronometros;
    assert.equal(antes.fase, "descanso");
    await page.click("#escolher-exercicio");
    assert.equal(await page.locator("#lista-atalhos button").count(), 7);
    assert.match(await page.locator("#lista-atalhos [aria-current]").innerText(), /1\/3/);
    assert.ok(await page.locator("#atalhos-exercicios").evaluate(el => el.scrollWidth <= el.clientWidth + 1));
    await page.locator("#lista-atalhos button").nth(5).click();
    assert.deepEqual((await ler()).cronometros, antes);
    assert.ok(await page.isHidden("#usar-referencia"));
    await carga.fill("7,5");
    await page.reload();
    await page.click("#iniciar-treino");
    assert.equal(await page.textContent("#posicao-exercicio"), "6 de 7");
    assert.equal(await carga.inputValue(), "7,5");
    await page.click("#proximo-exercicio");
    const dialogo = page.waitForEvent("dialog");
    const clique = page.click("#finalizar-ultimo");
    const aviso = await dialogo;
    const texto = aviso.message();
    await aviso.dismiss();
    await clique;
    assert.match(texto, /1 de 21.*Pendentes: 20.*\nHá 1 série preenchida/);
    assert.equal((await ler()).exercicios[5].series[0].carga, "7,5");
    assert.equal((await ler()).historico.length, 1);
    assert.deepEqual(erros, []);
    console.log(motor.name(), "✓ referência, salto durante descanso, recarga e cancelamento");
  } finally {
    await browser.close();
  }
}

const servidor = criarServidor();
servidor.listen(0, "127.0.0.1", async () => {
  try {
    for (const motor of [chromium, webkit]) await testar(motor, "http://127.0.0.1:" + servidor.address().port);
  } catch (erro) {
    console.error(erro);
    process.exitCode = 1;
  } finally {
    servidor.close();
  }
});
