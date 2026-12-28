const { chromium, webkit } = require("playwright");
const { criarServidor } = require("./servidor-local.cjs");
const assert = require("node:assert/strict");
const { mkdirSync } = require("node:fs");

const pasta = "output/playwright/tempo";
mkdirSync(pasta, { recursive: true });

async function testar(motor, url) {
  const browser = await motor.launch();
  const nome = motor.name();
  try {
    const page = await browser.newPage({ viewport: { width: 393, height: 852 }, locale: "pt-BR", hasTouch: true, isMobile: true });
    page.setDefaultTimeout(6000);
    const erros = [];
    page.on("pageerror", erro => erros.push(erro.message));
    const inicio = Date.parse("2026-12-18T14:00:00Z");
    await page.clock.install({ time: inicio - 60000 });
    await page.clock.pauseAt(inicio);
    const avancar = ms => page.clock.fastForward(ms);
    const el = seletor => page.locator(seletor);
    const tocar = s => el(s).tap();
    const ler = () => page.evaluate(() => JSON.parse(localStorage.getItem("periodx.ficha.v1")));
    const texto = s => el(s).textContent();
    const foto = async (id, estado) => {
      await page.waitForTimeout(320);
      await el(id).screenshot({ path: pasta + "/" + nome + "-" + estado + ".png", animations: "disabled" });
    };
    const valores = async id => el(id + " .ritmo-tempos b").allTextContents();
    const fatias = async id => el(id + " .ritmo-tempos small").allTextContents();
    const esperarLayout = async (id, estado) => {
      for (const width of [320, 360, 393, 414, 430, 768, 1024, 1440]) {
        await page.setViewportSize({ width, height: 852 });
        assert.ok(await el(id).evaluate(card => {
          const caixas = [...card.querySelectorAll(".ritmo-tempos span")].map(x => x.getBoundingClientRect());
          return document.documentElement.scrollWidth <= innerWidth && card.scrollWidth <= card.clientWidth + 1 &&
            caixas[0].top === caixas[1].top && caixas[1].bottom < caixas[2].top && caixas[2].top === caixas[3].top &&
            !/NaN|undefined|Infinity|Exemplo de treino|\d+ min ociosos/.test(card.innerText);
        }), nome + " " + width + " " + estado);
        if ([320, 1440].includes(width)) await foto(id, estado + "-" + width);
      }
      await page.setViewportSize({ width: 393, height: 852 });
    };
    await page.goto(url + "/treino.html");
    assert.equal(await ler(), null);
    assert.equal(await el("#fichas-disponiveis li").count(), 0);
    await tocar("#ritmo-inicial button");
    assert.match(await texto("#ritmo-inicial .ritmo-saldo"), /00:00 de 00:00/);
    await tocar("#criar-primeira");
    await el("#editar-nome").fill("Sessão de teste");
    await tocar("#adicionar-exercicio");
    await page.getByRole("button", {name:"Selecionar Supino inclinado com halteres", exact:true}).tap();
    // A reserva deste cenário é 3 × 30 s. O editor cria quatro séries por padrão.
    assert.equal(await texto(".quantidade-editor output"), "4");
    await page.getByRole("button", { name: "Remover série planejada", exact: true }).tap();
    assert.equal(await texto(".quantidade-editor output"), "3");
    await page.getByRole("button", {name:"Salvar ficha", exact:true}).tap();
    await tocar("#iniciar-treino");
    assert.equal(await el("#ritmo button").getAttribute("aria-expanded"), "false");
    await foto("#ritmo", "recolhido");
    const antes = await ler();
    await tocar("#ritmo button");
    assert.deepEqual(await ler(), antes);
    assert.deepEqual(await valores("#ritmo"), Array(4).fill("00:00"));
    assert.deepEqual(await fatias("#ritmo"), Array(4).fill("0%"));
    assert.equal(await texto("#ritmo .ritmo-anel b"), "00:00");
    assert.ok(await el("#ritmo .ritmo-anel").evaluate(a => [0,1,2,3].every(i => parseFloat(a.style.getPropertyValue("--fim-" + i)) === 0)));
    await foto("#ritmo", "zero");
    await esperarLayout("#ritmo", "zero");
    console.log(nome, "✓ origem vazia, criação, total, quatro contadores e anel zerados");
    const concluir = async i => {
      const linha = el("#corpo-series tr").nth(i);
      await linha.locator("[data-campo=carga]").fill("12");
      await linha.locator("[data-campo=reps]").fill("8");
      // O relógio virtual não avança a janela nativa de toque duplo.
      await page.waitForTimeout(550);
      await tocar("#concluir-serie");
      await el("#controle-descanso[data-acao=pausar]").waitFor();
    };
    await page.emulateMedia({ reducedMotion: "reduce" });
    await el("#ritmo button").press("Enter");
    assert.equal(await el("#ritmo .ritmo-painel").isHidden(), true);
    await el("#ritmo button").press("Space");
    assert.equal(await el("#ritmo .ritmo-anel").evaluate(a => getComputedStyle(a).transitionDuration), "0s");
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await avancar(12000);
    await tocar("#iniciar-serie");
    const visibilidade = oculta => page.evaluate(valor => {
      Object.defineProperty(document, "hidden", { configurable: true, value: valor });
      document.dispatchEvent(new Event("visibilitychange"));
    }, oculta);
    await visibilidade(true);
    await avancar(48000);
    await visibilidade(false);
    await visibilidade(false);
    assert.deepEqual(await fatias("#ritmo"), ["80%", "0%", "0%", "0%"]);
    await concluir(0);
    await avancar(20000);
    await tocar("#controle-descanso");
    await avancar(10000);
    await page.reload();
    await tocar("#iniciar-treino");
    assert.equal(await texto("#valor-descanso"), "01:10");
    await tocar("#controle-descanso");
    await avancar(40000);
    await tocar("#iniciar-serie");
    await avancar(42000);
    await concluir(1);
    const sessao = (await ler()).treinos[0];
    assert.equal(sessao.cronometros.seriesPrevistas, 3);
    await tocar("#adicionar-serie");
    await page.goto("about:blank");
    await avancar(210000);
    await page.goto(url + "/treino.html");
    await tocar("#iniciar-treino");
    await tocar("#ritmo button");
    assert.deepEqual(await valores("#ritmo"), ["01:30","02:30","01:30","00:30"]);
    assert.equal(await texto("#ritmo .ritmo-anel b"), "06:22");
    assert.equal((await ler()).treinos[0].cronometros.seriesPrevistas, 3);
    assert.deepEqual(await fatias("#ritmo"), ["23,56%", "39,27%", "23,56%", "7,85%"]);
    await foto("#ritmo", "andamento");
    await esperarLayout("#ritmo", "andamento");
    console.log(nome, "✓ preparação, pausa manual, recarga, descanso antecipado, expiração em segundo plano e reserva fixa");
    async function configurar(tipo, valor) {
      await tocar("#opcoes-sessao summary");
      await tocar("#abrir-preferencias");
      await el("#modo-tolerancia").selectOption(tipo);
      await el("#valor-tolerancia").fill(String(valor));
      await tocar("#fechar-preferencias");
    }
    await configurar("treino",0);
    assert.deepEqual((await valores("#ritmo")).slice(2), ["00:00","02:00"]);
    await configurar("treino",1);
    assert.deepEqual((await valores("#ritmo")).slice(2), ["01:00","01:00"]);
    await configurar("serie",30);
    await tocar("#iniciar-serie");
    await avancar(38000);
    await concluir(2);
    await tocar("#opcoes-sessao summary");
    page.once("dialog", d => d.accept());
    await tocar("#finalizar-treino");
    await el("#ritmo-resumo .ritmo-painel").waitFor();
    await foto("#ritmo-resumo", "final");
    await esperarLayout("#ritmo-resumo", "final");
    const registro = (await ler()).treinos[0].historico[0];
    assert.deepEqual([registro.duracaoMs,registro.ativoMs,registro.descansoMs,registro.pausasMs,
      registro.ociosoMs,registro.preparacaoMs,registro.pausaManualMs,registro.toleranciaTotalMs],
      [420000,128000,150000,90000,30000,12000,10000,90000]);
    assert.deepEqual(registro.tolerancia,{tipo:"serie",valor:30});
    await tocar("#iniciar-treino");
    await configurar("treino", 0);
    await page.reload();
    assert.equal((await ler()).preferencias.tolerancia.valor, 0);
    assert.deepEqual((await ler()).treinos[0].historico[0], registro);
    await page.goto(url + "/index.html");
    if (await el("#perfil").isVisible()) await tocar("#fechar-perfil");
    await tocar("#evolucao-series summary");
    await el("#ritmo-historico .ritmo-painel").waitFor();
    assert.deepEqual(await valores("#ritmo-historico"), ["02:08","02:30","01:30","00:30"]);
    await page.evaluate(() => {
      const c = JSON.parse(localStorage.getItem("periodx.ficha.v1"));
      const { nome, fim, volume, exercicios } = c.treinos[0].historico[0];
      c.treinos[0].historico = [{ nome, fim, volume, exercicios }];
      localStorage.setItem("periodx.ficha.v1",JSON.stringify(c));
    });
    await page.reload();
    if (!await el("#evolucao-series").evaluate(d => d.open)) await tocar("#evolucao-series summary");
    await el("#ritmo-historico .ritmo-painel").waitFor();
    assert.deepEqual(await valores("#ritmo-historico"), Array(4).fill("Indisponível"));
    assert.deepEqual(erros, []);
    console.log(nome, "✓ tolerância manual e zero, histórico imutável, legado e responsividade em oito larguras");
  } finally {
    await browser.close();
  }
}

const servidor = criarServidor();
servidor.listen(0, "127.0.0.1", async () => {
  try {
    for (const motor of [chromium, webkit]) await testar(motor, "http://127.0.0.1:" + servidor.address().port);
  } catch (e) { console.error(e); process.exitCode = 1; }
  finally { servidor.close(); }
});
