// M3 «Медик» and Nanovia (release 1.35): the background profiles Maestro sends its work through (the profiles of
// Settings → Profiles: default, fallback, per task) that are Nanovia connections. For each one Nanovia says how fit it is
// for background work (`advice.backgroundProfile`: reasoning that cannot be switched off, a reasoning policy that
// ignores «no reasoning», a setting that takes requests out of the subscription, Context Memory next to Qvink, a plugin
// that does not answer, a model the catalog does not know) and which models fit. Each issue becomes a sentence of the
// check's message. The check exists only while Nanovia is there (nothing in the Health tab otherwise) and only reads.
import { adaptersOf } from '../../adapters';
import { adviceFindings, backgroundProfiles } from '../../domain/nanovia';
import type { AdviceEntry, NanoviaAdviceCode, NanoviaFinding } from '../../domain/nanovia';
import type { App, HealthCheck, Unsubscribe } from '../../shared/contracts';
import { BUILTIN_PROFILE_TASKS, profileTasks } from '../../ui';

type Translate = (key: string, params?: Record<string, string | number>) => string;
type Dict = Record<string, unknown>;
type Result = Awaited<ReturnType<HealthCheck['run']>>;

export const NANOVIA_CHECK_ID = 'medic.nanovia';

/** Issues about the model itself: the models Nanovia suggests help with these, not with a plugin or a billing flag. */
const MODEL_ISSUES: ReadonlySet<NanoviaAdviceCode> = new Set([
    'reasoning.alwaysOn',
    'reasoning.policyOn',
    'model.unknown',
]);

function isDict(value: unknown): value is Dict {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** The Connection Manager's name of a profile (what the user sees in Settings → Profiles); undefined when unknown. */
function profileName(app: App, profileId: string): string | undefined {
    const manager = app.host.ctx().extensionSettings.connectionManager;
    const profiles = isDict(manager) && Array.isArray(manager.profiles) ? manager.profiles.filter(isDict) : [];
    const name = profiles.find((profile) => profile.id === profileId)?.name;
    return typeof name === 'string' && name.trim() ? name.trim() : undefined;
}

/** What uses a profile, in the words of Settings → Profiles ('Main background profile', a task's own name, else its id). */
function taskLabels(t: Translate, tasks: readonly string[]): string {
    const keys = new Map<string, string>(
        [...BUILTIN_PROFILE_TASKS, ...profileTasks()].map((task) => [task.id, task.labelKey]),
    );
    const label = (task: string): string => {
        const key = keys.get(task);
        const text = key ? t(key) : task;
        // A key nobody translated reads as itself: say the task's id then.
        return text === key ? task : text;
    };
    return tasks.map(label).join(', ');
}

/** One sentence per finding: the issue's text, then (for issues about the model) the models Nanovia suggests. */
export function findingText(
    t: Translate,
    finding: NanoviaFinding,
    context: { model: string; policy: string | null },
): string {
    const params: Record<string, string | number> = {
        model: context.model || '—',
        policy: context.policy ? t(`m3.nanovia.policy.${context.policy}`) : '—',
        ...finding.issue.params,
        profile: finding.name,
        tasks: taskLabels(t, finding.tasks),
    };
    const text = t(`m3.nanovia.issue.${finding.issue.code}`, params);
    if (!MODEL_ISSUES.has(finding.issue.code) || !finding.suggestedModels.length) return text;
    return `${text} ${t('m3.nanovia.suggest', { models: finding.suggestedModels.join(', ') })}`;
}

/** The check «Nanovia: background profiles» (skips without Nanovia, without its advice or without such a profile). */
export function nanoviaHealthCheck(app: App, t: Translate): HealthCheck {
    return {
        id: NANOVIA_CHECK_ID,
        module: 'M3',
        titleKey: 'm3.check.nanovia',
        run: async (): Promise<Result> => {
            const nanovia = adaptersOf(app)?.nanovia;
            if (!nanovia?.present()) return { status: 'skip', message: t('m3.nanovia.absent') };
            if (!nanovia.has('advice')) return { status: 'skip', message: t('m3.nanovia.noAdvice') };
            const entries: AdviceEntry[] = backgroundProfiles(app.settings.core().profiles).map((profile) => {
                const facts = nanovia.describeProfile(profile.profileId);
                return {
                    profile,
                    name: profileName(app, profile.profileId) ?? facts?.name ?? profile.profileId,
                    advice: nanovia.advice(profile.profileId),
                };
            });
            const known = entries.filter((entry) => entry.advice !== null);
            if (!known.length) return { status: 'skip', message: t('m3.nanovia.none') };
            const findings = adviceFindings(entries);
            if (!findings.length) return { status: 'ok', message: t('m3.nanovia.ok', { count: known.length }) };
            const message = findings
                .map((finding) => {
                    const facts = nanovia.describeProfile(finding.profileId);
                    return findingText(t, finding, {
                        model: facts?.modelId ?? '',
                        policy: facts?.reasoningPolicy ?? null,
                    });
                })
                .join('\n');
            return { status: findings.some((finding) => finding.issue.severity === 'warn') ? 'warn' : 'ok', message };
        },
    };
}

/**
 * Registers the check while Nanovia is present and takes it away when it is not; follows a Nanovia that loads after
 * Maestro. Without the adapter (or without Nanovia) nothing is registered and nothing is read.
 */
export function watchNanoviaCheck(app: App, t: Translate): Unsubscribe {
    const nanovia = adaptersOf(app)?.nanovia;
    if (!nanovia) return () => {};
    let off: Unsubscribe | null = null;
    const sync = (): void => {
        const present = nanovia.present();
        if (present && !off) off = app.ui.addHealthCheck(nanoviaHealthCheck(app, t));
        else if (!present && off) {
            off();
            off = null;
        }
    };
    sync();
    const offChange = nanovia.onChange(sync);
    return () => {
        offChange();
        off?.();
        off = null;
    };
}
