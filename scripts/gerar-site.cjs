// Somente arquivos do aplicativo entram no Preview. As fichas de teste ficam fora.
const { copyFileSync, cpSync, mkdirSync } = require("node:fs");
const { join, dirname } = require("node:path");
const { arquivosPublicos } = require("./servidor-local.cjs");

const raiz = join(__dirname, "..");
const destino = join(raiz, "dist");
mkdirSync(join(destino, "assets"), { recursive: true });
for (const arquivo of arquivosPublicos) {
  mkdirSync(dirname(join(destino, arquivo)), { recursive: true });
  copyFileSync(join(raiz, arquivo), join(destino, arquivo));
}
cpSync(join(raiz, "assets/exercicios"), join(destino, "assets/exercicios"), { recursive: true });
