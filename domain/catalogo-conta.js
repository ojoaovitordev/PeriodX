// UUID determinístico a partir de uma chave estável: importar o mesmo
// aparelho duas vezes gera os mesmos IDs, então nada duplica no servidor.
function uuidDeterministico(chave) {
  let h1 = 0xdeadbeef, h2 = 0x41c6ce57, h3 = 0x9e3779b9, h4 = 0x85ebca6b;
  for (let i = 0; i < chave.length; i++) {
    const c = chave.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 2654435761);
    h2 = Math.imul(h2 ^ c, 1597334677);
    h3 = Math.imul(h3 ^ c, 3266489917);
    h4 = Math.imul(h4 ^ c, 668265263);
  }
  const hex = [h1, h2, h3, h4].map(h => (h >>> 0).toString(16).padStart(8, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-a${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

function exerciciosSemImagem(exercicios) {
  return (exercicios ?? []).map(({ imagem, series, ...resto }) => ({
    ...resto, series: series.map(criarSerie)
  }));
}

// Catálogo local -> linhas das tabelas, já com IDs estáveis por usuário.
function linhasDoCatalogo(catalogo, userId, agoraIso = new Date().toISOString()) {
  const fichas = [], sessoes = [], personalizados = [];
  (catalogo?.treinos ?? []).forEach((ficha, ordem) => {
    const plano = ficha.proximoPlano ?? ficha;
    const fichaId = uuidDeterministico(`ficha:${userId}:${ficha.id}`);
    fichas.push({
      id: fichaId, user_id: userId, id_local: ficha.id, nome: plano.nome,
      etapa: ficha.etapa ?? null, descanso_apos: !!ficha.descansoApos, ordem,
      exercicios: exerciciosSemImagem(plano.exercicios), atualizado_em: agoraIso, excluido_em: null
    });
    for (const sessao of ficha.historico ?? []) {
      sessoes.push({
        id: sessao.idSessao ? uuidDeterministico(`sessao:${userId}:${sessao.idSessao}`) : uuidDeterministico(`sessao:${userId}:${ficha.id}:${sessao.fim}:${sessao.nome}`),
        user_id: userId, ficha_id: fichaId, id_local_ficha: ficha.id,
        nome: sessao.nome, fim: sessao.fim, volume: sessao.volume,
        tempos: {
          idSessao: sessao.idSessao,
          duracaoMs: sessao.duracaoMs, ativoMs: sessao.ativoMs, descansoMs: sessao.descansoMs,
          pausasMs: sessao.pausasMs, ociosoMs: sessao.ociosoMs, preparacaoMs: sessao.preparacaoMs,
          pausaManualMs: sessao.pausaManualMs, seriesPrevistas: sessao.seriesPrevistas,
          tolerancia: sessao.tolerancia, toleranciaTotalMs: sessao.toleranciaTotalMs
        },
        exercicios: sessao.exercicios
      });
    }
  });
  for (const item of catalogo?.personalizados ?? []) {
    personalizados.push({
      id: uuidDeterministico(`personalizado:${userId}:${item.id}`),
      user_id: userId, id_local: item.id, nome: item.nome, grupo: item.grupo,
      equipamento: item.equipamento, unilateral: !!item.unilateral,
      atualizado_em: agoraIso, excluido_em: null
    });
  }
  const preferencias = {
    user_id: userId, dados: catalogo?.preferencias ?? {},
    treino_dia_id: catalogo?.treinoDiaId ?? null, atualizado_em: agoraIso
  };
  return { preferencias, fichas, sessoes, personalizados };
}

function resumoLocal(catalogo) {
  const treinos = catalogo?.treinos ?? [];
  return {
    fichas: treinos.length,
    sessoes: treinos.reduce((total, f) => total + (f.historico?.length ?? 0), 0)
  };
}

// Fila de envio: um item por registro; enfileirar de novo substitui o anterior.
function enfileirar(fila, item) {
  const chave = item.tabela + ":" + (item.linha.id ?? item.linha.user_id);
  return [...fila.filter(i => i.chave !== chave), { ...item, chave }];
}

function itensDaSincronizacao(linhas) {
  return [
    { tabela: "preferencias", linha: linhas.preferencias },
    ...linhas.fichas.map(linha => ({ tabela: "fichas", linha })),
    ...linhas.personalizados.map(linha => ({ tabela: "personalizados", linha })),
    ...linhas.sessoes.map(linha => ({ tabela: "sessoes", linha }))
  ];
}

// Junta o que veio do servidor no catálogo local sem apagar nada local:
// fichas novas entram, sessões novas entram no histórico da ficha certa.
function mesclarRemoto(catalogo, remoto) {
  const base = catalogo ?? { treinoDiaId: null, treinos: [] };
  const treinos = [...(base.treinos ?? [])];
  const porIdLocal = new Map(treinos.map(f => [f.id, f]));
  for (const linha of remoto.fichas ?? []) {
    if (linha.excluido_em || porIdLocal.has(linha.id_local)) continue;
    const ficha = {
      id: linha.id_local, nome: linha.nome, etapa: linha.etapa ?? undefined,
      descansoApos: !!linha.descanso_apos, atual: null,
      exercicios: linha.exercicios ?? [], historico: []
    };
    treinos.push(ficha);
    porIdLocal.set(ficha.id, ficha);
  }
  let sessoesNovas = 0;
  for (const linha of remoto.sessoes ?? []) {
    const ficha = porIdLocal.get(linha.id_local_ficha);
    if (!ficha) continue;
    ficha.historico = ficha.historico ?? [];
    if (ficha.historico.some(s => s.idSessao && linha.tempos?.idSessao
        ? s.idSessao === linha.tempos.idSessao
        : Date.parse(s.fim) === Date.parse(linha.fim) && s.nome === linha.nome)) continue;
    ficha.historico.push({
      nome: linha.nome, fim: new Date(linha.fim).toISOString(), volume: Number(linha.volume) || 0,
      ...Object.fromEntries(Object.entries(linha.tempos ?? {}).filter(([, v]) => v !== undefined && v !== null)),
      exercicios: linha.exercicios ?? []
    });
    ficha.historico.sort((a, b) => Date.parse(a.fim) - Date.parse(b.fim));
    sessoesNovas++;
  }
  const personalizados = [...(base.personalizados ?? [])];
  for (const linha of remoto.personalizados ?? []) {
    if (linha.excluido_em || personalizados.some(p => p.id === linha.id_local)) continue;
    personalizados.push({
      id: linha.id_local, nome: linha.nome, grupo: linha.grupo,
      equipamento: linha.equipamento, unilateral: !!linha.unilateral, custom: true
    });
  }
  const preferencias = { ...(remoto.preferencias?.dados ?? {}), ...(base.preferencias ?? {}) };
  if (!preferencias.nomePreferido && remoto.preferencias?.dados?.nomePreferido) {
    preferencias.nomePreferido = remoto.preferencias.dados.nomePreferido;
  }
  if (!preferencias.tema && ["claro", "escuro"].includes(remoto.preferencias?.dados?.tema)) {
    preferencias.tema = remoto.preferencias.dados.tema;
  }
  return {
    catalogo: {
      ...base,
      treinoDiaId: base.treinoDiaId ?? remoto.preferencias?.treino_dia_id ?? treinos[0]?.id ?? null,
      treinos, personalizados,
      ...(Object.keys(preferencias).length ? { preferencias } : {})
    },
    sessoesNovas
  };
}

