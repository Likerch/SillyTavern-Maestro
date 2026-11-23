// The Pult card «Nanovia» (release 1.35): what the account looks like (balance, how much of the subscription quota is
// used), which Nanovia connection the main chat talks through (when it does), and a button that opens Nanovia's own
// panel. It is a tab of the «Расширения» group that exists only while Nanovia is there (src/app/nanovia-bridge.ts);
// everything is read from the Nanovia adapter, nothing is written. Spending is the Treasurer's business.
import type { NanoviaAdapter } from '../../adapters';
import { percentOf } from '../../domain/nanovia';
import type { NanoviaProfileFacts } from '../../domain/nanovia';
import type { App, PultTab } from '../../shared/contracts';
import { emptyState, section } from '../../ui/components/card';
import { button, clear, el } from '../../ui/components/dom';
import { progressBar } from '../../ui/components/progress';
import { coalesce, formatTime, formatUsd, tOr } from '../../ui/views/format';

export const NANOVIA_TAB = 'nanovia';

/** After the dock of the neighbours' settings blocks (order 85) in the same group. */
const TAB_ORDER = 86;

export function nanoviaTab(app: App, nanovia: NanoviaAdapter): PultTab {
    const i18n = app.i18n;
    const t = i18n.t.bind(i18n);

    const kv = (label: string, value: string): HTMLElement =>
        el('div', { class: 'maestro-kv' }, [el('span', { text: label }), el('strong', { text: value })]);

    /** A balance as money when it reads as a number, as Nanovia wrote it otherwise. */
    const money = (balance: string): string => {
        const value = Number(balance);
        return balance.trim() !== '' && Number.isFinite(value) ? formatUsd(value, i18n) : balance;
    };

    const quota = (key: 'nanovia.sub.daily' | 'nanovia.sub.weekly', share: number | null): HTMLElement | null => {
        const percent = percentOf(share);
        if (percent === null) return null;
        const label = t(key, { percent });
        return el('div', { class: 'maestro-nanovia-quota' }, [
            el('div', { text: label }),
            progressBar(percent, 100, label),
        ]);
    };

    const policyText = (facts: NanoviaProfileFacts): string => {
        const policy = facts.reasoningPolicy;
        return policy ? t(`nanovia.policy.${policy}`, { effort: facts.reasoningEffort ?? '—' }) : '—';
    };

    const accountView = (draw: () => void): HTMLElement => {
        const refresh = nanovia.has('account')
            ? button({
                  label: t('nanovia.refresh'),
                  icon: 'fa-rotate',
                  kind: 'ghost',
                  onClick: async () => {
                      await nanovia.refreshAccount();
                      draw();
                  },
              })
            : null;
        const open = nanovia.canOpenPanel()
            ? button({
                  label: t('nanovia.openAccount'),
                  icon: 'fa-up-right-from-square',
                  kind: 'ghost',
                  onClick: () => void nanovia.openPanel('account'),
              })
            : null;
        const actions = [refresh, open].filter((item): item is HTMLButtonElement => item !== null);
        const title = t('nanovia.section.account');
        if (!nanovia.has('account')) {
            return section(
                title,
                el('div', { class: 'maestro-hint', text: t('nanovia.account.unsupported') }),
                actions,
            );
        }
        const snapshot = nanovia.account();
        if (!snapshot) return section(title, emptyState(t('nanovia.account.none'), 'fa-wallet'), actions);
        const subscription = snapshot.subscription;
        const daily = subscription ? quota('nanovia.sub.daily', subscription.dailyUsed) : null;
        const weekly = subscription ? quota('nanovia.sub.weekly', subscription.weeklyUsed) : null;
        return section(
            title,
            [
                snapshot.usdBalance !== null ? kv(t('nanovia.account.balance'), money(snapshot.usdBalance)) : null,
                subscription
                    ? el('div', { class: 'maestro-nanovia-sub' }, [
                          el('strong', { text: t('nanovia.sub.title') }),
                          daily,
                          weekly,
                          daily || weekly ? null : el('div', { class: 'maestro-hint', text: t('nanovia.sub.noData') }),
                      ])
                    : kv(t('nanovia.sub.title'), t('nanovia.sub.none')),
                snapshot.fetchedAt > 0 ? kv(t('nanovia.account.updated'), formatTime(snapshot.fetchedAt, i18n)) : null,
            ],
            actions,
        );
    };

    const mainView = (): HTMLElement => {
        const facts = nanovia.mainConnection();
        const title = t('nanovia.section.main');
        if (!facts) return section(title, el('div', { class: 'maestro-hint', text: t('nanovia.main.none') }));
        return section(title, [
            kv(t('nanovia.main.connection'), facts.name),
            kv(t('nanovia.main.model'), facts.modelId || '—'),
            kv(t('nanovia.main.reasoning'), policyText(facts)),
            kv(
                t('nanovia.main.billing'),
                facts.billing ? tOr(i18n, `nanovia.billing.${facts.billing}`, facts.billing) : '—',
            ),
        ]);
    };

    return {
        id: NANOVIA_TAB,
        titleKey: 'nanovia.tab',
        icon: 'fa-bolt',
        order: TAB_ORDER,
        group: 'extensions',
        render(container) {
            let alive = true;
            const draw = (): void => {
                if (!alive) return;
                clear(container);
                container.append(
                    el('div', { class: 'maestro-view maestro-nanovia' }, [
                        el('div', { class: 'maestro-hint', text: t('nanovia.intro') }),
                        nanovia.canOpenPanel()
                            ? el('div', { class: 'maestro-row' }, [
                                  button({
                                      label: t('nanovia.open'),
                                      icon: 'fa-up-right-from-square',
                                      onClick: () => void nanovia.openPanel(),
                                  }),
                              ])
                            : null,
                        accountView(draw),
                        mainView(),
                    ]),
                );
            };
            const redraw = coalesce(draw, 200);
            const offs = [nanovia.onChange(redraw), nanovia.onUsage(redraw), app.bus.on('chat:changed', redraw)];
            draw();
            return () => {
                alive = false;
                redraw.cancel();
                for (const off of offs) off();
            };
        },
    };
}
