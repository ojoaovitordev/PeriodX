// IDs da biblioteca ligam as miniaturas, a execução e o grupo ao mesmo movimento.
const instrucoesDeMovimento = {
  "puxada-alta": "Sentado de frente para a polia, segure a barra com as mãos afastadas. Traga a barra à frente, em direção à parte alta do peito.",
  "remada-cavalinho": "Apoie o peito na almofada inclinada. Puxe as alças em direção às costelas e retorne estendendo os braços.",
  "remada-unilateral": "Sente-se com o peito apoiado. Com uma mão na alça, leve o cotovelo para trás e retorne com controle. Repita do outro lado.",
  "puxada-triangulo": "Segure o triângulo com as palmas voltadas uma para a outra. Sentado, puxe o acessório em direção ao peito.",
  "crucifixo-invertido": "Sente-se voltado para o apoio. Com os braços à frente, abra as alças para os lados mantendo os cotovelos levemente dobrados.",
  "rosca-direta": "Segure os halteres ao lado do corpo, palmas para a frente. Dobre os cotovelos para elevar os pesos e desça com controle.",
  "rosca-martelo": "Na polia baixa, segure as pontas da corda com os polegares voltados para cima. Dobre os cotovelos, mantendo-os próximos ao tronco.",
  "flexao": "Com as mãos no chão, mantenha ombros, quadris e tornozelos alinhados. Dobre os cotovelos para aproximar o peito do chão e empurre para voltar.",
  "triceps-polia": "De frente para a polia alta, segure a barra com os cotovelos dobrados junto ao tronco. Estenda os cotovelos levando a barra para baixo.",
  "agachamento": "Segure um halter junto ao peito. Flexione quadris e joelhos mantendo os pés apoiados, depois volte a ficar em pé.",
  "extensora": "Sente-se com as costas apoiadas e o rolo à frente da parte baixa das pernas. Estenda os joelhos para elevar o rolo e retorne com controle."
};

// Apenas exercícios com arte local recebem caminhos de imagem.
function midiaDoMovimento(id, nome) {
  const descricao = instrucoesDeMovimento[id];
  // Importados têm instrução em texto, sem imagem: guia sem mídia inventada.
  if (!descricao) return { descricao: instrucoesImportadas[id] || null, diagrama: null, miniatura: null, ilustracao: null, muscular: null };
  const caminho = "assets/exercicios/" + id;
  return {
    descricao, diagrama: caminho + ".svg", miniatura: caminho + "-mini.webp",
    ilustracao: caminho + ".webp", muscular: caminho + ".webp",
    alt: nome + " em execução e vista da musculatura em destaque"
  };
}

const tipoPorEquipamento = {
  Barra: "Peso livre", Halter: "Peso livre", Máquina: "Máquina", Smith: "Máquina",
  Polia: "Cabo", "Peso corporal": "Peso corporal", Outros: "Outros"
};

const guiasDeExercicio = [...familiasDeMovimentos, ...familiasImportadas].flatMap(([grupo, padrao, secundarios, variantes]) =>
  variantes.map(([id, nome, equipamento, unilateral = false, aliases = []]) => ({
    id, nome, grupo, secundarios, equipamento, padrao, unilateral, aliases,
    tipo: tipoPorEquipamento[equipamento], pesoCorporal: equipamento === "Peso corporal",
    custom: false, ...midiaDoMovimento(id, nome)
  }))
);

const guiasPorId = new Map(guiasDeExercicio.map(guia => [guia.id, guia]));
// Uma única definição de caminhos: adapta os campos legados sem duplicar assets.
for (const guia of guiasDeExercicio) {
  guia.media = {
    thumbnail: guia.miniatura, illustration: guia.ilustracao,
    muscleMap: null, // As pranchas existentes já integram a vista muscular.
    altText: guia.alt || "Execução de " + guia.nome
  };
}

function montarMidiaExercicio({ exerciseId, name, thumbnail, illustration, muscleMap,
    altText, variant = "workout" }) {
  const quadro = document.createElement("span");
  quadro.className = "midia-exercicio midia-" + variant;
  quadro.dataset.exerciseId = exerciseId || "";
  const fonte = variant === "thumbnail" ? thumbnail : variant === "muscle-map" ? muscleMap : illustration;
  if (variant === "muscle-map" && !fonte) { quadro.hidden = true; return quadro; }
  const placeholder = () => {
    quadro.classList.add("midia-placeholder");
    quadro.replaceChildren(icone("dumbbell"));
    quadro.setAttribute("aria-hidden", "true");
  };
  if (!fonte) placeholder();
  else {
    const img = new Image();
    img.alt = variant === "thumbnail" ? "" : altText || "Execução de " + name;
    img.loading = variant === "thumbnail" ? "lazy" : "eager";
    img.decoding = "async";
    img.addEventListener("error", placeholder, { once: true });
    img.src = fonte;
    quadro.append(img);
  }
  return quadro;
}

function midiaDaFicha(ex, variant) {
  const guia = guiaDoExercicio(ex);
  return montarMidiaExercicio({ exerciseId: ex.guiaId || guia?.id, name: ex.nome,
    ...guia?.media, thumbnail: ex.imagem || guia?.media?.thumbnail,
    illustration: ex.imagem || guia?.media?.illustration,
    altText: ex.imagem ? "Ilustração personalizada de " + ex.nome : guia?.media?.altText, variant });
}
const guiasPorNome = new Map();
for (const guia of guiasDeExercicio) {
  for (const nome of [guia.nome, ...guia.aliases]) guiasPorNome.set(normalizarNome(nome), guia);
}

function guiaDoExercicio(ex) {
  // Fichas anteriores ao vínculo por ID ainda podem encontrar o guia pelo nome.
  if (ex.guiaId === undefined) return guiasPorNome.get(normalizarNome(ex.nome));
  return guiasPorId.get(ex.guiaId) || catalogo.personalizados?.find(item => item.id === ex.guiaId);
}

function montarMiniatura(ex) {
  const quadro = document.createElement("span");
  quadro.className = "miniatura-exercicio";
  quadro.setAttribute("aria-hidden", "true");
  quadro.append(midiaDaFicha(ex, "thumbnail"));
  return quadro;
}

function montarGuia(ex, incluirDiagrama = false) {
  const guia = guiaDoExercicio(ex);
  const figura = document.createElement("figure");
  figura.className = "guia-movimento";
  figura.append(midiaDaFicha(ex, "workout"));
  if (guia?.media?.muscleMap) figura.append(midiaDaFicha(ex, "muscle-map"));
  if (guia?.descricao) {
    const legenda = document.createElement("figcaption");
    legenda.textContent = guia.descricao;
    figura.append(legenda);
    if (incluirDiagrama && guia.diagrama) {
      const detalhes = document.createElement("details");
      const resumo = document.createElement("summary");
      resumo.textContent = "Movimento em duas posições";
      const diagrama = new Image();
      diagrama.loading = "lazy";
      diagrama.src = guia.diagrama;
      diagrama.alt = guia.nome + " em duas posições";
      detalhes.append(resumo, diagrama);
      figura.append(detalhes);
    }
  }
  return figura;
}
