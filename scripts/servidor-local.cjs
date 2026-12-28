const { createServer } = require("node:http");
const { readFile } = require("node:fs");
const { extname, join, resolve } = require("node:path");

const raiz = resolve(__dirname, "..");
const arquivosPublicos = new Set([
  "/index.html",
  "/treino.html",
  "/comunidade.html",
  "/progressao.html",
  "/progressao.css",
  "/progressao.js",
  "/comunidade.css",
  "/comunidade.js",
  "/periodizacao.html",
  "/periodizacao.css",
  "/periodizacao.js",
  "/termos.html",
  "/privacidade.html",
  "/conta.css",
  "/style.css",
  "/home.css",
  "/preparacao.css",
  "/biblioteca.css",
  "/preparacao.js",
  "/sessao.css",
  "/tempo.css",
  "/tempo.js",
  "/imersao.css",
  "/imersao.js",
  "/interface.js",
  "/tema-inicial.js",
  "/tema.js",
  "/cronometros.js",
  "/card.js",
  "/ficha.js",
  "/metricas.js",
  "/home.js",
  "/backup.js",
  "/conta-config.js",
  "/conta.js",
  "/services/sync.mjs",
  "/domain/catalogo-conta.js",
  "/domain/sessao.js",
  "/guias.js",
  "/biblioteca.js",
  "/exercicios-importados.js",
  "/treino.js",
  "/assets/logo.png",
  "/assets/Logotipo-app.png",
  "/assets/marca-horizontal.webp",
  "/assets/saudacao.webp",
  "/assets/icones.svg",
  "/assets/icone.png"
]);
const tipos = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".png": "image/png",
  ".webp": "image/webp",
  ".svg": "image/svg+xml"
};

function criarServidor() {
  return createServer((pedido, resposta) => {
    if (!["GET", "HEAD"].includes(pedido.method)) {
      resposta.writeHead(405, { Allow: "GET, HEAD" }).end();
      return;
    }
    const caminho = pedido.url.split("?")[0];
    const arquivo = caminho === "/" ? "/index.html" : caminho;
    if (!arquivosPublicos.has(arquivo) && !/^\/assets\/exercicios\/[a-z-]+\.(svg|webp)$/.test(arquivo)) {
      resposta.writeHead(404).end();
      return;
    }
    readFile(join(raiz, arquivo.slice(1)), (erro, bytes) => {
      if (erro) {
        resposta.writeHead(404).end();
        return;
      }
      resposta.writeHead(200, {
        "Content-Type": tipos[extname(arquivo)],
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff"
      });
      resposta.end(pedido.method === "HEAD" ? undefined : bytes);
    });
  });
}

if (require.main === module) {
  const servidor = criarServidor();
  servidor.listen(Number(process.argv[2] || 0), "127.0.0.1", () => {
    console.log(`http://127.0.0.1:${servidor.address().port}`);
  });
}

module.exports = { criarServidor, arquivosPublicos };
