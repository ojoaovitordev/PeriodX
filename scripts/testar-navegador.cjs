const { execFile } = require("node:child_process");
const { dirname, join } = require("node:path");
const { promisify } = require("node:util");
const { criarServidor } = require("./servidor-local.cjs");

const executar = promisify(execFile);
const cli = join(dirname(require.resolve("@playwright/cli/package.json")), "playwright-cli.js");
const servidor = criarServidor();
const disponiveis = ["treino", "backup", "cronometros", "home", "interface", "biblioteca", "comunidade", "evolucao", "imersao"];
const selecionados = process.argv.slice(2);

async function testar(roteiro, url) {
  const sessao = `-s=periodx-${process.pid}-${roteiro}`;
  async function comando(...args) {
    try {
      const { stdout } = await executar(process.execPath, [cli, sessao, "--json", ...args], {
        timeout: 90000,
        windowsHide: true
      });
      return JSON.parse(stdout).result;
    } catch (erro) {
      throw new Error(erro.stdout?.trim() || erro.stderr?.trim() || erro.message);
    }
  }
  try {
    await comando("open", url);
    if (["treino", "cronometros", "interface", "biblioteca", "evolucao"].includes(roteiro)) {
      const modelos = JSON.stringify(require("../tests/modelos.cjs"));
      await comando("run-code", "async page => page.evaluate(modelos => localStorage.setItem(chaveFicha, " +
        "JSON.stringify({ treinoDiaId: modelos[0].id, treinos: modelos.map(fichaDoModelo) })), " + modelos + ")");
    }
    const resposta = await comando("run-code", "--filename", `tests/navegador/${roteiro}.js`);
    if (resposta === undefined) throw new Error(`O roteiro ${roteiro} terminou sem resultado.`);
    const resultado = JSON.parse(resposta);
    for (const caso of resultado) console.log(`✓ ${caso}`);
  } finally {
    await comando("close").catch(() => {});
  }
}

async function executarRoteiros() {
  const roteiros = selecionados.length ? selecionados : disponiveis;
  if (roteiros.some(roteiro => !disponiveis.includes(roteiro))) {
    throw new Error(`Escolha um roteiro entre ${disponiveis.join(", ")}.`);
  }
  await new Promise((resolve, reject) => {
    servidor.once("error", reject);
    servidor.listen(0, "127.0.0.1", resolve);
  });
  try {
    const url = `http://127.0.0.1:${servidor.address().port}`;
    for (const roteiro of roteiros) await testar(roteiro, url);
  } finally {
    servidor.close();
  }
}

executarRoteiros().catch(erro => {
  console.error(erro.message);
  process.exitCode = 1;
});
