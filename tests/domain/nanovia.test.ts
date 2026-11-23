import { describe, expect, it } from 'vitest';
import { adviceFindings, backgroundProfiles, isAdviceCode, percentOf } from '../../src/domain/nanovia';
import type { AdviceEntry, NanoviaAdvice } from '../../src/domain/nanovia';

describe('backgroundProfiles', () => {
    it('lists each profile once: default and fallback first, then the tasks in alphabetical order', () => {
        expect(
            backgroundProfiles({ revision: 'p2', fallback: 'p3', default: 'p1', director: 'p2', judge: 'p1' }),
        ).toEqual([
            { profileId: 'p1', tasks: ['default', 'judge'] },
            { profileId: 'p3', tasks: ['fallback'] },
            { profileId: 'p2', tasks: ['director', 'revision'] },
        ]);
    });

    it('drops empty ids and tolerates nothing at all', () => {
        expect(backgroundProfiles({ default: '', fallback: '  ', judge: 'p1' })).toEqual([
            { profileId: 'p1', tasks: ['judge'] },
        ]);
        expect(backgroundProfiles(undefined)).toEqual([]);
        expect(backgroundProfiles(null)).toEqual([]);
        expect(backgroundProfiles({})).toEqual([]);
    });
});

describe('adviceFindings', () => {
    const advice = (overrides: Partial<NanoviaAdvice> = {}): NanoviaAdvice => ({
        ok: false,
        issues: [],
        suggestedModels: ['a/b'],
        ...overrides,
    });
    const entry = (profileId: string, tasks: string[], value: NanoviaAdvice | null, name = profileId): AdviceEntry => ({
        profile: { profileId, tasks },
        name,
        advice: value,
    });

    it('makes one finding per issue with the profile, its tasks and the suggested models', () => {
        const found = adviceFindings([
            entry(
                'p1',
                ['default'],
                advice({
                    issues: [
                        { code: 'model.unknown', severity: 'info', params: {} },
                        { code: 'reasoning.alwaysOn', severity: 'warn', params: { model: 'z' } },
                    ],
                }),
                'Flash',
            ),
        ]);
        // Warnings first.
        expect(found.map((item) => item.issue.code)).toEqual(['reasoning.alwaysOn', 'model.unknown']);
        expect(found[0]).toEqual({
            profileId: 'p1',
            name: 'Flash',
            tasks: ['default'],
            issue: { code: 'reasoning.alwaysOn', severity: 'warn', params: { model: 'z' } },
            suggestedModels: ['a/b'],
        });
    });

    it('skips a profile Nanovia does not know and a profile without issues', () => {
        expect(adviceFindings([entry('p1', ['default'], null), entry('p2', ['judge'], advice({ ok: true }))])).toEqual(
            [],
        );
        expect(adviceFindings([])).toEqual([]);
    });

    it('keeps the order of profiles inside a severity and does not share arrays with the advice', () => {
        const first = advice({ issues: [{ code: 'route.pluginDown', severity: 'warn', params: {} }] });
        const second = advice({ issues: [{ code: 'billing.bypassesSubscription', severity: 'warn', params: {} }] });
        const found = adviceFindings([entry('p1', ['default'], first), entry('p2', ['judge'], second)]);
        expect(found.map((item) => item.profileId)).toEqual(['p1', 'p2']);
        found[0]!.suggestedModels.push('x/y');
        found[0]!.tasks.push('extra');
        expect(first.suggestedModels).toEqual(['a/b']);
    });
});

describe('small helpers', () => {
    it('knows the advice codes', () => {
        expect(isAdviceCode('reasoning.alwaysOn')).toBe(true);
        expect(isAdviceCode('memory.overlapsQvink')).toBe(true);
        expect(isAdviceCode('brand.new')).toBe(false);
        expect(isAdviceCode(3)).toBe(false);
    });

    it('turns a share into a whole percent, clamped', () => {
        expect(percentOf(0.426)).toBe(43);
        expect(percentOf(1.7)).toBe(100);
        expect(percentOf(-1)).toBe(0);
        expect(percentOf(null)).toBeNull();
        expect(percentOf(undefined)).toBeNull();
        expect(percentOf(Number.NaN)).toBeNull();
    });
});
