// @vitest-environment happy-dom
// M3 «Медик» and Nanovia (release 1.35): the check of the background profiles that are Nanovia connections turns each
// AdviceIssue of `advice.backgroundProfile` into a sentence (en + ru) with the suggested models. It exists only while
// Nanovia is there.
import { afterEach, describe, expect, it } from 'vitest';
import { createI18n } from '../../../src/core/i18n';
import { medicModule } from '../../../src/features/medic';
import { NANOVIA_CHECK_ID, findingText } from '../../../src/features/medic/nanovia';
import { NANOVIA_MEDIC_STRINGS } from '../../../src/features/medic/strings-nanovia';
import { NANOVIA_ADVICE_CODES } from '../../../src/domain/nanovia';
import type { NanoviaAdvice, NanoviaIssue } from '../../../src/domain/nanovia';
import type { HealthCheck } from '../../../src/shared/contracts';
import { UI_STRINGS } from '../../../src/ui/views/strings';
import { createFeatureEnv } from '../../helpers/medic-app';
import type { FeatureEnv } from '../../helpers/medic-app';
import { FakeNanoviaApi, description, hideNanovia, installNanovia, publishNanovia } from '../../helpers/nanovia';
import type { InstalledNanovia } from '../../helpers/nanovia';

let env: FeatureEnv;
let stop: (() => Promise<void>) | null = null;
let installed: InstalledNanovia | null = null;

afterEach(async () => {
    await stop?.();
    stop = null;
    installed?.remove();
    installed = null;
    hideNanovia();
});

type LooseIssue = Omit<NanoviaIssue, 'params'> & { params?: NanoviaIssue['params'] };

const advice = (overrides: Partial<Omit<NanoviaAdvice, 'issues'>> & { issues?: LooseIssue[] } = {}): NanoviaAdvice => ({
    ok: false,
    suggestedModels: [],
    ...overrides,
    issues: (overrides.issues ?? []).map((issue) => ({ params: {}, ...issue })),
});

async function start(options: { api?: FakeNanoviaApi | null; publish?: boolean; ui?: boolean } = {}) {
    env = await createFeatureEnv(options.ui ? [UI_STRINGS] : []);
    const api = options.api === undefined ? new FakeNanoviaApi() : options.api;
    if (api) installed = installNanovia(env.app, api, { publish: options.publish ?? true });
    stop = await env.start(medicModule);
    return api;
}

const check = (): HealthCheck => {
    const found = env.ui.checks.get(NANOVIA_CHECK_ID);
    if (!found) throw new Error('no Nanovia check');
    return found;
};

function profiles(api: FakeNanoviaApi, profileSettings: Record<string, string> = { default: 'p1' }): void {
    env.settings.core().profiles = profileSettings;
    (env.mock.extensionSettings as Record<string, unknown>).connectionManager = {
        profiles: [
            { id: 'p1', name: 'Flash routed', api: 'custom' },
            { id: 'p2', name: 'GLM routed', api: 'custom' },
            { id: 'p3', name: 'Plain OpenAI', api: 'openai' },
        ],
    };
    api.profiles.set('p1', description('abc123', { name: 'Nanovia · Flash' }));
    api.profiles.set(
        'p2',
        description('def456', {
            name: 'Nanovia · GLM',
            modelId: 'z-ai/glm-5.3',
            reasoning: { policy: 'fixed', effort: 'high', hideThoughts: false },
        }),
    );
}

describe('without Nanovia', () => {
    it('adds no check and reads nothing', async () => {
        await start({ api: null });
        expect(env.ui.checks.has(NANOVIA_CHECK_ID)).toBe(false);
        expect([...env.ui.checks.keys()].filter((id) => /nanovia/i.test(id))).toEqual([]);
    });

    it('adds no check while the adapter has no API, and none for a version it does not know', async () => {
        const api = new FakeNanoviaApi();
        await start({ api, publish: false });
        expect(env.ui.checks.has(NANOVIA_CHECK_ID)).toBe(false);
        expect(api.calls).toEqual([]);
    });
});

describe('with Nanovia', () => {
    it('adds the check when Nanovia is there at start, takes it away with the module', async () => {
        await start();
        expect(check().titleKey).toBe('m3.check.nanovia');
        expect(check().module).toBe('M3');
        await stop?.();
        stop = null;
        expect(env.ui.checks.has(NANOVIA_CHECK_ID)).toBe(false);
    });

    it('adds the check when Nanovia loads after Maestro (nanovia-api-ready)', async () => {
        const api = new FakeNanoviaApi();
        await start({ api, publish: false });
        expect(env.ui.checks.has(NANOVIA_CHECK_ID)).toBe(false);
        publishNanovia(api);
        expect(env.ui.checks.has(NANOVIA_CHECK_ID)).toBe(true);
        // Announcing again does not register it twice.
        publishNanovia(api);
        expect(env.ui.checks.size).toBe(new Set(env.ui.checks.keys()).size);
        // Nanovia goes (a reload without it): the check goes too.
        hideNanovia();
        publishNanovia(api);
        hideNanovia();
        window.dispatchEvent(new CustomEvent('nanovia-api-ready'));
        expect(env.ui.checks.has(NANOVIA_CHECK_ID)).toBe(false);
    });

    it('skips without the advice feature and without a Nanovia background profile', async () => {
        const api = (await start())!;
        profiles(api);
        delete api.advice;
        expect(await check().run()).toEqual({
            status: 'skip',
            message: 'This Nanovia does not give advice on background profiles.',
        });
        api.advice = { backgroundProfile: () => null };
        expect(await check().run()).toEqual({
            status: 'skip',
            message: 'None of the background profiles is a Nanovia connection.',
        });
        env.settings.core().profiles = {};
        expect((await check().run()).status).toBe('skip');
    });

    it('is ok when Nanovia has nothing to add', async () => {
        const api = (await start())!;
        profiles(api, { default: 'p1', fallback: 'p2', judge: 'p1' });
        api.adviceByProfile.set('p1', advice({ ok: true }));
        api.adviceByProfile.set('p2', advice({ ok: true }));
        expect(await check().run()).toEqual({
            status: 'ok',
            message: 'Background profiles that are Nanovia connections: 2. Nanovia has nothing to add.',
        });
        // Each profile is asked once, however many tasks use it.
        expect(api.calls.filter((call) => call === 'advice:p1')).toHaveLength(1);
    });

    it('turns every issue into a sentence with the profile, its tasks and the suggested models', async () => {
        const api = (await start({ ui: true }))!;
        profiles(api, { default: 'p1', fallback: 'p2', judge: 'p1' });
        api.adviceByProfile.set(
            'p1',
            advice({
                issues: [
                    { code: 'billing.bypassesSubscription', severity: 'warn' },
                    { code: 'memory.overlapsQvink', severity: 'info' },
                    { code: 'route.pluginDown', severity: 'warn' },
                ],
                suggestedModels: ['deepseek/deepseek-v4-flash', 'qwen/qwen3-30b'],
            }),
        );
        api.adviceByProfile.set(
            'p2',
            advice({
                issues: [
                    { code: 'reasoning.alwaysOn', severity: 'warn' },
                    { code: 'reasoning.policyOn', severity: 'warn' },
                    { code: 'model.unknown', severity: 'info' },
                ],
                suggestedModels: ['deepseek/deepseek-v4-flash'],
            }),
        );
        const result = await check().run();
        expect(result.status).toBe('warn');
        const lines = (result.message ?? '').split('\n');
        expect(lines).toHaveLength(6);
        // Warnings first, profiles in the order of Settings → Profiles (main background profile, then the fallback).
        expect(lines[0]).toBe(
            'Profile “Flash routed” (Main background profile, judge): the connection’s settings take its requests out of the Nanovia subscription, so background work is billed pay-as-you-go. Set its billing to “subscription” in the Nanovia panel or drop the setting that bypasses it.',
        );
        expect(lines[1]).toContain('the Nanovia plugin is not answering');
        expect(lines[2]).toBe(
            'Profile “GLM routed” (Fallback profile): z-ai/glm-5.3 always reasons, so every background request pays for thinking. Nanovia sends the lowest effort and hides the text, but a model whose reasoning can be switched off is faster and cheaper. Good for background work: deepseek/deepseek-v4-flash.',
        );
        expect(lines[3]).toContain('reasoning policy of the connection (fixed effort) ignores');
        expect(lines[3]).toContain('z-ai/glm-5.3 thinks on every request');
        expect(lines[3]).toContain('Good for background work: deepseek/deepseek-v4-flash.');
        // Notes after the warnings.
        expect(lines[4]).toContain('Context Memory is on while Qvink');
        expect(lines[5]).toContain('the Nanovia catalog does not know z-ai/glm-5.3');
        expect(lines[5]).toContain('Good for background work: deepseek/deepseek-v4-flash.');
        // The routing, billing and memory issues say nothing about models.
        for (const index of [0, 1, 4]) expect(lines[index]).not.toContain('Good for background work');
    });

    it('is ok (with the note) when every issue is only information', async () => {
        const api = (await start())!;
        profiles(api);
        api.adviceByProfile.set('p1', advice({ issues: [{ code: 'memory.overlapsQvink', severity: 'info' }] }));
        const result = await check().run();
        expect(result.status).toBe('ok');
        expect(result.message).toContain('Context Memory');
    });

    it('names a profile by its Connection Manager name, then by Nanovia’s, then by its id', async () => {
        const api = (await start())!;
        profiles(api, { default: 'p1', fallback: 'p9', judge: 'p8' });
        api.profiles.set('p9', description('zzz999', { name: 'From Nanovia' }));
        api.adviceByProfile.set('p1', advice({ issues: [{ code: 'model.unknown', severity: 'info' }] }));
        api.adviceByProfile.set('p9', advice({ issues: [{ code: 'model.unknown', severity: 'info' }] }));
        api.adviceByProfile.set('p8', advice({ issues: [{ code: 'model.unknown', severity: 'info' }] }));
        const lines = ((await check().run()).message ?? '').split('\n');
        expect(lines.map((line) => /“(.*?)”/.exec(line)?.[1])).toEqual(['Flash routed', 'From Nanovia', 'p8']);
        // Without the interface's words a task is named by its id.
        expect(lines.map((line) => /\((.*?)\)/.exec(line)?.[1])).toEqual(['default', 'fallback', 'judge']);
    });

    it('asks Nanovia about the profiles of the settings only, not about other connections', async () => {
        const api = (await start())!;
        profiles(api, { default: 'p3' });
        const result = await check().run();
        expect(result.status).toBe('skip');
        expect(api.calls).toContain('advice:p3');
        expect(api.calls).not.toContain('advice:p1');
    });
});

describe('texts', () => {
    const placeholders = (text: string) => [...text.matchAll(/\{(\w+)\}/g)].map((match) => match[1]).sort();

    it('has a sentence in both languages, with the same placeholders, for every advice code', () => {
        const { en, ru } = NANOVIA_MEDIC_STRINGS;
        expect(Object.keys(ru).sort()).toEqual(Object.keys(en).sort());
        for (const [key, text] of Object.entries(en)) expect(placeholders(ru[key]!), key).toEqual(placeholders(text));
        for (const code of NANOVIA_ADVICE_CODES) {
            expect(en[`m3.nanovia.issue.${code}`], code).toBeTruthy();
            expect(ru[`m3.nanovia.issue.${code}`], code).toBeTruthy();
        }
        for (const policy of ['follow', 'fixed', 'off', 'default']) {
            expect(en[`m3.nanovia.policy.${policy}`], policy).toBeTruthy();
        }
    });

    it('reads in Russian too, and keeps the issue’s own parameters ahead of the defaults', async () => {
        env = await createFeatureEnv([UI_STRINGS]);
        env.app.i18n.register(medicModule.i18n!);
        const t = env.app.i18n.t.bind(env.app.i18n);
        const finding = {
            profileId: 'p1',
            name: 'Flash',
            tasks: ['default'],
            issue: { code: 'model.unknown' as const, severity: 'info' as const, params: { model: 'x/own-model' } },
            suggestedModels: ['a/b'],
        };
        expect(findingText(t, finding, { model: 'ignored/model', policy: null })).toBe(
            'Profile “Flash” (Main background profile): the Nanovia catalog does not know x/own-model, so it cannot tell whether the model reasons or answers in JSON. Pick a model from the catalog. Good for background work: a/b.',
        );
        const ru = createI18n(() => 'ru');
        ru.register(UI_STRINGS);
        ru.register(medicModule.i18n!);
        expect(findingText(ru.t.bind(ru), finding, { model: 'ignored/model', policy: null })).toBe(
            'Профиль «Flash» (Основной фоновый профиль): каталог Nanovia не знает x/own-model, поэтому не может сказать, рассуждает ли модель и отвечает ли JSON. Выбери модель из каталога. Для фоновой работы подходят: a/b.',
        );
        const policy = { ...finding, issue: { ...finding.issue, code: 'reasoning.policyOn' as const, params: {} } };
        expect(findingText(ru.t.bind(ru), policy, { model: 'm/x', policy: 'fixed' })).toContain(
            'политика рассуждений подключения (фиксированный уровень)',
        );
    });
});
