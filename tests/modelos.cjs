const modelosDeTreino = [
  { id: "costas", nome: "Costas e Bíceps", movimentos: [
    ["puxada-alta", "Puxada alta"],
    ["remada-cavalinho", "Remada cavalinho máquina"],
    ["remada-unilateral", "Remada máquina unilateral"],
    ["puxada-triangulo", "Puxada frente triângulo"],
    ["crucifixo-invertido", "Crucifixo invertido máquina"],
    ["rosca-direta", "Rosca direta com halter"],
    ["rosca-martelo", "Rosca martelo na polia"]
  ] },
  { id: "peito", nome: "Peito e Tríceps", movimentos: [
    ["flexao", "Flexão de braços"],
    ["triceps-polia", "Tríceps na polia com barra"]
  ] },
  { id: "pernas", nome: "Pernas", movimentos: [
    ["agachamento", "Agachamento com halter"],
    ["extensora", "Cadeira extensora"]
  ] }
];

module.exports = modelosDeTreino;
