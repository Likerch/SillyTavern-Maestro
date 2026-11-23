// The part of Nanovia's public API that Maestro reads, copied from SillyTavern-Nanovia src/shared/contracts.ts
// (`NanoviaApi` and the shapes it returns) and src/shared/constants.ts (the two global names). Nanovia makes NanoGPT an
// OpenRouter-like provider: its connections appear as ordinary Connection Manager profiles (api 'custom', api-url
// `http://127.0.0.1:<port>/c/<connectionId>/v1`). Change it in Nanovia first; names carry a `Nanovia` prefix here so they
// do not collide with the other neighbours' types. Types only, plus the global names; self-contained (docs/integration-nanovia.md).

/** Global of the public API; `version` stays 1, members are only ever added. */
export const NANOVIA_API_GLOBAL = 'NANOVIA_API';
/** Dispatched on `window` (CustomEvent, detail `{ version: 1 }`) once the API object is installed. */
export const NANOVIA_API_READY_EVENT = 'nanovia-api-ready';
/** The API version this adapter speaks; within a version Nanovia only adds members. */
export const NANOVIA_API_VERSION = 1;

export type NanoviaConnectionMode = 'auto' | 'plugin' | 'direct';
/** auto: any setting is allowed; subscription: settings that bypass the subscription are stripped; paygo: always pay-as-you-go. */
export type NanoviaBillingMode = 'auto' | 'subscription' | 'paygo';
export type NanoviaReasoningEffort = 'none' | 'minimal' | 'low' | 'medium' | 'high' | 'xhigh' | 'max';
/** follow: the effort the request carried; fixed: always `effort`; off: no reasoning when the model allows; default: nothing sent. */
export type NanoviaReasoningPolicy = 'follow' | 'fixed' | 'off' | 'default';

export interface NanoviaReasoningConfig {
    policy: NanoviaReasoningPolicy;
    effort: NanoviaReasoningEffort | null;
    hideThoughts: boolean;
}

export interface NanoviaConnectionSummary {
    id: string;
    name: string;
    modelId: string;
    mode: NanoviaConnectionMode;
    effectiveMode: 'plugin' | 'direct';
    billing: NanoviaBillingMode;
    /** Id of the Connection Manager profile that belongs to this connection, when it exists. */
    profileId: string | null;
}

export interface NanoviaProfileDescription {
    connectionId: string;
    name: string;
    modelId: string;
    reasoning: NanoviaReasoningConfig;
    billing: NanoviaBillingMode;
    capabilities: {
        reasoning: boolean;
        reasoningEfforts: string[];
        /** false for models that always reason (GLM 5.3, Kimi, Gemini 4 …). */
        canDisableReasoning: boolean;
        structuredOutput: boolean;
        toolCalling: boolean;
        vision: boolean;
    } | null;
}

export interface NanoviaUsageRecord {
    at: number;
    connectionId: string | null;
    requestId: string | null;
    model: string;
    billing: 'subscription' | 'paygo' | 'unknown';
    /** Real money; 0 when the subscription covered the request; null when unknown. */
    costUsd: number | null;
    /** What the request would cost at pay-as-you-go prices; never counted toward caps. */
    equivalentUsd: number | null;
    promptTokens: number | null;
    completionTokens: number | null;
    cachedTokens: number | null;
    reasoningTokens: number | null;
    latencyMs: number;
    status: number;
    stream: boolean;
    consumer: 'main' | 'background' | 'unknown';
    error: string | null;
}

/** Totals of the usage log over a period; real money and the pay-as-you-go equivalent are kept apart. */
export interface NanoviaUsageTotals {
    requests: number;
    /** Real money: 0 for requests the subscription covered. This is what caps and meters count. */
    costUsd: number;
    /** What the same requests would cost at pay-as-you-go prices. Informational, never counted toward caps. */
    equivalentUsd: number;
    promptTokens: number;
    completionTokens: number;
    cachedTokens: number;
}

/** A short account snapshot for cards and meters. */
export interface NanoviaAccountBrief {
    usdBalance: string | null;
    /** Share of the subscription quota used, 0..1, per window; null when there is no subscription or no data. */
    subscription: { dailyUsed: number | null; weeklyUsed: number | null } | null;
    fetchedAt: number;
}

/** One finding of a check; `code` + `params` are turned into text by the consumer's own i18n. */
export interface NanoviaAdviceIssue {
    code:
        | 'reasoning.alwaysOn'
        | 'reasoning.policyOn'
        | 'billing.bypassesSubscription'
        | 'memory.overlapsQvink'
        | 'route.pluginDown'
        | 'model.unknown';
    severity: 'info' | 'warn';
    params?: Record<string, string | number | boolean>;
}

/** Advice for using a profile as a background profile (extraction, summaries, JSON tasks). */
export interface NanoviaBackgroundAdvice {
    ok: boolean;
    issues: NanoviaAdviceIssue[];
    /** Catalog ids that reason optionally and support structured output: good for background work. */
    suggestedModels: string[];
}

/**
 * `globalThis.NANOVIA_API`. Members are only ever added; consumers feature-detect through `features` (strings:
 * 'connections', 'describeProfile', 'usage', 'account', 'advice', 'panel') or the member itself.
 */
export interface NanoviaApi {
    version: 1;
    nanoviaVersion: string;
    features: string[];
    connections(): NanoviaConnectionSummary[];
    /** null when the profile is not a Nanovia connection. */
    describeProfile(profileId: string): NanoviaProfileDescription | null;
    /** Same for a Chat Completion `custom_url` (what ST's live connection carries): the proxy URL of a connection resolves. */
    describeUrl?(apiUrl: string): NanoviaProfileDescription | null;
    /** feature 'usage': what the proxy or the browser hook has seen; sync reads from an in-memory window. */
    usage?: {
        today(): NanoviaUsageTotals;
        recent(limit?: number): NanoviaUsageRecord[];
        onRecord(listener: (record: NanoviaUsageRecord) => void): () => void;
    };
    /** feature 'account': the last known balance and subscription state, refreshed by the panel. */
    account?: {
        snapshot(): NanoviaAccountBrief | null;
        refresh(): Promise<NanoviaAccountBrief | null>;
    };
    /** feature 'advice': null when the profile is not a Nanovia connection. */
    advice?: {
        backgroundProfile(profileId: string): NanoviaBackgroundAdvice | null;
    };
    /** feature 'panel': opens the Nanovia panel (optionally at a tab id such as 'connections', 'catalog', 'account'). */
    openPanel?(tab?: string): void;
}
