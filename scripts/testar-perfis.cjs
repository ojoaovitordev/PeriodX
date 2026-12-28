const assert = require("node:assert/strict");
const { chromium, webkit } = require("playwright");
const { criarServidor } = require("./servidor-local.cjs");
const modelo = require("../tests/modelos.cjs")[0];

async function testar(motor, url) {
  const browser = await motor.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    page.setDefaultTimeout(8000);
    const erros = [];
    const envios = [];
    page.on("pageerror", e => erros.push(e.message));
    page.on("dialog", dialog => dialog.accept());
    await page.addInitScript(() => sessionStorage.setItem("periodx.nomePreferidoAdiado", "1"));
    // Simula a API no próprio servidor de teste e bloqueia destinos externos.
    await page.route("**/*", route => {
      const req = route.request();
      const endereco = new URL(req.url());
      const path = endereco.pathname;
      if (endereco.origin !== url) return route.abort();
      if (path === "/conta-config.js") return route.fulfill({
        contentType: "text/javascript",
        body: 'const PERIODX_SUPABASE = { url: location.origin, chavePublica: "teste" };'
      });
      if (path === "/auth/v1/token") {
        const { email } = req.postDataJSON();
        const id = email.split("@")[0];
        return route.fulfill({ json: { user: { id, email }, access_token: id,
          expires_at: Date.now() / 1000 + 3600 } });
      }
      if (path === "/auth/v1/logout") return route.fulfill({ status: 204 });
      if (path.startsWith("/rest/v1/")) {
        if (req.method() === "POST") envios.push(...req.postDataJSON());
        return route.fulfill({ json: [] });
      }
      return route.continue();
    });
    await page.goto(url);
    await page.evaluate(modelo => {
      const treino = fichaDoModelo(modelo);
      gravarCatalogo({ treinoDiaId: treino.id, treinos: [treino] });
    }, modelo);
    async function entrar(id) {
      await page.click("#abrir-perfil");
      await page.click("#menu-perfil");
      await page.fill("#conta-email-campo", id + "@example.invalid");
      await page.fill("#conta-senha", "teste-local");
      await Promise.all([page.waitForEvent("load"), page.click("#conta-enviar")]);
      await page.waitForFunction(id => perfilAtual.id === id && estadoSync === "sincronizado", id);
    }
    await entrar("a");
    assert.equal(await page.evaluate(() => lerCatalogo().treinos.length), 1);
    assert.equal(envios.filter(l => l.id_local === modelo.id).length, 1);
    await page.reload();
    await page.waitForFunction(() => estadoSync === "sincronizado");
    assert.equal(envios.filter(l => l.id_local === modelo.id).length, 1);
    await page.click("#abrir-perfil");
    await page.click("#menu-perfil");
    await Promise.all([page.waitForEvent("load"), page.click("#conta-sair")]);
    assert.equal(await page.evaluate(() => lerCatalogo()), null);
    await entrar("b");
    assert.equal(await page.evaluate(() => lerCatalogo()), null);
    assert.ok(envios.every(l => l.user_id === "a"));
    assert.deepEqual(erros, []);
    console.log(motor.name(), "✓ importação, reabertura sem reenvio, saída e troca de conta");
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
