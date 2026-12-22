(() => {
  const formatoBackup = "periodx.backup";
  const versaoBackup = 1;
  const limiteArquivo = 16 * 1024 * 1024;
  const exportar = document.querySelector("#exportar-backup");
  const importar = document.querySelector("#importar-backup");
  const seletor = document.querySelector("#arquivo-backup");
  const aviso = document.querySelector("#aviso-backup");
  const dialogo = document.querySelector("#confirmar-backup");
  const avisoRestauracao = document.querySelector("#aviso-restauracao");
  const copiar = document.querySelector("#copiar-dados-atuais");
  let restauracao;

  function lerBackup(texto) {
    const dados = JSON.parse(texto);
    // Os valores válidos copiados do armazenamento também servem para recuperação.
    if (dados && Object.hasOwn(dados, "formato")) {
      if (dados.formato !== formatoBackup || dados.versao !== versaoBackup) throw new Error("Formato de backup incompatível");
      return validarCatalogo(dados.catalogo);
    }
    return validarCatalogo(dados);
  }

  function baixarJson(prefixo, dados) {
    const arquivo = new Blob([JSON.stringify(dados)], { type: "application/json" });
    const url = URL.createObjectURL(arquivo);
    const link = document.createElement("a");
    link.href = url;
    link.download = `periodx-${prefixo}-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function exportarDados(status) {
    try {
      const salvo = localStorage.getItem(chaveFicha);
      if (salvo === null) {
        status.textContent = "Ainda não há dados salvos neste navegador.";
        return;
      }
      let catalogo;
      try {
        catalogo = lerCatalogo(salvo);
      } catch {
        // Guarde o valor como string JSON para preservar inclusive texto malformado.
        baixarJson("dados-originais", { formato: "periodx.dados-originais", conteudo: salvo });
        status.textContent = "Cópia dos dados originais preparada para recuperação manual.";
        return;
      }
      baixarJson("backup", { formato: formatoBackup, versao: versaoBackup, catalogo });
      status.textContent = "Backup preparado para download.";
    } catch {
      status.textContent = "Não foi possível baixar os dados locais.";
    }
  }

  exportar.addEventListener("click", () => exportarDados(aviso));
  copiar.addEventListener("click", () => exportarDados(avisoRestauracao));
  importar.addEventListener("click", () => seletor.click());
  seletor.addEventListener("change", async () => {
    const arquivo = seletor.files[0];
    seletor.value = "";
    if (!arquivo) return;
    if (arquivo.size > limiteArquivo) {
      aviso.textContent = "O arquivo excede o limite de 16 MiB.";
      return;
    }
    importar.disabled = true;
    aviso.textContent = "";
    try {
      let catalogo;
      let versao;
      try {
        catalogo = lerBackup(await arquivo.text());
        versao = JSON.stringify(catalogo);
      } catch {
        aviso.textContent = "Não foi possível ler um backup válido do PeriodX neste arquivo.";
        return;
      }
      let anterior;
      try {
        anterior = localStorage.getItem(chaveFicha);
      } catch {
        aviso.textContent = "Não foi possível acessar o armazenamento deste navegador.";
        return;
      }
      const fichas = catalogo.treinos.length;
      const sessoes = catalogo.treinos.reduce((total, ficha) => total + (ficha.historico?.length ?? 0), 0);
      document.querySelector("#resumo-backup").textContent =
        `O arquivo contém ${fichas} ${fichas === 1 ? "ficha" : "fichas"} e ${sessoes} ${sessoes === 1 ? "treino finalizado" : "treinos finalizados"}.`;
      document.querySelector("#instrucao-backup").textContent = anterior === null
        ? "Os registros do arquivo serão salvos neste navegador."
        : "As fichas, as séries em andamento, o histórico e as imagens salvas serão substituídos. Você pode baixar os dados atuais antes de continuar.";
      copiar.hidden = anterior === null;
      avisoRestauracao.textContent = "";
      restauracao = { anterior, versao };
      dialogo.showModal();
    } finally {
      importar.disabled = false;
      if (!dialogo.open) importar.focus();
    }
  });

  document.querySelector("#cancelar-backup").addEventListener("click", () => dialogo.close());
  dialogo.addEventListener("close", () => {
    restauracao = null;
    importar.focus();
  });
  document.querySelector("#restaurar-backup").addEventListener("click", () => {
    if (!restauracao || !dialogo.open) return;
    try {
      // Compare com o valor exibido na prévia antes de substituir em uma única gravação.
      if (localStorage.getItem(chaveFicha) !== restauracao.anterior) {
        dialogo.close();
        aviso.textContent = "Os dados locais mudaram em outra aba. Selecione o arquivo novamente para restaurar.";
        return;
      }
      localStorage.setItem(chaveFicha, restauracao.versao);
    } catch {
      avisoRestauracao.textContent = "Não foi possível gravar o backup. Os dados atuais foram preservados. Verifique o acesso ao armazenamento e o espaço disponível.";
      return;
    }
    dialogo.close();
    window.dispatchEvent(new Event("periodx:catalogo-restaurado"));
    aviso.textContent = "Backup restaurado neste navegador.";
  });

  exportar.disabled = importar.disabled = false;
})();
