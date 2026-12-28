# PeriodX • ciclo de uma sessão

A página de treino controla a interface. O módulo domain/sessao.js calcula o volume e produz uma nova ficha com o histórico atualizado, preservando a entrada. A tela só troca de estado após a gravação local. O arquivo ficha.js valida a estrutura e seleciona o perfil. O catálogo antigo continua legível.

## Invariantes

- Cada linha de exercício tem seu próprio id. A Progressão agrupa as linhas por guiaId dentro de cada sessão e usa todas as séries válidas no volume e na decisão de subir a carga. Faixas conflitantes suspendem o aumento automático.
- Cada sessão nova recebe idSessao. A conversão para o banco preserva esse valor no JSON de tempos e deriva o ID remoto por usuário. Registros antigos continuam usando a chave anterior. Na restauração, horários equivalentes em fusos diferentes representam o mesmo instante.
- Os scripts de domínio são carregados com defer antes dos consumidores. A fila usa um módulo ES importado sob demanda. O servidor de desenvolvimento e o build compartilham a lista de arquivos públicos.

## Persistência e sincronização

O perfil v2 mantém o vínculo conhecido da ficha v1 e usa chaves separadas para as outras contas e visitantes. Uma ficha antiga sem vínculo é local e só é importada mediante confirmação. Ao sair, a ficha da conta permanece no aparelho, fora do perfil visitante. A separação no navegador não substitui a autorização por usuário no servidor.

A fila v2 possui versão, pendências e recibos por usuário. O serviço filtra o legado pelo proprietário e compara os dados com os recibos sem considerar atualizado_em. Os POSTs com sucesso confirmam apenas a versão enviada. Falhas mantêm as pendências para a próxima tentativa. O catálogo ainda é percorrido localmente a cada sincronização. Com Web Locks, as abas coordenam os envios. Sem essa API, a serialização se limita à página.

## Validação

Execute npm test e npm run build com Node 24. Para os testes de navegador, execute npm ci, npx playwright install chromium webkit e npm run test:tempo. Os comandos npm run lint e npm run format:check usam versões fixas via npm exec. A verificação do Prettier testa a estabilidade da formatação sem reescrever código.

Antes do merge, validar em Preview com contas de teste e banco isolado. Usar duas contas no mesmo navegador, sair e voltar, editar durante conexão lenta, finalizar sem rede, reconectar, restaurar em outro aparelho e conferir uma sessão única com um movimento repetido. Validar também o histórico legado, o backup e os dois modos de imersão. Não testar com dados reais.
