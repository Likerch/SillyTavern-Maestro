// Nanovia (SillyTavern-Nanovia; Maestro docs/integration-nanovia.md): NanoGPT as an OpenRouter-like provider. Its
// connections appear as ordinary Connection Manager profiles (api 'custom', api-url `http://127.0.0.1:<port>/c/<id>/v1`),
// so Maestro's background tasks, Qvink and the main chat reach them like any profile. Nanovia publishes
// `globalThis.NANOVIA_API` version 1 (contract: ./apis.ts, copied from Nanovia) once its extension is ready and announces
// it with the window event `nanovia-api-ready` (it may load after Maestro).
//
// The bridge is optional and costs nothing without Nanovia: no manifest lookup, no capability, no listener work beyond one
// window event listener. Everything is read live and every member is checked before use (Nanovia only ever adds members:
// `features` says what this build offers, the member itself is the final word). Cleaning is strict, answers that do not look
// right become "nothing" — never an exception and never a made-up value.
//
// Capability (registered the first time the API is seen, so a stack without Nanovia shows no «Nanovia» lamp):
// - `nanovia.present`  NANOVIA_API version 1 is published.
//
// Maestro pulls from it: the reasoning of background tasks (a profile Nanovia describes gets effort 'none' like an
// OpenRouter one: `describesProfile`, `describeUrl`), the pay-as-you-go equivalent of the spend (`usage`), the Pult card
// (`account`, `mainConnection`, `openPanel`) and the medic's advice for background profiles (`advice`).
import { NANOVIA_BILLING_MODES, NANOVIA_REASONING_POLICIES, isAdviceCode } from '../../domain/nanovia';
import type { NanoviaAdvice, NanoviaIssue, NanoviaProfileFacts } from '../../domain/nanovia';
import type { Unsubscribe } from '../../shared/contracts';
import { NeighbourBase, extras, isDict } from '../base';
import type { AdapterDeps, Dict } from '../base';
import { NANOVIA_API_GLOBAL, NANOVIA_API_READY_EVENT, NANOVIA_API_VERSION } from './apis';
import type {
    NanoviaAccountBrief,
    NanoviaApi,
    NanoviaConnectionMode,
    NanoviaConnectionSummary,
    NanoviaUsageTotals,
} from './apis';

export * from './apis';

/** Features of the API ('features' strings) and the member each one stands for. */
export type NanoviaFeature = 'connections' | 'describeProfile' | 'usage' | 'account' | 'advice' | 'panel';

const MAX_TEXT = 200;
const MAX_SUGGESTED = 8;
const MAX_CONNECTIONS = 100;

/** The published API when it is version 1; undefined otherwise. Members are checked where they are used. */
export function readNanoviaApi(value: unknown): NanoviaApi | undefined {
    return isDict(value) && value.version === NANOVIA_API_VERSION ? (value as unknown as NanoviaApi) : undefined;
}

function cleanText(value: unknown): string {
    return typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().slice(0, MAX_TEXT) : '';
}

function nonNegative(value: unknown): number {
    return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : 0;
}

/** A share 0..1 (clamped); null for anything else. */
function share(value: unknown): number | null {
    return typeof value === 'number' && Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : null;
}

/** A description of a Connection Manager profile as Maestro keeps it; null for junk or a missing connection id. */
export function readNanoviaProfile(value: unknown): NanoviaProfileFacts | null {
    if (!isDict(value)) return null;
    const connectionId = cleanText(value.connectionId);
    if (!connectionId) return null;
    const reasoning = isDict(value.reasoning) ? value.reasoning : {};
    const capabilities = isDict(value.capabilities) ? value.capabilities : null;
    return {
        connectionId,
        name: cleanText(value.name) || connectionId,
        modelId: cleanText(value.modelId),
        reasoningPolicy: NANOVIA_REASONING_POLICIES.find((policy) => policy === reasoning.policy) ?? null,
        reasoningEffort: cleanText(reasoning.effort) || null,
        billing: NANOVIA_BILLING_MODES.find((mode) => mode === value.billing) ?? null,
        canDisableReasoning:
            capabilities && typeof capabilities.canDisableReasoning === 'boolean'
                ? capabilities.canDisableReasoning
                : null,
    };
}

/** Totals of the usage log: counts and money made whole and non-negative; null for junk. */
export function readNanoviaUsage(value: unknown): NanoviaUsageTotals | null {
    if (!isDict(value)) return null;
    return {
        requests: Math.floor(nonNegative(value.requests)),
        costUsd: nonNegative(value.costUsd),
        equivalentUsd: nonNegative(value.equivalentUsd),
        promptTokens: Math.floor(nonNegative(value.promptTokens)),
        completionTokens: Math.floor(nonNegative(value.completionTokens)),
        cachedTokens: Math.floor(nonNegative(value.cachedTokens)),
    };
}

/** The account snapshot: shares clamped to 0..1, a balance as text; null for junk. */
export function readNanoviaAccount(value: unknown): NanoviaAccountBrief | null {
    if (!isDict(value)) return null;
    const balance = typeof value.usdBalance === 'number' ? String(value.usdBalance) : cleanText(value.usdBalance);
    const subscription = isDict(value.subscription)
        ? { dailyUsed: share(value.subscription.dailyUsed), weeklyUsed: share(value.subscription.weeklyUsed) }
        : null;
    return {
        usdBalance: balance || null,
        subscription,
        fetchedAt: nonNegative(value.fetchedAt),
    };
}

function issueParams(value: unknown): Record<string, string | number> {
    const params: Record<string, string | number> = {};
    if (!isDict(value)) return params;
    for (const [key, item] of Object.entries(value)) {
        if (typeof item === 'number' && Number.isFinite(item)) params[key] = item;
        else if (typeof item === 'string') params[key] = cleanText(item);
        else if (typeof item === 'boolean') params[key] = String(item);
    }
    return params;
}

/** Advice for a background profile: issues of the codes Maestro knows, the models cleaned and unique; null for junk. */
export function readNanoviaAdvice(value: unknown): NanoviaAdvice | null {
    if (!isDict(value)) return null;
    const issues: NanoviaIssue[] = [];
    for (const raw of Array.isArray(value.issues) ? value.issues : []) {
        if (!isDict(raw) || !isAdviceCode(raw.code)) continue;
        issues.push({
            code: raw.code,
            severity: raw.severity === 'warn' ? 'warn' : 'info',
            params: issueParams(raw.params),
        });
    }
    const suggestedModels: string[] = [];
    for (const raw of Array.isArray(value.suggestedModels) ? value.suggestedModels : []) {
        const id = cleanText(raw);
        if (id && !suggestedModels.includes(id)) suggestedModels.push(id);
    }
    return { ok: value.ok === true, issues, suggestedModels: suggestedModels.slice(0, MAX_SUGGESTED) };
}

const MODES: readonly NanoviaConnectionMode[] = ['auto', 'plugin', 'direct'];

function readConnections(value: unknown): NanoviaConnectionSummary[] {
    if (!Array.isArray(value)) return [];
    const out: NanoviaConnectionSummary[] = [];
    for (const raw of value.slice(0, MAX_CONNECTIONS)) {
        if (!isDict(raw)) continue;
        const id = cleanText(raw.id);
        if (!id) continue;
        const mode = MODES.find((item) => item === raw.mode) ?? 'auto';
        out.push({
            id,
            name: cleanText(raw.name) || id,
            modelId: cleanText(raw.modelId),
            mode,
            effectiveMode:
                raw.effectiveMode === 'direct' || (raw.effectiveMode !== 'plugin' && mode === 'direct')
                    ? 'direct'
                    : 'plugin',
            billing: NANOVIA_BILLING_MODES.find((item) => item === raw.billing) ?? 'auto',
            profileId: cleanText(raw.profileId) || null,
        });
    }
    return out;
}

/** Compares two api-urls the way a person would: no trailing slashes, case of the host ignored. */
function sameUrl(a: string, b: string): boolean {
    const strip = (url: string) => url.trim().replace(/\/+$/, '').toLowerCase();
    return strip(a) !== '' && strip(a) === strip(b);
}

export class NanoviaAdapter extends NeighbourBase<'nanovia'> {
    readonly id = 'nanovia' as const;
    private registered = false;
    private readonly changeListeners = new Set<() => void>();
    private readonly usageListeners = new Set<() => void>();
    /** The API object whose `usage.onRecord` we follow, and the unsubscription. */
    private followed: { api: NanoviaApi; off: (() => void) | null } | null = null;
    private readyOff: (() => void) | null = null;

    constructor(deps: AdapterDeps) {
        super(deps);
        this.listenForReady();
        this.adopt(this.api());
    }

    present(): boolean {
        return this.api() !== undefined;
    }

    protected async connect(): Promise<boolean> {
        // Nothing to locate: the API object is the only sign of Nanovia (a disabled extension never publishes it).
        this.api();
        return true;
    }

    /** Registers the capability the first time the API is seen (a stack without Nanovia has no trace of it). */
    private adopt(api: NanoviaApi | undefined): void {
        if (!api || this.registered) return;
        this.registered = true;
        this.capability('nanovia.present', () => this.api() !== undefined);
    }

    /** Nanovia may load after Maestro: its ready event registers the capability, refreshes them and tells the views. */
    private listenForReady(): void {
        const target = typeof window !== 'undefined' ? window : null;
        if (!target?.addEventListener) return;
        const onReady = () => {
            this.adopt(this.api());
            this.followUsage();
            void this.host.caps.refresh().catch((error: unknown) => this.log.debug('caps refresh failed', error));
            for (const listener of [...this.changeListeners]) this.safe('onChange listener', listener, undefined);
        };
        target.addEventListener(NANOVIA_API_READY_EVENT, onReady);
        this.readyOff = () => target.removeEventListener(NANOVIA_API_READY_EVENT, onReady);
    }

    /** Stops listening (Maestro stops). */
    dispose(): void {
        this.readyOff?.();
        this.readyOff = null;
        this.unfollow();
        this.changeListeners.clear();
        this.usageListeners.clear();
    }

    /** Nanovia's API, read live (it appears when Nanovia starts). */
    api(): NanoviaApi | undefined {
        const api = readNanoviaApi((globalThis as Record<string, unknown>)[NANOVIA_API_GLOBAL]);
        if (api && !this.registered) this.adopt(api);
        return api;
    }

    /** The version Nanovia reports. */
    override version(): string | undefined {
        const version = this.api()?.nanoviaVersion;
        return typeof version === 'string' && version ? version : undefined;
    }

    /** The `features` Nanovia lists (strings only); [] for an API without the list. */
    features(): string[] {
        const list = this.api()?.features;
        return Array.isArray(list) ? list.filter((item): item is string => typeof item === 'string') : [];
    }

    /**
     * The feature is there: its member is. The contract allows detecting through `features` or through the member, and the
     * member is the safer proof: Nanovia builds `features` from the panel features that are running, which does not name
     * base members such as `describeProfile` (checked against SillyTavern-Nanovia src/app/api.ts); `features()` still
     * tells what Nanovia lists. A member that is there but has nothing behind it answers null / empty, never an error.
     */
    has(feature: NanoviaFeature): boolean {
        const api = this.api();
        if (!api) return false;
        const member: Record<NanoviaFeature, boolean> = {
            connections: typeof api.connections === 'function',
            describeProfile: typeof api.describeProfile === 'function',
            usage: isDict(api.usage) && typeof api.usage.today === 'function',
            account: isDict(api.account) && typeof api.account.snapshot === 'function',
            advice: isDict(api.advice) && typeof api.advice.backgroundProfile === 'function',
            panel: typeof api.openPanel === 'function',
        };
        return member[feature];
    }

    private safe<T>(what: string, run: () => T, fallback: T): T {
        try {
            return run();
        } catch (error) {
            this.log.debug(`NANOVIA_API.${what} failed`, error);
            return fallback;
        }
    }

    /* ---------------------------------------------------------------- profiles */

    /** The Nanovia connection behind a Connection Manager profile; null when the profile is not one (or without Nanovia). */
    describeProfile(profileId: string): NanoviaProfileFacts | null {
        if (typeof profileId !== 'string' || !profileId) return null;
        const api = this.api();
        if (!api || !this.has('describeProfile')) return null;
        return this.safe('describeProfile', () => readNanoviaProfile(api.describeProfile(profileId)), null);
    }

    /** Cheap yes/no for the hot path of the LLM client. */
    describesProfile(profileId: string): boolean {
        return this.describeProfile(profileId) !== null;
    }

    /**
     * The Nanovia connection behind a Chat Completion `custom_url` (what the live connection carries). Without
     * `describeUrl` in Nanovia: the one Connection Manager profile whose api-url is this URL, if it is a Nanovia profile.
     */
    describeUrl(apiUrl: string): NanoviaProfileFacts | null {
        if (typeof apiUrl !== 'string' || !apiUrl.trim()) return null;
        const api = this.api();
        if (!api) return null;
        if (typeof api.describeUrl === 'function') {
            const describe = api.describeUrl.bind(api);
            return this.safe('describeUrl', () => readNanoviaProfile(describe(apiUrl)), null);
        }
        const ids = this.profilesWithUrl(apiUrl);
        const only = ids.length === 1 ? ids[0] : undefined;
        return only ? this.describeProfile(only) : null;
    }

    private profileList(): Dict[] {
        const manager = this.host.ctx().extensionSettings.connectionManager;
        return isDict(manager) && Array.isArray(manager.profiles) ? manager.profiles.filter(isDict) : [];
    }

    private profilesWithUrl(apiUrl: string): string[] {
        const ids: string[] = [];
        for (const profile of this.profileList()) {
            const url = profile['api-url'];
            if (
                profile.api === 'custom' &&
                typeof url === 'string' &&
                typeof profile.id === 'string' &&
                sameUrl(url, apiUrl)
            ) {
                ids.push(profile.id);
            }
        }
        return ids;
    }

    /**
     * The Nanovia connection the main chat talks through, when it does: Chat Completion on the Custom source whose
     * `custom_url` is a Nanovia proxy URL, or (a connection in direct mode, whose URL is NanoGPT's own) the selected
     * Connection Manager profile that carries that URL and is a Nanovia profile.
     */
    mainConnection(): NanoviaProfileFacts | null {
        if (!this.present()) return null;
        return this.safe(
            'mainConnection',
            () => {
                if (!this.host.isChatCompletion()) return null;
                const settings = extras(this.host).chatCompletionSettings;
                if (!isDict(settings) || settings.chat_completion_source !== 'custom') return null;
                const url = typeof settings.custom_url === 'string' ? settings.custom_url : '';
                if (!url.trim()) return null;
                const byUrl = this.describeUrl(url);
                if (byUrl) return byUrl;
                const manager = this.host.ctx().extensionSettings.connectionManager;
                const selected =
                    isDict(manager) && typeof manager.selectedProfile === 'string' ? manager.selectedProfile : '';
                if (!selected) return null;
                const profile = this.profileList().find((item) => item.id === selected);
                const profileUrl = profile?.['api-url'];
                return profile?.api === 'custom' && typeof profileUrl === 'string' && sameUrl(profileUrl, url)
                    ? this.describeProfile(selected)
                    : null;
            },
            null,
        );
    }

    /** Nanovia's connections (feature 'connections'); [] without it. */
    connections(): NanoviaConnectionSummary[] {
        const api = this.api();
        if (!api || !this.has('connections')) return [];
        return this.safe('connections', () => readConnections(api.connections()), []);
    }

    /* ---------------------------------------------------------------- usage, account, advice, panel */

    /** What Nanovia's proxy saw today (feature 'usage'); null without it. The `equivalentUsd` is informational only. */
    usage(): NanoviaUsageTotals | null {
        const api = this.api();
        if (!api?.usage || !this.has('usage')) return null;
        const usage = api.usage;
        return this.safe('usage.today', () => readNanoviaUsage(usage.today()), null);
    }

    /** The last known balance and subscription state (feature 'account'); null without it or before the first fetch. */
    account(): NanoviaAccountBrief | null {
        const api = this.api();
        if (!api?.account || !this.has('account')) return null;
        const account = api.account;
        return this.safe('account.snapshot', () => readNanoviaAccount(account.snapshot()), null);
    }

    /** Asks Nanovia to fetch the account again; never throws (null on a failure or without the feature). */
    async refreshAccount(): Promise<NanoviaAccountBrief | null> {
        const api = this.api();
        if (!api?.account || !this.has('account') || typeof api.account.refresh !== 'function') return null;
        try {
            return readNanoviaAccount(await api.account.refresh());
        } catch (error) {
            this.log.debug('NANOVIA_API.account.refresh failed', error);
            return null;
        }
    }

    /** Nanovia's advice for using the profile in the background (feature 'advice'); null for a profile that is not one. */
    advice(profileId: string): NanoviaAdvice | null {
        if (typeof profileId !== 'string' || !profileId) return null;
        const api = this.api();
        if (!api?.advice || !this.has('advice')) return null;
        const advice = api.advice;
        return this.safe(
            'advice.backgroundProfile',
            () => readNanoviaAdvice(advice.backgroundProfile(profileId)),
            null,
        );
    }

    canOpenPanel(): boolean {
        return this.has('panel');
    }

    /** Opens Nanovia's panel (feature 'panel'); false when it cannot. */
    openPanel(tab?: string): boolean {
        const api = this.api();
        if (!api || !this.has('panel') || typeof api.openPanel !== 'function') return false;
        const open = api.openPanel.bind(api);
        return this.safe(
            'openPanel',
            () => {
                open(tab);
                return true;
            },
            false,
        );
    }

    /* ---------------------------------------------------------------- listeners */

    /** The API (re)appeared: Nanovia loaded after Maestro. */
    onChange(listener: () => void): Unsubscribe {
        this.changeListeners.add(listener);
        return () => {
            this.changeListeners.delete(listener);
        };
    }

    /** A request was recorded in Nanovia's usage log (feature 'usage'); follows a new API object by itself. */
    onUsage(listener: () => void): Unsubscribe {
        this.usageListeners.add(listener);
        this.followUsage();
        return () => {
            this.usageListeners.delete(listener);
            if (!this.usageListeners.size) this.unfollow();
        };
    }

    private followUsage(): void {
        if (!this.usageListeners.size) return;
        const api = this.api();
        if (this.followed?.api === api) return;
        this.unfollow();
        if (!api || !this.has('usage') || typeof api.usage?.onRecord !== 'function') return;
        const usage = api.usage;
        const off = this.safe(
            'usage.onRecord',
            () =>
                usage.onRecord(() => {
                    for (const listener of [...this.usageListeners]) this.safe('onUsage listener', listener, undefined);
                }),
            null,
        );
        this.followed = { api, off: typeof off === 'function' ? off : null };
    }

    private unfollow(): void {
        const followed = this.followed;
        this.followed = null;
        if (followed?.off) this.safe('usage.onRecord (off)', followed.off, undefined);
    }
}
