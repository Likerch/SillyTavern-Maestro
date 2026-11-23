// @vitest-environment happy-dom
// The Pult card «Nanovia» (release 1.35): balance, subscription quota, the Nanovia connection of the main chat and the
// button that opens Nanovia's panel, all read from the adapter.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createI18n } from '../../../src/core/i18n';
import { NANOVIA_STRINGS, NANOVIA_TAB, nanoviaTab } from '../../../src/features/nanovia';
import type { PultTab } from '../../../src/shared/contracts';
import { createRulesTestApp } from '../../helpers/rules-app';
import type { RulesTestApp } from '../../helpers/rules-app';
import { FakeNanoviaApi, description, hideNanovia, installNanovia, proxyUrl } from '../../helpers/nanovia';
import type { InstalledNanovia } from '../../helpers/nanovia';

const wait = (ms = 5) => new Promise((resolve) => setTimeout(resolve, ms));

let env: RulesTestApp;
let api: FakeNanoviaApi;
let installed: InstalledNanovia;
let container: HTMLElement;
let dispose: (() => void) | void;
let tab: PultTab;

const text = () => container.textContent ?? '';
const buttons = () => [...container.querySelectorAll('button')];
const button = (label: string) => buttons().find((node) => node.textContent?.includes(label));

beforeEach(() => {
    env = createRulesTestApp({ firstRunDone: true });
    env.app.i18n.register(NANOVIA_STRINGS);
    api = new FakeNanoviaApi();
    installed = installNanovia(env.app, api);
    tab = nanoviaTab(env.app, installed.adapter);
    container = document.createElement('div');
    document.body.append(container);
});

afterEach(() => {
    if (typeof dispose === 'function') dispose();
    dispose = undefined;
    container.remove();
    installed.remove();
    hideNanovia();
});

describe('the tab', () => {
    it('sits in the «Расширения» group after the dock', () => {
        expect(tab).toMatchObject({ id: NANOVIA_TAB, titleKey: 'nanovia.tab', group: 'extensions', icon: 'fa-bolt' });
        expect(tab.order).toBeGreaterThan(85);
    });

    it('has every string in both languages with the same placeholders', () => {
        const { en, ru } = NANOVIA_STRINGS;
        const placeholders = (value: string) => [...value.matchAll(/\{(\w+)\}/g)].map((match) => match[1]).sort();
        expect(Object.keys(ru).sort()).toEqual(Object.keys(en).sort());
        for (const [key, value] of Object.entries(en)) expect(placeholders(ru[key]!), key).toEqual(placeholders(value));
    });
});

describe('the account', () => {
    it('shows the balance, the quota used with bars, and when it was fetched', () => {
        api.brief = { usdBalance: '12.40', subscription: { dailyUsed: 0.426, weeklyUsed: 1.7 }, fetchedAt: Date.now() };
        dispose = tab.render(container);
        const account = text();
        expect(account).toContain('Balance$12.40');
        expect(account).toContain('Daily quota used: 43%');
        expect(account).toContain('Weekly quota used: 100%');
        const bars = [...container.querySelectorAll('[role="progressbar"]')];
        expect(bars.map((bar) => bar.getAttribute('aria-valuenow'))).toEqual(['43', '100']);
        expect(account).toContain('Updated');
    });

    it('says so when there is no subscription, no quota data or no snapshot yet', () => {
        api.brief = { usdBalance: null, subscription: null, fetchedAt: 0 };
        dispose = tab.render(container);
        expect(text()).toContain('SubscriptionNo subscription');
        expect(text()).not.toContain('Balance');
        if (typeof dispose === 'function') dispose();

        api.brief = { usdBalance: 'abc', subscription: { dailyUsed: null, weeklyUsed: null }, fetchedAt: 0 };
        dispose = tab.render(container);
        expect(text()).toContain('Balanceabc');
        expect(text()).toContain('No quota data');
        expect(container.querySelector('[role="progressbar"]')).toBeNull();
        if (typeof dispose === 'function') dispose();

        api.brief = null;
        dispose = tab.render(container);
        expect(text()).toContain('No account data yet');
    });

    it('refreshes through Nanovia and shows the new snapshot', async () => {
        api.brief = { usdBalance: '5.00', subscription: null, fetchedAt: 1 };
        api.refreshed = { usdBalance: '4.20', subscription: null, fetchedAt: 2 };
        dispose = tab.render(container);
        expect(text()).toContain('$5.00');
        button('Refresh')!.click();
        await wait(20);
        expect(api.calls).toContain('account.refresh');
        expect(text()).toContain('$4.20');
        expect(text()).not.toContain('$5.00');
    });

    it('is a plain note for a Nanovia without the account feature', () => {
        delete api.account;
        dispose = tab.render(container);
        expect(text()).toContain('This Nanovia does not report the account.');
        expect(button('Refresh')).toBeUndefined();
    });
});

describe('the main chat', () => {
    const live = (settings: Record<string, unknown>) => {
        (env.mock.context as unknown as Record<string, unknown>).chatCompletionSettings = settings;
    };

    it('shows the Nanovia connection the main chat talks through', () => {
        api.urls.set(
            proxyUrl('abc123'),
            description('abc123', {
                name: 'Flash routed',
                modelId: 'deepseek/deepseek-v4-flash',
                reasoning: { policy: 'fixed', effort: 'low', hideThoughts: false },
                billing: 'subscription',
            }),
        );
        live({ chat_completion_source: 'custom', custom_url: proxyUrl('abc123') });
        dispose = tab.render(container);
        const main = text();
        expect(main).toContain('ConnectionFlash routed');
        expect(main).toContain('Modeldeepseek/deepseek-v4-flash');
        expect(main).toContain('Reasoningfixed effort: low');
        expect(main).toContain('Billingsubscription only');
    });

    it('says the main chat is elsewhere otherwise', () => {
        live({ chat_completion_source: 'openrouter', custom_url: proxyUrl('abc123') });
        dispose = tab.render(container);
        expect(text()).toContain('The main chat does not use a Nanovia connection.');
    });
});

describe('the panel button', () => {
    it('opens Nanovia, and its account tab from the account block', () => {
        dispose = tab.render(container);
        button('Open Nanovia')!.click();
        button('Account in Nanovia')!.click();
        expect(api.panelCalls).toEqual([undefined, 'account']);
    });

    it('is not offered by a Nanovia without a panel', () => {
        delete api.openPanel;
        dispose = tab.render(container);
        expect(button('Open Nanovia')).toBeUndefined();
        expect(button('Account in Nanovia')).toBeUndefined();
    });
});

describe('redrawing', () => {
    it('follows Nanovia’s records and chat changes, and lets go on dispose', async () => {
        api.brief = { usdBalance: '5.00', subscription: null, fetchedAt: 1 };
        dispose = tab.render(container);
        expect(text()).toContain('$5.00');
        api.brief = { usdBalance: '4.00', subscription: null, fetchedAt: 2 };
        api.record();
        await wait(250);
        expect(text()).toContain('$4.00');
        api.brief = { usdBalance: '3.00', subscription: null, fetchedAt: 3 };
        await env.app.bus.emit('chat:changed', { chatId: 'c1' } as never);
        await wait(250);
        expect(text()).toContain('$3.00');
        if (typeof dispose === 'function') dispose();
        dispose = undefined;
        expect(api.recordListeners.size).toBe(0);
        api.brief = { usdBalance: '2.00', subscription: null, fetchedAt: 4 };
        await env.app.bus.emit('chat:changed', { chatId: 'c2' } as never);
        await wait(250);
        expect(text()).toContain('$3.00');
    });

    it('speaks Russian when asked to', () => {
        const ru = createI18n(() => 'ru');
        ru.register(NANOVIA_STRINGS);
        const russian = { ...env.app, i18n: ru } as typeof env.app;
        api.brief = { usdBalance: '5.00', subscription: { dailyUsed: 0.5, weeklyUsed: null }, fetchedAt: 0 };
        dispose = nanoviaTab(russian, installed.adapter).render(container);
        expect(text()).toContain('Баланс');
        expect(text()).toContain('Дневная квота израсходована: 50%');
        expect(text()).toContain('Основной чат не использует подключение Nanovia.');
    });
});
