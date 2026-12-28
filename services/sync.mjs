// O bloqueio cobre leitura, envio e confirmação. Sem Web Locks, serializa
// as chamadas desta página e revalida cada item antes de confirmar.
const tarefas = new Map();

export function exclusivo(nome, executar) {
  if (globalThis.navigator?.locks?.request) return navigator.locks.request(nome, executar);
  const anterior = tarefas.get(nome) ?? Promise.resolve();
  const atual = anterior.then(executar, executar).finally(() => {
    if (tarefas.get(nome) === atual) tarefas.delete(nome);
  });
  tarefas.set(nome, atual);
  return atual;
}

function chave(item) {
  return item.tabela + ":" + (item.linha.id ?? item.linha.user_id);
}

function assinatura({ tabela, linha }) {
  if (tabela === "sessoes") return linha.id;
  const dados = { ...linha };
  delete dados.atualizado_em;
  return JSON.stringify(dados);
}

export async function sincronizar({ storage, id, listar, ativo, enviar }) {
  const prefixo = "periodx.sync.v2:" + id;
  return exclusivo(prefixo, async () => {
    if (!ativo()) return "local";
    const ler = () => JSON.parse(storage.getItem(prefixo) ?? "null") ??
      { versao: 2, fila: [], recibos: {} };
    const salvar = estado => storage.setItem(prefixo, JSON.stringify(estado));
    const estado = ler();
    if (estado.versao !== 2) throw new Error("Versão de sincronização desconhecida");
    const pendentes = new Map();
    const incluir = item => {
      if (item.linha.user_id !== id) return;
      const k = chave(item);
      if (estado.recibos[k] === assinatura(item)) pendentes.delete(k);
      else pendentes.set(k, item);
    };
    if (!estado.migrado) {
      const antigas = JSON.parse(storage.getItem("periodx.fila.v1") ?? "[]");
      antigas.forEach(incluir);
      estado.migrado = true;
    }
    estado.fila.forEach(incluir);
    const iniciais = listar();
    const originais = new Map(iniciais.map(item => [chave(item), assinatura(item)]));
    iniciais.forEach(incluir);
    estado.fila = [...pendentes.values()];
    salvar(estado);

    let falha = null;
    const enviados = new Map();
    for (const item of estado.fila) {
      if (!ativo()) return "local";
      try {
        await enviar(item);
        enviados.set(chave(item), assinatura(item));
      } catch (erro) {
        falha = erro.status ? "erro" : "aguardando";
        break;
      }
    }
    if (!ativo()) return "local";
    // Uma alteração durante o POST não pode ser confirmada pela resposta antiga.
    const recente = ler();
    for (const [k, valor] of enviados) recente.recibos[k] = valor;
    recente.fila = recente.fila.filter(item => enviados.get(chave(item)) !== assinatura(item));
    // Inclui também mudanças locais feitas enquanto a rede respondia.
    const fila = new Map(recente.fila.map(item => [chave(item), item]));
    for (const item of listar()) {
      const k = chave(item);
      if (item.linha.user_id === id && originais.get(k) !== assinatura(item)) fila.set(k, item);
    }
    recente.fila = [...fila.values()];
    salvar(recente);
    return falha ?? (recente.fila.length ? "aguardando" : "sincronizado");
  });
}
