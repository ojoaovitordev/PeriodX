# Revisão de Otimize seu tempo

## Reprodução

Use uma cópia local do repositório e um perfil de teste isolado. Execute `npm ci` e `npx playwright install chromium webkit`.

| Comando | Escopo |
| --- | --- |
| `npm test` | Validação, armazenamento, cálculos em milissegundos e compatibilidade |
| `npm run test:tempo` | Chromium e WebKit com toque, relógio controlado e capturas em `output/playwright/tempo` |
| `npm run test:browser` | Regressão do app via Playwright CLI, incluindo reordenação, toque duplo, backup, duplas e imersão |
| `npm run build` | Site estático em `dist`, com os arquivos públicos do servidor local e imagens dos exercícios |

Para usar o Chromium instalado pelo Playwright na regressão, configure `.playwright/cli.config.json` localmente com `{"browser":{"browserName":"chromium","launchOptions":{"channel":"chromium","headless":true}}}`.

## Evidências

Os 70 testes unitários passaram. O roteiro de tempo passou nos dois motores nas larguras de 320, 360, 393, 414, 430, 768, 1024 e 1440 px. O teste parte de armazenamento vazio e usa a interface para criar uma ficha isolada. Confere recolhimento, abertura por teclado, movimento reduzido, ausência de gravação ao expandir, quatro parcelas zeradas e anel neutro.

A verificação cobre a suspensão simulada por mudança de visibilidade, a saída completa da página, a reabertura de um descanso vencido e a recarga durante a pausa manual. O roteiro também altera a reserva, confirma a persistência, consulta o resultado após nova mudança e abre um registro antigo sem tempos.

A sessão de teste dura 420 segundos. São 128 em atividade, 150 de descanso, 90 cobertos, 30 ociosos, 12 de preparação e 10 de pausa manual. Os segmentos ocupam 398/420 do anel. Nenhuma parte da reserva disponível entra no total.

O comparativo usa o [card da lista de espera](https://lista.periodx.com.br/lista-de-espera) e a tela do app em 393 px. Ambos exibem um card de 361 px, anel de 168 px e grade 2 × 2. As diferenças no texto e na altura da parte inferior dependem da sessão. O app não importa código remoto da referência.

A simulação automatizada não cobre o bloqueio físico de um iPhone nem a recuperação do sistema após descarregar o navegador da memória. Para conferir esses casos, bloqueie o aparelho durante o intervalo e volte após o vencimento. Confira o fim do descanso no horário programado e a ausência de nova atividade até tocar em Iniciar próxima série.
