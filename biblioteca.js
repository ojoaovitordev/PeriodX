// IDs persistidos nas fichas e nos backups. Mudanças de rótulo preservam o ID.
// Cada família compartilha o padrão de movimento e a musculatura secundária.
const familiasDeMovimentos = [
  ["Peitoral", "Empurrar horizontal", ["Tríceps", "Ombros"], [
    ["supino-reto-barra", "Supino reto com barra", "Barra"],
    ["supino-inclinado-barra", "Supino inclinado com barra", "Barra"],
    ["supino-declinado-barra", "Supino declinado com barra", "Barra"],
    ["supino-reto-halteres", "Supino reto com halteres", "Halter"],
    ["supino-inclinado-halteres", "Supino inclinado com halteres", "Halter"],
    ["chest-press", "Chest press na máquina", "Máquina"],
    ["flexao", "Flexão de braços", "Peso corporal"],
    ["paralelas-peitoral", "Paralelas com foco no peitoral", "Peso corporal"]
  ]],
  ["Peitoral", "Adução do ombro", ["Ombros"], [
    ["crucifixo-reto", "Crucifixo reto com halteres", "Halter"],
    ["crucifixo-inclinado", "Crucifixo inclinado com halteres", "Halter"],
    ["crossover-alto", "Crossover alto", "Polia"],
    ["crossover-medio", "Crossover médio", "Polia"],
    ["crossover-baixo", "Crossover baixo", "Polia"],
    ["peck-deck", "Peck deck", "Máquina"]
  ]],
  ["Costas", "Puxada vertical", ["Bíceps", "Antebraço"], [
    ["puxada-alta", "Puxada alta", "Polia", false, ["Puxada alta pronada"]],
    ["puxada-articulada-unilateral", "Puxada unilateral na máquina articulada", "Máquina", true, ["Puxada articulada unilateral"]],
    ["puxada-alta-supinada", "Puxada alta supinada", "Polia"],
    ["puxada-neutra", "Puxada neutra com barra paralela", "Polia"],
    ["puxada-triangulo", "Puxada frente triângulo", "Polia", false, ["Puxada triângulo"]],
    ["barra-fixa-pronada", "Barra fixa pronada", "Peso corporal"],
    ["barra-fixa-supinada", "Barra fixa supinada", "Peso corporal"]
  ]],
  ["Costas", "Remada horizontal", ["Bíceps", "Ombros", "Trapézio"], [
    ["remada-curvada-barra", "Remada curvada com barra", "Barra"],
    ["remada-cavalinho-barra", "Remada cavalinho com barra T", "Barra"],
    ["remada-cavalinho", "Remada cavalinho máquina", "Máquina"],
    ["remada-baixa", "Remada baixa com barra aberta", "Polia"],
    ["remada-triangulo", "Remada baixa com triângulo", "Polia"],
    ["remada-unilateral-halter", "Remada unilateral com halter", "Halter", true],
    ["remada-unilateral", "Remada máquina unilateral", "Máquina", true, ["Remada unilateral máquina"]],
    ["remada-articulada", "Remada articulada bilateral", "Máquina"]
  ]],
  ["Costas", "Extensão do ombro", ["Peitoral"], [
    ["pullover-polia", "Pullover na polia", "Polia"],
    ["pullover-maquina", "Pullover na máquina", "Máquina"]
  ]],
  ["Ombros", "Empurrar vertical", ["Tríceps"], [
    ["desenvolvimento-barra", "Desenvolvimento com barra", "Barra"],
    ["desenvolvimento-halteres", "Desenvolvimento com halteres", "Halter"],
    ["desenvolvimento-maquina", "Desenvolvimento na máquina", "Máquina"],
    ["arnold-press", "Arnold press", "Halter"]
  ]],
  ["Ombros", "Abdução do ombro", ["Trapézio"], [
    ["elevacao-lateral-halteres", "Elevação lateral com halteres", "Halter"],
    ["elevacao-lateral-sentado", "Elevação lateral sentada com halteres", "Halter"],
    ["elevacao-lateral-polia", "Elevação lateral unilateral na polia", "Polia", true],
    ["elevacao-lateral-maquina", "Elevação lateral na máquina", "Máquina"]
  ]],
  ["Ombros", "Flexão do ombro", ["Peitoral"], [
    ["elevacao-frontal", "Elevação frontal com halteres", "Halter"]
  ]],
  ["Ombros", "Abdução horizontal do ombro", ["Trapézio", "Costas"], [
    ["crucifixo-invertido-halteres", "Crucifixo invertido com halteres", "Halter"],
    ["crucifixo-invertido", "Crucifixo invertido máquina", "Máquina"],
    ["face-pull", "Face pull com corda", "Polia"]
  ]],
  ["Ombros", "Remada vertical", ["Trapézio", "Bíceps"], [
    ["remada-alta", "Remada alta com barra", "Barra"]
  ]],
  ["Bíceps", "Flexão do cotovelo", ["Antebraço"], [
    ["rosca-direta-barra", "Rosca direta com barra", "Barra"],
    ["rosca-direta-barra-w", "Rosca direta com barra W", "Barra"],
    ["rosca-direta", "Rosca direta com halter", "Halter", false, ["Rosca direta halteres"]],
    ["rosca-alternada", "Rosca alternada com halteres", "Halter", true],
    ["rosca-martelo-halteres", "Rosca martelo com halteres", "Halter"],
    ["rosca-martelo-unilateral", "Rosca martelo unilateral com halter", "Halter", true],
    ["rosca-martelo", "Rosca martelo na polia", "Polia", false, ["Rosca martelo polia"]],
    ["rosca-scott-barra", "Rosca Scott com barra", "Barra"],
    ["rosca-scott-maquina", "Rosca Scott na máquina", "Máquina"],
    ["rosca-inclinada", "Rosca inclinada com halteres", "Halter"],
    ["rosca-concentrada", "Rosca concentrada", "Halter", true],
    ["rosca-bayesian", "Rosca Bayesian", "Polia", true],
    ["rosca-polia-baixa", "Rosca na polia baixa com barra", "Polia"]
  ]],
  ["Tríceps", "Extensão do cotovelo", [], [
    ["triceps-polia", "Tríceps na polia com barra", "Polia", false, ["Tríceps pulley barra"]],
    ["triceps-corda", "Tríceps com corda", "Polia"],
    ["triceps-frances", "Tríceps francês com halter", "Halter"],
    ["triceps-frances-unilateral", "Tríceps francês unilateral com halter", "Halter", true],
    ["triceps-inverso-polia", "Extensão de tríceps na polia com pegada supinada", "Polia", false, ["Tríceps inverso na polia"]],
    ["triceps-testa-barra-w", "Tríceps testa com barra W", "Barra"],
    ["triceps-testa-barra", "Tríceps testa com barra", "Barra"],
    ["triceps-testa-halteres", "Tríceps testa com halteres", "Halter"],
    ["triceps-unilateral-polia", "Tríceps unilateral na polia", "Polia", true],
    ["triceps-coice", "Tríceps coice com halter", "Halter", true]
  ]],
  ["Tríceps", "Empurrar", ["Peitoral", "Ombros"], [
    ["paralelas-triceps", "Paralelas com foco em tríceps", "Peso corporal"],
    ["supino-fechado", "Supino fechado", "Barra"]
  ]],
  ["Quadríceps", "Agachamento", ["Glúteos"], [
    ["agachamento-livre", "Agachamento livre com barra", "Barra"],
    ["agachamento-frontal", "Agachamento frontal com barra", "Barra"],
    ["agachamento", "Agachamento com halter", "Halter"],
    ["hack-squat", "Hack squat", "Máquina"],
    ["pendulum-squat", "Pendulum squat", "Máquina"],
    ["agachamento-smith", "Agachamento no Smith", "Smith"]
  ]],
  ["Quadríceps", "Pressão de pernas", ["Glúteos"], [
    ["leg-press-45", "Leg press 45°", "Máquina"],
    ["leg-press", "Leg press", "Máquina", false, ["Legpress"]],
    ["leg-press-horizontal", "Leg press horizontal", "Máquina"]
  ]],
  ["Quadríceps", "Extensão do joelho", [], [
    ["extensora", "Cadeira extensora", "Máquina"]
  ]],
  ["Quadríceps", "Avanço", ["Glúteos"], [
    ["afundo", "Afundo com halteres", "Halter", true],
    ["passada", "Passada com halteres", "Halter", true],
    ["agachamento-bulgaro", "Agachamento búlgaro", "Halter", true]
  ]],
  ["Posteriores", "Flexão do joelho", ["Panturrilhas"], [
    ["mesa-flexora", "Mesa flexora", "Máquina"],
    ["cadeira-flexora", "Cadeira flexora", "Máquina"],
    ["flexora-em-pe", "Flexora unilateral em pé", "Máquina", true],
    ["nordic-curl", "Nordic curl", "Peso corporal"]
  ]],
  ["Posteriores", "Dobradiça de quadril", ["Glúteos", "Lombar"], [
    ["stiff-barra", "Stiff com barra", "Barra"],
    ["stiff-halteres", "Stiff com halteres", "Halter"],
    ["terra-romeno", "Levantamento terra romeno", "Barra"],
    ["good-morning", "Good morning", "Barra"]
  ]],
  ["Glúteos", "Extensão do quadril", ["Posteriores"], [
    ["elevacao-pelvica-barra", "Elevação pélvica com barra", "Barra"],
    ["elevacao-pelvica-maquina", "Elevação pélvica na máquina", "Máquina"],
    ["glute-bridge", "Glute bridge no solo", "Peso corporal"],
    ["coice-polia", "Coice na polia", "Polia", true],
    ["coice-maquina", "Coice na máquina", "Máquina", true]
  ]],
  ["Glúteos", "Abdução do quadril", [], [
    ["abducao-maquina", "Abdução na máquina", "Máquina"],
    ["abducao-polia", "Abdução na polia", "Polia", true]
  ]],
  ["Glúteos", "Subida em banco", ["Quadríceps"], [
    ["step-up", "Step-up com halteres", "Halter", true]
  ]],
  ["Panturrilhas", "Flexão plantar", [], [
    ["panturrilha-em-pe", "Panturrilha em pé na máquina", "Máquina"],
    ["panturrilha-sentado", "Panturrilha sentado", "Máquina"],
    ["panturrilha-leg-press", "Panturrilha no leg press", "Máquina"],
    ["panturrilha-leg-horizontal", "Panturrilha no leg press horizontal (180°)", "Máquina", false, ["Panturrilha leg 180"]],
    ["panturrilha-smith", "Panturrilha no Smith", "Smith"],
    ["panturrilha-unilateral", "Panturrilha unilateral em pé", "Peso corporal", true]
  ]],
  ["Trapézio", "Elevação das escápulas", [], [
    ["encolhimento-barra", "Encolhimento com barra", "Barra"],
    ["encolhimento-halteres", "Encolhimento com halteres", "Halter"],
    ["encolhimento-maquina", "Encolhimento na máquina", "Máquina"]
  ]],
  ["Abdômen / Core", "Flexão do tronco", [], [
    ["abdominal-maquina", "Abdominal na máquina", "Máquina"],
    ["crunch", "Crunch no solo", "Peso corporal"],
    ["crunch-polia", "Crunch na polia", "Polia"],
    ["abdominal-infra", "Abdominal infra no solo", "Peso corporal"]
  ]],
  ["Abdômen / Core", "Flexão do quadril", ["Flexores do quadril"], [
    ["elevacao-pernas", "Elevação de pernas suspenso", "Peso corporal"],
    ["elevacao-joelhos", "Elevação de joelhos suspenso", "Peso corporal"]
  ]],
  ["Abdômen / Core", "Estabilização do tronco", [], [
    ["prancha", "Prancha frontal", "Peso corporal"],
    ["prancha-lateral", "Prancha lateral", "Peso corporal", true],
    ["ab-wheel", "Ab wheel com roda abdominal", "Outros"]
  ]],
  ["Lombar", "Extensão do tronco", ["Glúteos", "Posteriores"], [
    ["extensao-lombar", "Extensão lombar na máquina", "Máquina"],
    ["hiperextensao", "Hiperextensão no banco romano", "Peso corporal"],
    ["superman", "Superman no solo", "Peso corporal"]
  ]],
  ["Antebraço", "Flexão do punho", [], [
    ["rosca-punho", "Rosca de punho com barra", "Barra"]
  ]],
  ["Antebraço", "Extensão do punho", [], [
    ["rosca-punho-inversa", "Rosca de punho inversa", "Barra"]
  ]],
  ["Antebraço", "Flexão do cotovelo", ["Bíceps"], [
    ["rosca-inversa", "Rosca inversa com barra", "Barra"],
    ["rosca-inversa-polia", "Rosca inversa na polia baixa", "Polia"]
  ]],
  ["Antebraço", "Transporte de carga", ["Trapézio", "Abdômen / Core"], [
    ["farmer-walk", "Farmer walk com halteres", "Halter"]
  ]]
];
