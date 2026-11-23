// @vitest-environment happy-dom
// Nanovia (release 1.35): the adapter finds NANOVIA_API v1 (also when it appears later, on `nanovia-api-ready`), costs
// nothing without it, checks every member before use, cleans what it returns and never throws.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createAdapters } from '../../src/adapters';
import type { Adapters } from '../../src/adapters';
import {
    NANOVIA_API_GLOBAL,
    NANOVIA_API_READY_EVENT,
    readNanoviaAccount,
    readNanoviaAdvice,
    readNanoviaApi,
    readNanoviaProfile,
    readNanoviaUsage,
} from '../../src/adapters/nanovia';
import { clearScripts, createStand, silentLog } from '../helpers/adapters-host';
import type { AdapterStand } from '../helpers/adapters-host';
import { FakeNanoviaApi, description, hideNanovia, proxyUrl, publishNanovia } from '../helpers/nanovia';

const globals = globalThis as unknown as Record<string, unknown>;

let stand: AdapterStand;
let adapters: Adapters;

function build(): Adapters {
    return createAdapters(stand.host, silentLog, { importModule: stand.importModule, fetch: stand.fetchManifest });
}

beforeEach(() => {
    stand = createStand();
    adapters = build();
});

afterEach(() => {
    adapters.nanovia.dispose();
    clearScripts();
    hideNanovia();
});

describe('without Nanovia', () => {
    it('does nothing and costs nothing: no capability, no lookup, no request, empty answers', async () => {
        expect(adapters.nanovia.capabilityIds()).toEqual([]);
        expect([...stand.caps.probes.keys()].filter((id) => id.startsWith('nanovia'))).toEqual([]);
        await adapters.nanovia.ready();
        await stand.caps.refresh();
        const nanovia = adapters.nanovia;
        expect(nanovia.present()).toBe(false);
        expect(nanovia.capabilities()).toEqual([]);
        expect(nanovia.version()).toBeUndefined();
        expect(nanovia.features()).toEqual([]);
        expect(nanovia.has('usage')).toBe(false);
        expect(nanovia.describeProfile('p')).toBeNull();
        expect(nanovia.describesProfile('p')).toBe(false);
        expect(nanovia.describeUrl('http://127.0.0.1:8787/c/abc123/v1')).toBeNull();
        expect(nanovia.mainConnection()).toBeNull();
        expect(nanovia.connections()).toEqual([]);
        expect(nanovia.usage()).toBeNull();
        expect(nanovia.account()).toBeNull();
        expect(await nanovia.refreshAccount()).toBeNull();
        expect(nanovia.advice('p')).toBeNull();
        expect(nanovia.canOpenPanel()).toBe(false);
        expect(nanovia.openPanel('catalog')).toBe(false);
        // No manifest lookup, no extension list, nothing fetched: the adapter never went looking for an extension.
        expect(stand.fetched).toEqual([]);
        expect(stand.loadCalls).toEqual([]);
        expect(stand.importedUrls).toEqual([]);
    });

    it('subscribing costs nothing either', () => {
        const off = adapters.nanovia.onUsage(() => {});
        const offChange = adapters.nanovia.onChange(() => {});
        off();
        offChange();
        expect(adapters.nanovia.present()).toBe(false);
    });
});

describe('detection', () => {
    it('accepts only version 1', () => {
        const api = new FakeNanoviaApi();
        expect(readNanoviaApi(api)).toBe(api);
        expect(readNanoviaApi({ version: 2 })).toBeUndefined();
        expect(readNanoviaApi({})).toBeUndefined();
        expect(readNanoviaApi(null)).toBeUndefined();
        expect(readNanoviaApi('1')).toBeUndefined();

        globals[NANOVIA_API_GLOBAL] = { ...api, version: 2 };
        expect(adapters.nanovia.present()).toBe(false);
        expect(adapters.nanovia.capabilityIds()).toEqual([]);
    });

    it('registers its capability when the API is already there at start', async () => {
        adapters.nanovia.dispose();
        const api = new FakeNanoviaApi();
        api.nanoviaVersion = '0.3.1';
        globals[NANOVIA_API_GLOBAL] = api;
        adapters = build();
        await adapters.nanovia.ready();
        await stand.caps.refresh();
        expect(adapters.nanovia.present()).toBe(true);
        expect(adapters.nanovia.capabilityIds()).toEqual(['nanovia.present']);
        expect(adapters.nanovia.capabilities()).toEqual(['nanovia.present']);
        expect(stand.caps.has('nanovia.present')).toBe(true);
        expect(adapters.nanovia.version()).toBe('0.3.1');
        expect(adapters.nanovia.features()).toEqual(api.features);
        expect(stand.fetched).toEqual([]);
    });

    it('re-probes on nanovia-api-ready: capability, listeners, caps refresh', async () => {
        let changes = 0;
        adapters.nanovia.onChange(() => changes++);
        expect(stand.caps.probes.has('nanovia.present')).toBe(false);
        publishNanovia(new FakeNanoviaApi());
        await new Promise((resolve) => setTimeout(resolve, 0));
        expect(changes).toBe(1);
        expect(stand.caps.probes.has('nanovia.present')).toBe(true);
        expect(stand.caps.has('nanovia.present')).toBe(true);
        // A second announcement registers nothing twice.
        publishNanovia(new FakeNanoviaApi());
        await new Promise((resolve) => setTimeout(resolve, 0));
        expect(changes).toBe(2);
        expect(adapters.nanovia.capabilityIds()).toEqual(['nanovia.present']);
    });

    it('picks the API up without an event too (read live) and drops it when it goes', async () => {
        globals[NANOVIA_API_GLOBAL] = new FakeNanoviaApi();
        expect(adapters.nanovia.present()).toBe(true);
        await stand.caps.refresh();
        expect(stand.caps.has('nanovia.present')).toBe(true);
        hideNanovia();
        await stand.caps.refresh();
        expect(adapters.nanovia.present()).toBe(false);
        expect(stand.caps.has('nanovia.present')).toBe(false);
    });

    it('stops listening after dispose', async () => {
        let changes = 0;
        adapters.nanovia.onChange(() => changes++);
        adapters.nanovia.dispose();
        window.dispatchEvent(new CustomEvent(NANOVIA_API_READY_EVENT, { detail: { version: 1 } }));
        expect(changes).toBe(0);
    });
});

describe('features', () => {
    it('trusts the member; the list of features is only read, not required', () => {
        const api = new FakeNanoviaApi();
        globals[NANOVIA_API_GLOBAL] = api;
        const nanovia = adapters.nanovia;
        for (const feature of ['connections', 'describeProfile', 'usage', 'account', 'advice', 'panel'] as const) {
            expect(nanovia.has(feature), feature).toBe(true);
        }
        // Listed but without the member.
        delete api.usage;
        expect(nanovia.has('usage')).toBe(false);
        expect(nanovia.usage()).toBeNull();
        // The members without a list entry (Nanovia lists the panel features that run, not its base members) still count.
        api.features = ['connections'];
        expect(nanovia.features()).toEqual(['connections']);
        expect(nanovia.has('describeProfile')).toBe(true);
        expect(nanovia.has('advice')).toBe(true);
        expect(nanovia.has('account')).toBe(true);
        // No list at all, or a list that is not one.
        api.features = [];
        expect(nanovia.has('panel')).toBe(true);
        (api as unknown as Record<string, unknown>).features = 'nope';
        expect(nanovia.features()).toEqual([]);
        expect(nanovia.has('connections')).toBe(true);
        // A member that is not what the contract says is no feature.
        (api as unknown as Record<string, unknown>).account = { snapshot: 'x' };
        expect(nanovia.has('account')).toBe(false);
    });
});

describe('profiles', () => {
    it('describes a Connection Manager profile that is a Nanovia connection, cleaned', () => {
        const api = new FakeNanoviaApi();
        api.profiles.set(
            'p1',
            description('abc123', {
                name: '  Flash   routed ',
                reasoning: { policy: 'fixed', effort: 'low', hideThoughts: true },
                billing: 'subscription',
            }),
        );
        globals[NANOVIA_API_GLOBAL] = api;
        const nanovia = adapters.nanovia;
        expect(nanovia.describeProfile('p1')).toEqual({
            connectionId: 'abc123',
            name: 'Flash routed',
            modelId: 'deepseek/deepseek-v4-flash',
            reasoningPolicy: 'fixed',
            reasoningEffort: 'low',
            billing: 'subscription',
            canDisableReasoning: true,
        });
        expect(nanovia.describesProfile('p1')).toBe(true);
        expect(nanovia.describeProfile('other')).toBeNull();
        expect(nanovia.describesProfile('other')).toBe(false);
        expect(nanovia.describeProfile('')).toBeNull();
    });

    it('survives junk, an unknown policy and a throwing API', () => {
        expect(readNanoviaProfile(null)).toBeNull();
        expect(readNanoviaProfile({ name: 'x' })).toBeNull();
        expect(readNanoviaProfile({ connectionId: 'abc123', reasoning: { policy: 'turbo' }, billing: 'free' })).toEqual(
            {
                connectionId: 'abc123',
                name: 'abc123',
                modelId: '',
                reasoningPolicy: null,
                reasoningEffort: null,
                billing: null,
                canDisableReasoning: null,
            },
        );
        const api = new FakeNanoviaApi();
        globals[NANOVIA_API_GLOBAL] = api;
        api.describeProfile = () => {
            throw new Error('broken');
        };
        expect(adapters.nanovia.describeProfile('p1')).toBeNull();
        api.describeProfile = (() => 'junk') as never;
        expect(adapters.nanovia.describeProfile('p1')).toBeNull();
    });

    it('resolves a custom_url through describeUrl', () => {
        const api = new FakeNanoviaApi();
        api.urls.set(proxyUrl('abc123'), description('abc123'));
        globals[NANOVIA_API_GLOBAL] = api;
        const nanovia = adapters.nanovia;
        expect(nanovia.describeUrl(proxyUrl('abc123'))?.connectionId).toBe('abc123');
        expect(nanovia.describeUrl('https://example.test/v1')).toBeNull();
        expect(nanovia.describeUrl('')).toBeNull();
        expect(api.calls).toEqual([`describeUrl:${proxyUrl('abc123')}`, 'describeUrl:https://example.test/v1']);
    });

    it('without describeUrl finds the one profile that carries the URL', () => {
        const api = new FakeNanoviaApi();
        delete api.describeUrl;
        api.profiles.set('p1', description('abc123'));
        globals[NANOVIA_API_GLOBAL] = api;
        stand.mock.extensionSettings.connectionManager = {
            profiles: [
                { id: 'p1', api: 'custom', 'api-url': proxyUrl('abc123') },
                { id: 'p2', api: 'custom', 'api-url': 'https://example.test/v1' },
                { id: 'p3', api: 'openai', 'api-url': proxyUrl('abc123') },
            ],
        };
        const nanovia = adapters.nanovia;
        expect(nanovia.describeUrl(`${proxyUrl('abc123')}/`)?.connectionId).toBe('abc123');
        expect(nanovia.describeUrl('https://example.test/v1')).toBeNull();
        // Two profiles on one URL (direct mode, the same NanoGPT base): which one is not known from the URL.
        stand.mock.extensionSettings.connectionManager = {
            profiles: [
                { id: 'p1', api: 'custom', 'api-url': 'https://api.nano-gpt.com/api/v1' },
                { id: 'p4', api: 'custom', 'api-url': 'https://api.nano-gpt.com/api/v1' },
            ],
        };
        expect(nanovia.describeUrl('https://api.nano-gpt.com/api/v1')).toBeNull();
    });

    it('lists the connections, cleaned', () => {
        const api = new FakeNanoviaApi();
        api.summaries = [
            {
                id: 'abc123',
                name: 'Flash',
                modelId: 'm',
                mode: 'auto',
                effectiveMode: 'plugin',
                billing: 'paygo',
                profileId: 'p1',
            },
            { id: '', name: 'no id' } as never,
            { id: 'def456', name: '', modelId: 'n', mode: 'bogus', billing: 'x' } as never,
        ];
        globals[NANOVIA_API_GLOBAL] = api;
        expect(adapters.nanovia.connections()).toEqual([
            {
                id: 'abc123',
                name: 'Flash',
                modelId: 'm',
                mode: 'auto',
                effectiveMode: 'plugin',
                billing: 'paygo',
                profileId: 'p1',
            },
            {
                id: 'def456',
                name: 'def456',
                modelId: 'n',
                mode: 'auto',
                effectiveMode: 'plugin',
                billing: 'auto',
                profileId: null,
            },
        ]);
    });
});

describe('the connection of the main chat', () => {
    const live = (settings: Record<string, unknown> | undefined) => {
        stand.setCtx('chatCompletionSettings', settings);
    };

    beforeEach(() => {
        stand.mock.context.mainApi = 'openai';
    });

    it('is the Nanovia connection whose proxy URL the Custom source carries', () => {
        const api = new FakeNanoviaApi();
        api.urls.set(proxyUrl('abc123'), description('abc123'));
        globals[NANOVIA_API_GLOBAL] = api;
        live({ chat_completion_source: 'custom', custom_url: proxyUrl('abc123') });
        expect(adapters.nanovia.mainConnection()?.connectionId).toBe('abc123');
    });

    it('is the selected profile when the connection is direct (NanoGPT base URL)', () => {
        const api = new FakeNanoviaApi();
        api.profiles.set('p9', description('zzz999'));
        globals[NANOVIA_API_GLOBAL] = api;
        const base = 'https://api.nano-gpt.com/api/v1';
        stand.mock.extensionSettings.connectionManager = {
            selectedProfile: 'p9',
            profiles: [{ id: 'p9', api: 'custom', 'api-url': base }],
        };
        live({ chat_completion_source: 'custom', custom_url: base });
        expect(adapters.nanovia.mainConnection()?.connectionId).toBe('zzz999');
        // The selected profile is another one than the live URL: not ours to claim.
        live({ chat_completion_source: 'custom', custom_url: 'https://other.test/v1' });
        expect(adapters.nanovia.mainConnection()).toBeNull();
    });

    it('is nothing for other sources, a missing URL or Text Completion', () => {
        const api = new FakeNanoviaApi();
        api.urls.set(proxyUrl('abc123'), description('abc123'));
        globals[NANOVIA_API_GLOBAL] = api;
        live({ chat_completion_source: 'openrouter', custom_url: proxyUrl('abc123') });
        expect(adapters.nanovia.mainConnection()).toBeNull();
        live({ chat_completion_source: 'custom', custom_url: '' });
        expect(adapters.nanovia.mainConnection()).toBeNull();
        live(undefined);
        expect(adapters.nanovia.mainConnection()).toBeNull();
        live({ chat_completion_source: 'custom', custom_url: proxyUrl('abc123') });
        stand.mock.context.mainApi = 'textgenerationwebui';
        expect(adapters.nanovia.mainConnection()).toBeNull();
    });
});

describe('usage, account, advice, panel', () => {
    it("reads today's totals, whole and non-negative", () => {
        const api = new FakeNanoviaApi();
        api.totals = {
            requests: 12.7,
            costUsd: 0.25,
            equivalentUsd: 1.5,
            promptTokens: 1000,
            completionTokens: 200,
            cachedTokens: 10,
        };
        globals[NANOVIA_API_GLOBAL] = api;
        expect(adapters.nanovia.usage()).toEqual({
            requests: 12,
            costUsd: 0.25,
            equivalentUsd: 1.5,
            promptTokens: 1000,
            completionTokens: 200,
            cachedTokens: 10,
        });
        expect(readNanoviaUsage({ requests: -1, costUsd: Number.NaN, equivalentUsd: 'x' })).toEqual({
            requests: 0,
            costUsd: 0,
            equivalentUsd: 0,
            promptTokens: 0,
            completionTokens: 0,
            cachedTokens: 0,
        });
        expect(readNanoviaUsage(null)).toBeNull();
        api.usage = {
            today: () => {
                throw new Error('broken');
            },
            recent: () => [],
            onRecord: () => () => {},
        };
        expect(adapters.nanovia.usage()).toBeNull();
    });

    it('reads the account snapshot and refreshes it', async () => {
        const api = new FakeNanoviaApi();
        api.brief = { usdBalance: '12.40', subscription: { dailyUsed: 0.4, weeklyUsed: 1.7 }, fetchedAt: 5 };
        api.refreshed = { usdBalance: '11.00', subscription: null, fetchedAt: 9 };
        globals[NANOVIA_API_GLOBAL] = api;
        expect(adapters.nanovia.account()).toEqual({
            usdBalance: '12.40',
            subscription: { dailyUsed: 0.4, weeklyUsed: 1 },
            fetchedAt: 5,
        });
        expect(await adapters.nanovia.refreshAccount()).toEqual({
            usdBalance: '11.00',
            subscription: null,
            fetchedAt: 9,
        });
        expect(readNanoviaAccount({ usdBalance: 3, subscription: { dailyUsed: 'x' }, fetchedAt: -2 })).toEqual({
            usdBalance: '3',
            subscription: { dailyUsed: null, weeklyUsed: null },
            fetchedAt: 0,
        });
        expect(readNanoviaAccount([])).toBeNull();
        api.account = {
            snapshot: () => null,
            refresh: async () => {
                throw new Error('offline');
            },
        };
        expect(adapters.nanovia.account()).toBeNull();
        expect(await adapters.nanovia.refreshAccount()).toBeNull();
    });

    it('reads the advice for a background profile and drops codes it does not know', () => {
        const api = new FakeNanoviaApi();
        api.adviceByProfile.set('p1', {
            ok: false,
            issues: [
                { code: 'reasoning.alwaysOn', severity: 'warn', params: { model: 'z-ai/glm-5.3', n: 2, flag: true } },
                { code: 'model.unknown', severity: 'info' },
                { code: 'brand.new.code', severity: 'warn' } as never,
                { code: 'billing.bypassesSubscription', severity: 'loud' } as never,
            ],
            suggestedModels: ['a/b', ' a/b ', '', 'c/d'],
        });
        globals[NANOVIA_API_GLOBAL] = api;
        expect(adapters.nanovia.advice('p1')).toEqual({
            ok: false,
            issues: [
                { code: 'reasoning.alwaysOn', severity: 'warn', params: { model: 'z-ai/glm-5.3', n: 2, flag: 'true' } },
                { code: 'model.unknown', severity: 'info', params: {} },
                { code: 'billing.bypassesSubscription', severity: 'info', params: {} },
            ],
            suggestedModels: ['a/b', 'c/d'],
        });
        expect(adapters.nanovia.advice('other')).toBeNull();
        expect(readNanoviaAdvice('x')).toBeNull();
        expect(readNanoviaAdvice({})).toEqual({ ok: false, issues: [], suggestedModels: [] });
        delete api.advice;
        expect(adapters.nanovia.advice('p1')).toBeNull();
    });

    it('opens the panel when it can', () => {
        const api = new FakeNanoviaApi();
        globals[NANOVIA_API_GLOBAL] = api;
        expect(adapters.nanovia.canOpenPanel()).toBe(true);
        expect(adapters.nanovia.openPanel('account')).toBe(true);
        expect(adapters.nanovia.openPanel()).toBe(true);
        expect(api.panelCalls).toEqual(['account', undefined]);
        api.openPanel = () => {
            throw new Error('no panel');
        };
        expect(adapters.nanovia.openPanel()).toBe(false);
        delete api.openPanel;
        expect(adapters.nanovia.canOpenPanel()).toBe(false);
        expect(adapters.nanovia.openPanel()).toBe(false);
    });
});

describe('usage records', () => {
    it('follows usage.onRecord of the current API, a new API object and stops when nobody listens', () => {
        let heard = 0;
        const first = new FakeNanoviaApi();
        globals[NANOVIA_API_GLOBAL] = first;
        const off = adapters.nanovia.onUsage(() => heard++);
        first.record();
        expect(heard).toBe(1);
        const second = new FakeNanoviaApi();
        publishNanovia(second);
        expect(first.recordListeners.size).toBe(0);
        second.record();
        expect(heard).toBe(2);
        off();
        expect(second.recordListeners.size).toBe(0);
        second.record();
        expect(heard).toBe(2);
    });

    it('a throwing listener does not stop the others', () => {
        const api = new FakeNanoviaApi();
        globals[NANOVIA_API_GLOBAL] = api;
        let heard = 0;
        adapters.nanovia.onUsage(() => {
            throw new Error('bad listener');
        });
        adapters.nanovia.onUsage(() => heard++);
        api.record();
        expect(heard).toBe(1);
    });
});
