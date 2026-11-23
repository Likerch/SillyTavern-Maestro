// @vitest-environment happy-dom
// Release 1.35, Maestro's Nanovia bridge: the Pult card exists only while Nanovia's API is published, also when it loads
// after Maestro; without Nanovia nothing is registered (not even its words) and nothing is read.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { installNanoviaBridge } from '../../src/app/nanovia-bridge';
import type { NanoviaBridge } from '../../src/app/nanovia-bridge';
import { NANOVIA_TAB } from '../../src/features/nanovia';
import { createRulesTestApp } from '../helpers/rules-app';
import type { RulesTestApp } from '../helpers/rules-app';
import { FakeNanoviaApi, hideNanovia, installNanovia, publishNanovia } from '../helpers/nanovia';
import type { InstalledNanovia } from '../helpers/nanovia';

let env: RulesTestApp;
let bridge: NanoviaBridge | null = null;
let installed: InstalledNanovia | null = null;

beforeEach(() => {
    env = createRulesTestApp({ firstRunDone: true });
});

afterEach(() => {
    bridge?.dispose();
    bridge = null;
    installed?.remove();
    installed = null;
    hideNanovia();
});

const tabs = () => env.ui.tabs.filter((tab) => tab.id === NANOVIA_TAB);

describe('without Nanovia', () => {
    it('registers no tab and no words, and reads nothing', () => {
        const api = new FakeNanoviaApi();
        installed = installNanovia(env.app, api, { publish: false });
        bridge = installNanoviaBridge(env.app);
        expect(bridge.shown()).toBe(false);
        expect(env.ui.tabs).toEqual([]);
        expect(env.app.i18n.t('nanovia.tab')).toBe('nanovia.tab');
        expect(api.calls).toEqual([]);
    });

    it('survives an App without the adapter', () => {
        delete (env.app.adapters as unknown as Record<string, unknown>).nanovia;
        bridge = installNanoviaBridge(env.app);
        expect(bridge.shown()).toBe(false);
        expect(() => bridge?.dispose()).not.toThrow();
    });
});

describe('with Nanovia', () => {
    it('adds the card at start and takes it away on dispose', () => {
        installed = installNanovia(env.app);
        bridge = installNanoviaBridge(env.app);
        expect(bridge.shown()).toBe(true);
        expect(tabs()).toHaveLength(1);
        expect(env.app.i18n.t('nanovia.tab')).toBe('Nanovia');
        bridge.dispose();
        expect(tabs()).toHaveLength(0);
        expect(bridge.shown()).toBe(false);
    });

    it('adds the card when Nanovia loads after Maestro, once, and drops it when Nanovia goes', () => {
        const api = new FakeNanoviaApi();
        installed = installNanovia(env.app, api, { publish: false });
        bridge = installNanoviaBridge(env.app);
        expect(tabs()).toHaveLength(0);
        publishNanovia(api);
        expect(tabs()).toHaveLength(1);
        publishNanovia(api);
        expect(tabs()).toHaveLength(1);
        hideNanovia();
        window.dispatchEvent(new CustomEvent('nanovia-api-ready'));
        expect(tabs()).toHaveLength(0);
        publishNanovia(api);
        expect(tabs()).toHaveLength(1);
    });

    it('does not mind an adapter that throws', () => {
        installed = installNanovia(env.app);
        (installed.adapter as unknown as { present: () => boolean }).present = () => {
            throw new Error('broken');
        };
        bridge = installNanoviaBridge(env.app);
        expect(bridge.shown()).toBe(false);
    });
});
