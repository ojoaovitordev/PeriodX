# PeriodX · Otimize seu tempo

A branch `feature/otimizacao-tempo-real` parte da versão do app com imersão e duplas (589fd98). A próxima etapa é revisar o Preview em aparelho físico antes de autorizar uma publicação. A landing page é apenas referência.

O app guarda o catálogo em `periodx.ficha.v1` no navegador. Cada domínio tem armazenamento próprio. No primeiro acesso, crie uma ficha ou importe um backup pela tela inicial. Exporte uma cópia atual antes de mudar de domínio. A restauração substitui o catálogo local após confirmação.

## Fluxo e persistência

- `treino.js` registra o instante de início e congela a quantidade de séries previstas ao abrir a sessão. Reordenação e adição de séries preservam essa quantidade. A atualização periódica solicita nova leitura e a volta à aba também. A duração vem da diferença entre horários em milissegundos.
- `cronometros.js` mantém os intervalos de atividade, descanso, preparação e pausa manual. O descanso usa somente o intervalo realizado até o limite programado. O excesso começa no vencimento, mesmo com a página fechada. Só uma nova ação pode iniciar esforço.
- Na sessão aberta, `ociosoMs` mantém o excedente bruto acumulado por compatibilidade. `resumoTempo` divide esse excesso entre `pausasMs` e `ociosoMs` líquidos. A reserva é única e vale 30 segundos por série por padrão. Em Preferências de descanso, o usuário pode mudar os segundos ou fixar minutos por treino. Zero desativa a cobertura. Salvar a preferência recalcula a sessão aberta inteira.
- A finalização salva esse resumo com `tolerancia`, `toleranciaTotalMs`, `seriesPrevistas`, `preparacaoMs` e `pausaManualMs` junto das séries confirmadas. Os campos novos são opcionais na leitura de registros antigos. O histórico é apresentado sem consultar as preferências atuais.
- `tempo.js` e `tempo.css` renderizam o mesmo componente no primeiro acesso, no treino, no resumo e na consulta por sessão. O anel usa proporções sobre a duração total, incluindo o tempo neutro no denominador. Só a apresentação arredonda números. A interface respeita movimento reduzido.

Consulte a [revisão e os testes](docs/REVISAO.md).
