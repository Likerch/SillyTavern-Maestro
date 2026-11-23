# Выпуск 1.35.0 — отчёт

Необязательная связь с Nanovia (`SillyTavern-Nanovia`: NanoGPT как провайдер вроде OpenRouter). Документ —
[`integration-nanovia.md`](../integration-nanovia.md). Дата: 2026-11-23. Ветка `nanovia-bridge`, не отправлена и без тега.

## Что сделано

- **Адаптер `nanovia`** (`src/adapters/nanovia/`): `globalThis.NANOVIA_API` версии 1, повторная проверка на
  `nanovia-api-ready`, каждый член необязателен (`features` и сам член). Читатель: `describeProfile`, `describeUrl`,
  `usage`, `account`, `advice`, `connections`, `openPanel`, `mainConnection`; ответы чистятся, ошибки не выходят наружу.
  Возможность `nanovia.present` регистрируется при первом появлении API: без Nanovia ничего нет.
- **Рассуждения в фоне**: `reasoningOverride(..., mapsOff)` в `src/core/llm.ts` и `applyScenarioParams(..., mapsReasoningOff)`
  в `src/domain/scenario-params.ts` — для профиля (или `custom_url`), который Nanovia опознаёт, уходит `none`, как через
  OpenRouter. Опознавание передаётся параметром, обе функции остаются чистыми.
- **«Расходы» (M21)**: строка «Эквивалент по ценам „плати за использование“» и заметка; только для сведения, в
  итоги, потолки и фоновый бюджет не попадает.
- **Карточка «Nanovia» в Пульте** (`src/features/nanovia/`, `src/app/nanovia-bridge.ts`): только пока API опубликовано.
- **Медик (M3)**: проверка «Nanovia: фоновые профили» (`src/features/medic/nanovia.ts`) — каждая находка
  `AdviceIssue` как предложение на двух языках, с подходящими моделями.
- **Студия пресета (M34)**: подключение Nanovia опознаётся по `custom_url` (`connectionFrom(settings, resolver)`) и не
  получает подсказок OpenRouter.

## Чего не трогали

`EXTERNAL_MODULES`, `AGENT_NEIGHBOURS`, `NEIGHBOUR_SOURCES`: у Nanovia нет задач, видов действий и записей журнала
через `MAESTRO_API`, а стоимость приходит обычным путём (`usage.cost` в ответе), поэтому и `cost.record` с префиксом
`nanovia.` не нужен.

## Как проверено

`npm run check` — типы, линтер, тесты (с двойником `NANOVIA_API`: `tests/helpers/nanovia.ts`; на каждый пункт есть
тесты, в том числе «Nanovia нет — поведение не меняется»). Сборка `dist/` пересобрана и закоммичена. На живой связке с
настоящей Nanovia не проверялось: она собирается отдельно.
