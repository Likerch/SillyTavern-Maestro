// Nanovia (NanoGPT as an OpenRouter-like provider; adapters/nanovia, docs/integration-nanovia.md), the pure part: what
// Maestro keeps of Nanovia's answers (already cleaned by the adapter), the background profiles Maestro uses, and the
// findings a profile's advice turns into. Nothing here reads a page or a global: the callers pass facts in.

export const NANOVIA_REASONING_POLICIES = ['follow', 'fixed', 'off', 'default'] as const;
export type NanoviaReasoningPolicy = (typeof NANOVIA_REASONING_POLICIES)[number];

export const NANOVIA_BILLING_MODES = ['auto', 'subscription', 'paygo'] as const;
export type NanoviaBilling = (typeof NANOVIA_BILLING_MODES)[number];

/** What Maestro keeps of Nanovia's description of a profile (a Nanovia connection seen from a Connection Manager profile). */
export interface NanoviaProfileFacts {
    connectionId: string;
    name: string;
    modelId: string;
    /** null: a policy this Maestro does not know (Nanovia added one). */
    reasoningPolicy: NanoviaReasoningPolicy | null;
    /** The effort of the `fixed` policy. */
    reasoningEffort: string | null;
    billing: NanoviaBilling | null;
    /** false: the model always reasons; null: the catalog does not know the model. */
    canDisableReasoning: boolean | null;
}

/** Resolves a Connection Manager profile id / a Chat Completion `custom_url` to a Nanovia connection (null: not one). */
export type NanoviaProfileResolver = (profileId: string) => NanoviaProfileFacts | null;
export type NanoviaUrlResolver = (customUrl: string) => NanoviaProfileFacts | null;

/* ------------------------------------------------------------------ advice → findings */

/** The findings Nanovia's `advice.backgroundProfile` knows today; a code this Maestro does not know is dropped. */
export const NANOVIA_ADVICE_CODES = [
    'reasoning.alwaysOn',
    'reasoning.policyOn',
    'billing.bypassesSubscription',
    'memory.overlapsQvink',
    'route.pluginDown',
    'model.unknown',
] as const;
export type NanoviaAdviceCode = (typeof NANOVIA_ADVICE_CODES)[number];

export interface NanoviaIssue {
    code: NanoviaAdviceCode;
    severity: 'info' | 'warn';
    params: Record<string, string | number>;
}

export interface NanoviaAdvice {
    ok: boolean;
    issues: NanoviaIssue[];
    /** Catalog ids that reason optionally and support structured output. */
    suggestedModels: string[];
}

export function isAdviceCode(value: unknown): value is NanoviaAdviceCode {
    return typeof value === 'string' && (NANOVIA_ADVICE_CODES as readonly string[]).includes(value);
}

/** A profile Maestro sends its background work through, and the tasks that name it ('default', 'fallback', task ids). */
export interface BackgroundProfile {
    profileId: string;
    tasks: string[];
}

/**
 * The profiles of `CoreSettings.profiles` (task → profile id): each once, 'default' and 'fallback' first, then the
 * tasks that name their own profile in alphabetical order. Empty ids are dropped.
 */
export function backgroundProfiles(profiles: Record<string, string> | null | undefined): BackgroundProfile[] {
    const out = new Map<string, string[]>();
    const rank = (task: string): number => (task === 'default' ? 0 : task === 'fallback' ? 1 : 2);
    const tasks = Object.keys(profiles ?? {}).sort((a, b) => rank(a) - rank(b) || a.localeCompare(b));
    for (const task of tasks) {
        const id = profiles?.[task];
        if (typeof id !== 'string' || !id.trim()) continue;
        const list = out.get(id) ?? [];
        list.push(task);
        out.set(id, list);
    }
    return [...out].map(([profileId, names]) => ({ profileId, tasks: names }));
}

export interface NanoviaFinding {
    profileId: string;
    /** The profile's name in the Connection Manager (the Nanovia connection's name when Maestro does not know it). */
    name: string;
    tasks: string[];
    issue: NanoviaIssue;
    suggestedModels: string[];
}

export interface AdviceEntry {
    profile: BackgroundProfile;
    name: string;
    /** null: the profile is not a Nanovia connection (nothing to say). */
    advice: NanoviaAdvice | null;
}

/** One finding per issue, warnings before notes; the order inside a severity follows the profiles and the advice. */
export function adviceFindings(entries: readonly AdviceEntry[]): NanoviaFinding[] {
    const found: NanoviaFinding[] = [];
    for (const { profile, name, advice } of entries) {
        if (!advice) continue;
        for (const issue of advice.issues) {
            found.push({
                profileId: profile.profileId,
                name,
                tasks: [...profile.tasks],
                issue,
                suggestedModels: [...advice.suggestedModels],
            });
        }
    }
    return [
        ...found.filter((item) => item.issue.severity === 'warn'),
        ...found.filter((item) => item.issue.severity !== 'warn'),
    ];
}

/** A share 0..1 as a whole percent (clamped); null when unknown. */
export function percentOf(share: number | null | undefined): number | null {
    if (typeof share !== 'number' || !Number.isFinite(share)) return null;
    return Math.round(Math.min(1, Math.max(0, share)) * 100);
}
