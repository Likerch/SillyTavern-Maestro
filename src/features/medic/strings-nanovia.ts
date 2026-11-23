// M3 «Медик»: the check of the background profiles that are Nanovia connections (release 1.35). Russian is the primary
// language; the user is addressed with masculine or neutral forms. One text per AdviceIssue code of Nanovia's
// `advice.backgroundProfile`; the placeholders are {profile} (the name in the Connection Manager), {tasks} (what uses it),
// {model} (the connection's model) and {policy} (the connection's reasoning policy).
import type { I18nParts } from '../../shared/contracts';

export const NANOVIA_MEDIC_STRINGS: I18nParts = {
    en: {
        'm3.check.nanovia': 'Nanovia: background profiles',
        'm3.nanovia.absent': 'Nanovia is not active.',
        'm3.nanovia.noAdvice': 'This Nanovia does not give advice on background profiles.',
        'm3.nanovia.none': 'None of the background profiles is a Nanovia connection.',
        'm3.nanovia.ok': 'Background profiles that are Nanovia connections: {count}. Nanovia has nothing to add.',
        'm3.nanovia.suggest': 'Good for background work: {models}.',
        'm3.nanovia.policy.follow': 'follows the request',
        'm3.nanovia.policy.fixed': 'fixed effort',
        'm3.nanovia.policy.off': 'off',
        'm3.nanovia.policy.default': 'the model’s default',

        'm3.nanovia.issue.reasoning.alwaysOn':
            'Profile “{profile}” ({tasks}): {model} always reasons, so every background request pays for thinking. Nanovia sends the lowest effort and hides the text, but a model whose reasoning can be switched off is faster and cheaper.',
        'm3.nanovia.issue.reasoning.policyOn':
            'Profile “{profile}” ({tasks}): the reasoning policy of the connection ({policy}) ignores the “no reasoning” that background tasks ask for, so {model} thinks on every request. Set the policy to “follows the request” or “off” in the Nanovia panel.',
        'm3.nanovia.issue.billing.bypassesSubscription':
            'Profile “{profile}” ({tasks}): the connection’s settings take its requests out of the Nanovia subscription, so background work is billed pay-as-you-go. Set its billing to “subscription” in the Nanovia panel or drop the setting that bypasses it.',
        'm3.nanovia.issue.memory.overlapsQvink':
            'Profile “{profile}” ({tasks}): Nanovia’s Context Memory is on while Qvink keeps its own summaries: two memories overlap and both cost tokens. Keep one of them.',
        'm3.nanovia.issue.route.pluginDown':
            'Profile “{profile}” ({tasks}): the Nanovia plugin is not answering, so requests through this connection fail. Start the plugin or switch the connection to direct mode in the Nanovia panel.',
        'm3.nanovia.issue.model.unknown':
            'Profile “{profile}” ({tasks}): the Nanovia catalog does not know {model}, so it cannot tell whether the model reasons or answers in JSON. Pick a model from the catalog.',
    },
    ru: {
        'm3.check.nanovia': 'Nanovia: фоновые профили',
        'm3.nanovia.absent': 'Nanovia не активен.',
        'm3.nanovia.noAdvice': 'Эта версия Nanovia не даёт советов по фоновым профилям.',
        'm3.nanovia.none': 'Ни один фоновый профиль не является подключением Nanovia.',
        'm3.nanovia.ok': 'Фоновых профилей, которые являются подключениями Nanovia: {count}. Nanovia добавить нечего.',
        'm3.nanovia.suggest': 'Для фоновой работы подходят: {models}.',
        'm3.nanovia.policy.follow': 'как в запросе',
        'm3.nanovia.policy.fixed': 'фиксированный уровень',
        'm3.nanovia.policy.off': 'выключены',
        'm3.nanovia.policy.default': 'умолчание модели',

        'm3.nanovia.issue.reasoning.alwaysOn':
            'Профиль «{profile}» ({tasks}): {model} рассуждает всегда, поэтому каждый фоновый запрос оплачивает размышления. Nanovia шлёт самый низкий уровень и прячет текст, но модель, у которой рассуждения можно выключить, быстрее и дешевле.',
        'm3.nanovia.issue.reasoning.policyOn':
            'Профиль «{profile}» ({tasks}): политика рассуждений подключения ({policy}) не слушает «без рассуждений», о котором просят фоновые задачи, и {model} думает в каждом запросе. Поставь в панели Nanovia политику «как в запросе» или «выключены».',
        'm3.nanovia.issue.billing.bypassesSubscription':
            'Профиль «{profile}» ({tasks}): настройки подключения выводят его запросы из подписки Nanovia, и фоновая работа оплачивается по ценам «плати за использование». Поставь в панели Nanovia оплату «подписка» или убери настройку, которая её обходит.',
        'm3.nanovia.issue.memory.overlapsQvink':
            'Профиль «{profile}» ({tasks}): включена «Context Memory» Nanovia, а Qvink ведёт свои пересказы: две памяти накладываются, и обе тратят токены. Оставь одну из них.',
        'm3.nanovia.issue.route.pluginDown':
            'Профиль «{profile}» ({tasks}): плагин Nanovia не отвечает, запросы через это подключение не проходят. Запусти плагин или переведи подключение в прямой режим в панели Nanovia.',
        'm3.nanovia.issue.model.unknown':
            'Профиль «{profile}» ({tasks}): каталог Nanovia не знает {model}, поэтому не может сказать, рассуждает ли модель и отвечает ли JSON. Выбери модель из каталога.',
    },
};
