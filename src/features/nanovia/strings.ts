// The Pult card «Nanovia» (release 1.35). Russian is the primary language; the user is addressed with masculine or
// neutral forms. The card exists only while Nanovia (NanoGPT as an OpenRouter-like provider) is installed.
import type { I18nParts } from '../../shared/contracts';

export const NANOVIA_STRINGS: I18nParts = {
    en: {
        'nanovia.tab': 'Nanovia',
        'nanovia.intro':
            'NanoGPT through Nanovia: its connections are ordinary Connection Manager profiles, so the chat and the background tasks use them like any other.',
        'nanovia.open': 'Open Nanovia',
        'nanovia.openAccount': 'Account in Nanovia',
        'nanovia.refresh': 'Refresh',

        'nanovia.section.account': 'Account',
        'nanovia.account.none': 'No account data yet: open Nanovia or press “Refresh”.',
        'nanovia.account.unsupported': 'This Nanovia does not report the account.',
        'nanovia.account.balance': 'Balance',
        'nanovia.account.updated': 'Updated',
        'nanovia.sub.title': 'Subscription',
        'nanovia.sub.none': 'No subscription',
        'nanovia.sub.noData': 'No quota data',
        'nanovia.sub.daily': 'Daily quota used: {percent}%',
        'nanovia.sub.weekly': 'Weekly quota used: {percent}%',

        'nanovia.section.main': 'Main chat',
        'nanovia.main.none': 'The main chat does not use a Nanovia connection.',
        'nanovia.main.connection': 'Connection',
        'nanovia.main.model': 'Model',
        'nanovia.main.reasoning': 'Reasoning',
        'nanovia.main.billing': 'Billing',
        'nanovia.policy.follow': 'follows the request',
        'nanovia.policy.fixed': 'fixed effort: {effort}',
        'nanovia.policy.off': 'off',
        'nanovia.policy.default': 'the model’s default',
        'nanovia.billing.auto': 'automatic',
        'nanovia.billing.subscription': 'subscription only',
        'nanovia.billing.paygo': 'pay-as-you-go',
    },
    ru: {
        'nanovia.tab': 'Nanovia',
        'nanovia.intro':
            'NanoGPT через Nanovia: его подключения — обычные профили Connection Manager, поэтому чат и фоновые задачи пользуются ими как любыми другими.',
        'nanovia.open': 'Открыть Nanovia',
        'nanovia.openAccount': 'Счёт в Nanovia',
        'nanovia.refresh': 'Обновить',

        'nanovia.section.account': 'Счёт',
        'nanovia.account.none': 'Данных о счёте пока нет: открой Nanovia или нажми «Обновить».',
        'nanovia.account.unsupported': 'Эта версия Nanovia не сообщает о счёте.',
        'nanovia.account.balance': 'Баланс',
        'nanovia.account.updated': 'Обновлено',
        'nanovia.sub.title': 'Подписка',
        'nanovia.sub.none': 'Подписки нет',
        'nanovia.sub.noData': 'Данных о квоте нет',
        'nanovia.sub.daily': 'Дневная квота израсходована: {percent}%',
        'nanovia.sub.weekly': 'Недельная квота израсходована: {percent}%',

        'nanovia.section.main': 'Основной чат',
        'nanovia.main.none': 'Основной чат не использует подключение Nanovia.',
        'nanovia.main.connection': 'Подключение',
        'nanovia.main.model': 'Модель',
        'nanovia.main.reasoning': 'Рассуждения',
        'nanovia.main.billing': 'Оплата',
        'nanovia.policy.follow': 'как в запросе',
        'nanovia.policy.fixed': 'фиксированный уровень: {effort}',
        'nanovia.policy.off': 'выключены',
        'nanovia.policy.default': 'умолчание модели',
        'nanovia.billing.auto': 'автоматически',
        'nanovia.billing.subscription': 'только подписка',
        'nanovia.billing.paygo': 'по факту использования',
    },
};
