// Nanovia for tests (release 1.35): a NANOVIA_API v1 double with settable answers, and the real Nanovia adapter installed
// into a test App reading it from the global (as Maestro does in SillyTavern). Members are own properties, so
// `delete api.usage` gives a Nanovia without that feature; `features` can be shortened the same way.
import { ExtensionLocator, NANOVIA_API_GLOBAL, NANOVIA_API_READY_EVENT, NanoviaAdapter } from '../../src/adapters';
import type {
    NanoviaAccountBrief,
    NanoviaApi,
    NanoviaBackgroundAdvice,
    NanoviaConnectionSummary,
    NanoviaProfileDescription,
    NanoviaUsageRecord,
    NanoviaUsageTotals,
} from '../../src/adapters';
import type { App } from '../../src/shared/contracts';
import { quietLog } from './dramatis';

const globals = globalThis as unknown as Record<string, unknown>;

/** The proxy URL of a connection: what the Connection Manager profile (and ST's live connection) carries. */
export const proxyUrl = (connectionId: string): string => `http://127.0.0.1:8787/c/${connectionId}/v1`;

export function description(
    connectionId: string,
    overrides: Partial<Omit<NanoviaProfileDescription, 'connectionId'>> = {},
): NanoviaProfileDescription {
    return {
        connectionId,
        name: `Connection ${connectionId}`,
        modelId: 'deepseek/deepseek-v4-flash',
        reasoning: { policy: 'follow', effort: null, hideThoughts: false },
        billing: 'auto',
        capabilities: {
            reasoning: true,
            reasoningEfforts: ['none', 'low', 'high'],
            canDisableReasoning: true,
            structuredOutput: true,
            toolCalling: true,
            vision: false,
        },
        ...overrides,
    };
}

export class FakeNanoviaApi implements NanoviaApi {
    readonly version = 1 as const;
    nanoviaVersion = '0.1.0';
    features: string[] = ['connections', 'describeProfile', 'usage', 'account', 'advice', 'panel'];
    /** Connection Manager profile id → what describeProfile answers (absent: null, not a Nanovia profile). */
    profiles = new Map<string, NanoviaProfileDescription>();
    /** `custom_url` → what describeUrl answers. */
    urls = new Map<string, NanoviaProfileDescription>();
    summaries: NanoviaConnectionSummary[] = [];
    totals: NanoviaUsageTotals = {
        requests: 0,
        costUsd: 0,
        equivalentUsd: 0,
        promptTokens: 0,
        completionTokens: 0,
        cachedTokens: 0,
    };
    brief: NanoviaAccountBrief | null = null;
    refreshed: NanoviaAccountBrief | null = null;
    adviceByProfile = new Map<string, NanoviaBackgroundAdvice>();
    readonly panelCalls: (string | undefined)[] = [];
    readonly calls: string[] = [];
    readonly recordListeners = new Set<(record: NanoviaUsageRecord) => void>();

    connections(): NanoviaConnectionSummary[] {
        this.calls.push('connections');
        return this.summaries.map((item) => ({ ...item }));
    }

    describeProfile(profileId: string): NanoviaProfileDescription | null {
        this.calls.push(`describeProfile:${profileId}`);
        return this.profiles.get(profileId) ?? null;
    }

    describeUrl?: (apiUrl: string) => NanoviaProfileDescription | null = (apiUrl) => {
        this.calls.push(`describeUrl:${apiUrl}`);
        return this.urls.get(apiUrl) ?? null;
    };

    usage?: NanoviaApi['usage'] = {
        today: () => {
            this.calls.push('usage.today');
            return { ...this.totals };
        },
        recent: () => [],
        onRecord: (listener) => {
            this.recordListeners.add(listener);
            return () => this.recordListeners.delete(listener);
        },
    };

    account?: NanoviaApi['account'] = {
        snapshot: () => (this.brief ? { ...this.brief } : null),
        refresh: async () => {
            this.calls.push('account.refresh');
            if (this.refreshed) this.brief = this.refreshed;
            return this.brief;
        },
    };

    advice?: NanoviaApi['advice'] = {
        backgroundProfile: (profileId) => {
            this.calls.push(`advice:${profileId}`);
            return this.adviceByProfile.get(profileId) ?? null;
        },
    };

    openPanel?: (tab?: string) => void = (tab) => {
        this.panelCalls.push(tab);
    };

    /** Nanovia records a request: the followers of usage.onRecord hear it. */
    record(): void {
        const record = { at: 1, model: 'm', costUsd: 0 } as unknown as NanoviaUsageRecord;
        for (const listener of [...this.recordListeners]) listener(record);
    }
}

export interface InstalledNanovia {
    adapter: NanoviaAdapter;
    api: FakeNanoviaApi;
    remove(): void;
}

/** Publishes the double as NANOVIA_API (unless `publish` is false) and gives the App a real Nanovia adapter over it. */
export function installNanovia(
    app: Pick<App, 'host' | 'adapters'>,
    api = new FakeNanoviaApi(),
    options: { publish?: boolean } = {},
): InstalledNanovia {
    if (options.publish !== false) globals[NANOVIA_API_GLOBAL] = api;
    const adapter = new NanoviaAdapter({
        host: app.host,
        log: quietLog,
        locator: new ExtensionLocator(app.host, quietLog, async () => new Response('{}', { status: 404 })),
        importModule: async () => ({}),
    });
    const holder = app as unknown as { adapters?: Record<string, unknown> };
    holder.adapters ??= {};
    holder.adapters.nanovia = adapter;
    return {
        adapter,
        api,
        remove() {
            if (globals[NANOVIA_API_GLOBAL] === api) delete globals[NANOVIA_API_GLOBAL];
            adapter.dispose();
            delete holder.adapters?.nanovia;
        },
    };
}

/** What Nanovia does once it has installed its API: the global and the ready event. */
export function publishNanovia(api: FakeNanoviaApi): void {
    globals[NANOVIA_API_GLOBAL] = api;
    window.dispatchEvent(new CustomEvent(NANOVIA_API_READY_EVENT, { detail: { version: 1 } }));
}

/** Takes NANOVIA_API off the page (Nanovia not loaded). */
export function hideNanovia(): void {
    delete globals[NANOVIA_API_GLOBAL];
}
