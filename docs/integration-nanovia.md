# Maestro и Nanovia

> Maestro 1.35.0. Nanovia — `SillyTavern-Nanovia`: NanoGPT как провайдер вроде OpenRouter (её `docs/ARCHITECTURE.md` §1
> и §5, типы — `src/shared/contracts.ts`, имена глобалов — `src/shared/constants.ts`). Контракт — `src/adapters/nanovia/apis.ts`,
> копия нужной Maestro части `NanoviaApi` и ответов, которые он отдаёт (имена с приставкой `Nanovia`, чтобы не путаться с
> типами других соседей): меняется сначала в Nanovia, потом копируется сюда. Связь с Dramatis и Officina —
> [`integration-dramatis.md`](integration-dramatis.md), [`integration-officina.md`](integration-officina.md).

Nanovia делает NanoGPT «обычным» провайдером: каждое её **подключение** (модель, маршрутизация, рассуждения, оплата,
память, поиск) появляется в SillyTavern как профиль Connection Manager с `api: 'custom'` и адресом вида
`http://127.0.0.1:<порт>/c/<id подключения>/v1`. Поэтому чат, Qvink и все фоновые задачи Maestro, Dramatis, Localizer и
Officina выбирают такой профиль как любой другой. Прокси Nanovia переписывает `usage` ответа в духе OpenRouter
(`usage.cost`, причём 0 для запроса, который покрыла подписка), поэтому **стоимость доходит до казначея Maestro обычным
путём** — через ответ `/api/backends/chat-completions/generate`; `cost.record` с префиксом `nanovia.` не нужен, и
префикса `nanovia.` в `MAESTRO_API` нет (`EXTERNAL_MODULES`, `AGENT_NEIGHBOURS`, `NEIGHBOUR_SOURCES` не менялись).

Связь необязательная и **ничего не стоит без Nanovia**: ни манифеста в поиске, ни возможности, ни лампы в «Обзоре», ни
вкладки, ни проверки, ни подписок; без Nanovia поведение Maestro такое же, как в 1.34.

## 1. Как Maestro находит Nanovia

Адаптер `src/adapters/nanovia/index.ts` (id `nanovia`, `app.adapters.nanovia`; в коде — `adaptersOf(app)?.nanovia`):

- читает `globalThis.NANOVIA_API` вживую и принимает его, только если `version === 1`; расширение по манифесту не ищет
  (выключенное в ST расширение API не публикует);
- Nanovia может загрузиться позже Maestro: событие окна `nanovia-api-ready` (`{ detail: { version: 1 } }`) заново
  проверяет API, обновляет возможности и сообщает подписчикам `onChange` (карточка, проверка медика, «Расходы»);
- возможность `nanovia.present` (опубликован API версии 1) регистрируется **при первом появлении API**: в стеке без
  Nanovia нет красной лампы «Nanovia» в «Обзоре»; название лампы — `ui.stack.nanovia`;
- версия — `nanoviaVersion` из API; `features()` — список `features` (только строки);
- **каждый член необязателен.** `has('usage' | 'account' | 'advice' | 'panel' | 'connections' | 'describeProfile')` —
  верно, когда есть сам член с нужной формой. Контракт разрешает искать возможности и по `features`, и по члену; Maestro
  решает по члену: `features` Nanovia строит из запущенных функций панели, и базовые члены (`describeProfile`) в нём не
  названы (`SillyTavern-Nanovia/src/app/api.ts`). Сам список виден через `features()`. Член, за которым ничего нет,
  отвечает `null` или пусто, но не ошибкой. `describeUrl` — отдельный необязательный член (в `features` его нет): без него `describeUrl(url)` ищет единственный
  профиль Connection Manager с `api: 'custom'` и этим `api-url` и спрашивает о нём `describeProfile`; два профиля на
  один адрес (прямой режим, один и тот же базовый адрес NanoGPT) — ответ `null`, угадывать нельзя;
- все чтения защищены: брошенное исключение, мусор в ответе или неизвестный код дают «ничего» (`null`, `[]`, `false`),
  а не сломанный Maestro. Числа — конечные и неотрицательные, доли — в пределах 0…1, тексты — без лишних пробелов.

| Метод адаптера | Что даёт | Откуда в Nanovia |
|---|---|---|
| `present()`, `version()`, `features()`, `has(feature)` | есть ли API, версия, что в нём есть | `version`, `nanoviaVersion`, `features` |
| `describeProfile(profileId)` → `NanoviaProfileFacts \| null` | подключение Nanovia за профилем CM: `connectionId`, `name`, `modelId`, `reasoningPolicy`, `reasoningEffort`, `billing`, `canDisableReasoning` | `describeProfile` |
| `describesProfile(profileId)` | то же, да/нет — для горячего пути клиента ИИ | `describeProfile` |
| `describeUrl(customUrl)` | то же по `custom_url` (то, что несёт живое подключение) | `describeUrl` (или запасной путь выше) |
| `mainConnection()` | подключение Nanovia, через которое говорит основной чат: Chat Completion, источник Custom, и `custom_url` — адрес прокси; для прямого режима (адрес NanoGPT) — выбранный профиль CM с тем же адресом | `describeUrl`, `describeProfile` |
| `connections()` | список подключений (id, имя, модель, режим, оплата, профиль) | `connections` |
| `usage()` | итоги за сегодня: запросы, **реальная** стоимость, **эквивалент** по ценам «плати за использование», токены | `usage.today` |
| `onUsage(fn)` | запрос записан в журнал Nanovia (переходит на новый объект API сама) | `usage.onRecord` |
| `account()`, `refreshAccount()` | последний снимок счёта: баланс, доли дневной и недельной квоты подписки; обновить | `account.snapshot`, `account.refresh` |
| `advice(profileId)` → `NanoviaAdvice \| null` | `{ ok, issues[], suggestedModels[] }` — годен ли профиль для фона | `advice.backgroundProfile` |
| `canOpenPanel()`, `openPanel(tab?)` | открыть панель Nanovia (`'connections'`, `'catalog'`, `'account'`…) | `openPanel` |
| `onChange(fn)` | API появилось или переустановлено | событие `nanovia-api-ready` |

## 2. Что Maestro берёт у Nanovia

### Рассуждения фоновых задач

Фоновые задачи Maestro идут без пресета (`includePreset: false`), и модель с рассуждениями по умолчанию тратит всё на
размышления. Через OpenRouter клиент ИИ (`src/core/llm.ts`, `reasoningOverride`) шлёт `reasoning_effort: 'none'`.
С 1.35 так же — для профиля, который Nanovia опознаёт (`describeProfile(profileId)` не `null`): Nanovia переводит
«без рассуждений» в то, что умеет модель (у моделей, которые рассуждают всегда, — самый низкий уровень со скрытым
текстом). Клиенту ИИ опознавание передаёт приложение: `LlmClientDeps.mapsReasoningOff` (в `app.ts` —
`adapters.nanovia.describesProfile`); без Nanovia он отвечает «нет» сразу. Задача «ассистент» (рассуждения нужны) и
явно заданный уровень (`request.reasoning`) не меняются.

То же для основного чата: сценарий генерации с `reasoning: 'off'` (`applyScenarioParams`,
`src/domain/scenario-params.ts`) ставит `reasoning_effort: 'none'` не только для `openrouter`, но и для источника
Custom, чей `custom_url` Nanovia опознаёт (`describeUrl`). Функция чистая: опознавание приходит параметром.

### «Расходы» (M21)

Если у Nanovia есть `usage`, под таблицей итогов — отдельный блок: «Nanovia сегодня, реальная стоимость» (сколько
денег, сколько запросов), рядом — **«Эквивалент по ценам „плати за использование“»** (`UsageTotals.equivalentUsd`) и
заметка: запросы, покрытые подпиской, считаются здесь и в любом лимите как $0. Эквивалент — **только для сведения**: он
не попадает ни в таблицу, ни в сводки по дням, ни в потолок фона, ни в общий дневной лимит, ни в
`CostMeter` — его читает только вид. Блок перерисовывается на каждую запись Nanovia.

### Карточка «Nanovia» в Пульте

Вкладка группы «Расширения» (после дока соседей), `src/features/nanovia/card.ts`; её добавляет
`src/app/nanovia-bridge.ts`, **только пока API опубликовано** (и убирает, когда его нет): баланс, доли дневной и
недельной квоты подписки (с полосками), «Нет подписки» / «Данных о квоте нет», подключение основного чата (имя, модель,
политика рассуждений, оплата) или «Основной чат не использует подключение Nanovia», кнопки «Открыть Nanovia»
(`openPanel()`), «Счёт в Nanovia» (`openPanel('account')`) и «Обновить» (`account.refresh`). Кнопки, для которых у
Nanovia нет члена, не показываются.

### Медик (M3)

Проверка «Nanovia: фоновые профили» (вкладка «Здоровье», `src/features/medic/nanovia.ts`) — только пока Nanovia есть.
Берёт профили, через которые Maestro ходит в фон (`CoreSettings.profiles`: основной, запасной и профили задач; каждый
один раз), спрашивает `advice.backgroundProfile` и превращает каждую находку в предложение (en + ru), называя профиль
(по имени в Connection Manager) и то, что им пользуется:

| `AdviceIssue.code` | Что говорит медик |
|---|---|
| `reasoning.alwaysOn` | модель рассуждает всегда: каждый фоновый запрос оплачивает размышления; лучше модель, у которой их можно выключить — **+ подходящие модели** |
| `reasoning.policyOn` | политика рассуждений подключения не слушает «без рассуждений» фоновых задач — **+ подходящие модели** |
| `billing.bypassesSubscription` | настройки подключения выводят запросы из подписки: фон оплачивается по ценам «плати за использование» |
| `memory.overlapsQvink` | «Context Memory» Nanovia и пересказы Qvink накладываются |
| `route.pluginDown` | плагин Nanovia не отвечает, запросы не проходят |
| `model.unknown` | каталог Nanovia не знает модель — **+ подходящие модели** |

«Подходящие модели» — `BackgroundAdvice.suggestedModels` (рассуждают по желанию и умеют структурированный ответ); они
дописываются к находкам про модель, а не к находкам про оплату, память и плагин. Статус — «Предупреждение», если есть
находка `warn`, иначе «Норма» (заметки `info` всё равно в тексте); «Пропуск» — без Nanovia, без `advice` в ней или когда ни
один фоновый профиль не подключение Nanovia. Неизвестный код находки (Nanovia добавила новый) отбрасывается. Проверка
только читает: ничего не чинит и не пишет в Nanovia.

### Студия пресета (M34)

Подключение Nanovia — источник Custom, и подсказки по провайдеру раньше говорили бы о нём «через OpenRouter». С 1.35
`connectionFrom(settings, resolver)` (`src/domain/preset-analysis-hints.ts`) узнаёт его по `custom_url` (резолвер
передаёт `presetStudio/analysis.ts` через `describeUrl`) и кладёт описание в `ConnectionInfo.nanovia`. Тогда:

- вместо подсказок про усилие рассуждений и «Request model reasoning» — `nanoviaReasoning{Follow,Fixed,Off,Default,Other}`:
  как политика подключения обращается с «Reasoning Effort» пресета (следует ему, держит фиксированный уровень, выключает,
  не передаёт ничего, неизвестная политика);
- температура — нейтральная `temperatureNanovia` (без «через OpenRouter»), «вне диапазона» — прежняя;
- подсказок OpenRouter (`prefillEos`, `openrouterProvider`, `reasoning*`) подключение Nanovia не получает; общие для модели
  (`systemMerge`, `assistantDepth`) остаются;
- без Nanovia, для другого адреса Custom или без резолвера результат не меняется.

## 3. Чего нет

- Записи в Nanovia: Maestro её только читает. Подключения и профили создаёт сама Nanovia.
- `cost.record` с префиксом `nanovia.`, задач, видов действий и записей журнала под префиксом `nanovia.`.
- Проверки «модель годится для основного чата»: советы Nanovia — про фоновые профили.

## 4. Проверка

- Двойник API — `tests/helpers/nanovia.ts` (`FakeNanoviaApi`, `installNanovia`, `publishNanovia`): члены — свои свойства,
  `delete api.usage` даёт Nanovia без этой возможности.
- Адаптер — `tests/adapters/nanovia.test.ts`: «Nanovia нет» (ни возможности, ни обращений, ни сети), позднее появление,
  `features`, чистка ответов, запасной путь `describeUrl`, основной чат, подписки.
- Рассуждения — `tests/core/llm.test.ts`, `tests/domain/scenario-params.test.ts`, `tests/features/scenarios/engine.test.ts`.
- «Расходы» — `tests/features/treasurer/view.test.ts` (эквивалент не попадает ни в итоги, ни в потолки).
- Карточка — `tests/features/nanovia/card.test.ts`, `tests/app/nanovia-bridge.test.ts`.
- Медик — `tests/features/medic/nanovia.test.ts`; студия пресета — `tests/domain/preset-analysis-hints.test.ts`,
  `tests/features/presetStudio/analysis.test.ts`.
