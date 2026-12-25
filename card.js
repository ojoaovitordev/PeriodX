// Card compartilhável de fim de treino: dados, estimativa e desenho em canvas.
// Gerado no cliente, sem enviar nada para servidor.

const LIMA_CARD = "#ACFB0A";

// Estimativa de gasto: MET 6 (musculação vigorosa) × peso de referência de
// 80 kg × horas em esforço e descanso programado (ativoMs + descansoMs).
// Sem peso do usuário no app, é referência declarada — por isso o "~".
// Sessão antiga sem tempos separados usa a duração total.
function estimarKcal(sessao) {
  const separado = [sessao?.ativoMs, sessao?.descansoMs]
    .filter(tempo => Number.isFinite(tempo) && tempo > 0)
    .reduce((soma, tempo) => soma + tempo, 0);
  const ms = separado || (Number.isFinite(sessao?.duracaoMs) ? sessao.duracaoMs : 0);
  if (!ms) return null;
  return Math.round(6 * 80 * (ms / 3600000) / 10) * 10;
}

function formatarTempoCard(ms) {
  if (!Number.isFinite(ms) || ms <= 0) return null;
  const minutos = Math.round(ms / 60000);
  if (minutos < 60) return minutos + "min";
  const resto = minutos % 60;
  return Math.floor(minutos / 60) + "h" + (resto ? String(resto).padStart(2, "0") : "");
}

function textoEvolucaoCard(percentual) {
  if (percentual == null || !Number.isFinite(percentual)) return null;
  const sinal = percentual > 0 ? "▲ +" : percentual < 0 ? "▼ −" : "● ";
  return sinal + Math.abs(percentual).toLocaleString("pt-BR", { maximumFractionDigits: 1 }) + "%";
}

// Monta os dados do card a partir da sessão e do resumo de volume.
// Sem treino anterior, evolução fica nula e o card não inventa comparação.
function dadosCard(sessao, resumo) {
  if (!sessao || !resumo) return null;
  const fim = Date.parse(sessao.fim);
  return {
    nome: sessao.nome || "Treino",
    data: Number.isFinite(fim)
      ? new Date(fim).toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" })
      : "",
    volume: resumo.total,
    evolucao: textoEvolucaoCard(resumo.percentual),
    tempo: formatarTempoCard(sessao.duracaoMs),
    kcal: estimarKcal(sessao)
  };
}

function numeroCard(valor) {
  return valor.toLocaleString("pt-BR", { maximumFractionDigits: 1 });
}

// A marca oficial tem fundo preto; converte o preto em transparência para o
// PNG sem fundo não levar retângulo. Alfa = maior canal, cor preservada.
function marcaTransparente(imagem) {
  const canvas = document.createElement("canvas");
  canvas.width = imagem.naturalWidth;
  canvas.height = imagem.naturalHeight;
  const ctx = canvas.getContext("2d");
  ctx.drawImage(imagem, 0, 0);
  const dados = ctx.getImageData(0, 0, canvas.width, canvas.height);
  for (let i = 0; i < dados.data.length; i += 4) {
    dados.data[i + 3] = Math.max(dados.data[i], dados.data[i + 1], dados.data[i + 2]);
  }
  ctx.putImageData(dados, 0, 0);
  return canvas;
}

function carregarMarca() {
  return new Promise((resolve, reject) => {
    const imagem = new Image();
    imagem.onload = () => resolve(marcaTransparente(imagem));
    imagem.onerror = reject;
    imagem.src = "assets/marca-horizontal.webp";
  });
}

function desenharMarca(ctx, marca, x, y, altura) {
  const largura = altura * marca.width / marca.height;
  ctx.drawImage(marca, x, y, largura, altura);
  return largura;
}

function textoCard(ctx, texto, x, y, fonte, cor, sombra = false) {
  ctx.font = fonte;
  ctx.fillStyle = cor;
  ctx.shadowColor = sombra ? "rgba(0,0,0,.65)" : "transparent";
  ctx.shadowBlur = sombra ? 18 : 0;
  ctx.shadowOffsetY = sombra ? 3 : 0;
  ctx.fillText(texto, x, y);
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;
}

const FONTE_CARD = "-apple-system, 'Segoe UI', Roboto, sans-serif";

// Card completo 1080×1350 com fundo grafite, para compartilhar.
function desenharCardCompleto(ctx, dados, marca) {
  const fundo = ctx.createLinearGradient(0, 0, 700, 1350);
  fundo.addColorStop(0, "#1a1f24");
  fundo.addColorStop(1, "#0e1114");
  ctx.fillStyle = fundo;
  ctx.fillRect(0, 0, 1080, 1350);
  const brilho = ctx.createRadialGradient(920, 0, 60, 920, 0, 760);
  brilho.addColorStop(0, "rgba(172,251,10,.22)");
  brilho.addColorStop(1, "rgba(172,251,10,0)");
  ctx.fillStyle = brilho;
  ctx.fillRect(0, 0, 1080, 1350);
  ctx.strokeStyle = "rgba(172,251,10,.35)";
  ctx.lineWidth = 3;
  ctx.strokeRect(24, 24, 1032, 1302);

  desenharMarca(ctx, marca, 76, 72, 84);
  textoCard(ctx, "TREINO CONCLUÍDO", 76, 252, "700 38px " + FONTE_CARD, LIMA_CARD);
  textoCard(ctx, dados.nome, 76, 342, "800 88px " + FONTE_CARD, "#f2f4f0");
  if (dados.data) textoCard(ctx, dados.data, 76, 400, "400 38px " + FONTE_CARD, "#9aa39c");

  textoCard(ctx, "VOLUME TOTAL", 76, 760, "700 34px " + FONTE_CARD, "#9aa39c");
  textoCard(ctx, numeroCard(dados.volume), 76, 890, "800 150px " + FONTE_CARD, "#f2f4f0");
  const larguraVolume = ctx.measureText(numeroCard(dados.volume)).width;
  textoCard(ctx, "kg", 92 + larguraVolume, 890, "800 62px " + FONTE_CARD, LIMA_CARD);
  if (dados.evolucao) {
    textoCard(ctx, dados.evolucao + "  vs. último treino da ficha", 76, 962,
      "700 42px " + FONTE_CARD, LIMA_CARD);
  }

  const metricas = [
    ["TEMPO DE TREINO", dados.tempo],
    ["GASTO ESTIMADO", dados.kcal == null ? null : "~" + numeroCard(dados.kcal) + " kcal"]
  ].filter(([, valor]) => valor);
  metricas.forEach(([rotulo, valor], indice) => {
    const x = 76 + indice * 472;
    ctx.fillStyle = "rgba(255,255,255,.05)";
    ctx.strokeStyle = "rgba(255,255,255,.10)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(x, 1020, 440, 168, 36);
    ctx.fill();
    ctx.stroke();
    textoCard(ctx, rotulo, x + 36, 1084, "700 28px " + FONTE_CARD, "#9aa39c");
    textoCard(ctx, valor, x + 36, 1152, "800 64px " + FONTE_CARD, "#f2f4f0");
  });

  textoCard(ctx, "Registre. Analise. Supere.", 76, 1280, "400 32px " + FONTE_CARD, "#9aa39c");
  ctx.textAlign = "right";
  textoCard(ctx, "@theperiodx", 1004, 1280, "700 34px " + FONTE_CARD, "#f2f4f0");
  ctx.textAlign = "left";
}

// PNG transparente 1080×1350, só o conteúdo, para colar sobre a foto.
function desenharCardSemFundo(ctx, dados, marca) {
  desenharMarca(ctx, marca, 64, 780, 62);
  textoCard(ctx, "VOLUME TOTAL · " + dados.nome.toUpperCase(), 64, 930,
    "700 32px " + FONTE_CARD, "#e6ebdf", true);
  textoCard(ctx, numeroCard(dados.volume), 64, 1062, "800 128px " + FONTE_CARD, "#ffffff", true);
  const larguraVolume = ctx.measureText(numeroCard(dados.volume)).width;
  textoCard(ctx, "kg", 80 + larguraVolume, 1062, "800 54px " + FONTE_CARD, LIMA_CARD, true);
  if (dados.evolucao) {
    ctx.textAlign = "right";
    textoCard(ctx, dados.evolucao, 1016, 1062, "800 58px " + FONTE_CARD, LIMA_CARD, true);
    ctx.textAlign = "left";
  }
  const minis = [
    ["TEMPO", dados.tempo],
    ["GASTO ESTIMADO", dados.kcal == null ? null : "~" + numeroCard(dados.kcal) + " kcal"]
  ].filter(([, valor]) => valor);
  let x = 64;
  for (const [rotulo, valor] of minis) {
    textoCard(ctx, rotulo, x, 1146, "700 26px " + FONTE_CARD, "#d7ddd2", true);
    textoCard(ctx, valor, x, 1206, "800 52px " + FONTE_CARD, "#ffffff", true);
    x += Math.max(ctx.measureText(valor).width, 220) + 72;
  }
  textoCard(ctx, "@theperiodx", 64, 1286, "700 34px " + FONTE_CARD, "#ffffff", true);
}

async function gerarPngCard(dados, semFundo) {
  const marca = await carregarMarca();
  const canvas = document.createElement("canvas");
  canvas.width = 1080;
  canvas.height = 1350;
  const ctx = canvas.getContext("2d");
  (semFundo ? desenharCardSemFundo : desenharCardCompleto)(ctx, dados, marca);
  return new Promise((resolve, reject) =>
    canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error("PNG")), "image/png"));
}

function baixarPngCard(blob, nome) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = nome;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

// Compartilha o card completo; sem Web Share com arquivo, baixa o PNG.
async function compartilharCard(dados) {
  const blob = await gerarPngCard(dados, false);
  const arquivo = new File([blob], "periodx-treino.png", { type: "image/png" });
  if (navigator.canShare?.({ files: [arquivo] })) {
    await navigator.share({ files: [arquivo], title: "Treino concluído · PeriodX" });
    return "compartilhado";
  }
  baixarPngCard(blob, "periodx-treino.png");
  return "baixado";
}

// Copia o PNG transparente; sem ClipboardItem de imagem, baixa o arquivo.
async function copiarCardSemFundo(dados) {
  if (window.ClipboardItem && navigator.clipboard?.write) {
    try {
      // Safari exige a promessa do blob dentro do gesto do toque.
      await navigator.clipboard.write([
        new ClipboardItem({ "image/png": gerarPngCard(dados, true) })
      ]);
      return "copiado";
    } catch { /* cai para o download abaixo */ }
  }
  baixarPngCard(await gerarPngCard(dados, true), "periodx-card-sem-fundo.png");
  return "baixado";
}
