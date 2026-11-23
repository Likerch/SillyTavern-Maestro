// Maestro's side of Nanovia that is not a module (release 1.35, docs/integration-nanovia.md): the Pult card «Nanovia».
// It exists only while Nanovia's API is published: the tab (and its words) are added the moment Nanovia appears, also
// when it loads after Maestro (`nanovia-api-ready`), and taken away when it goes. Without Nanovia nothing is registered
// and nothing is read. The other seams are in their owners: reasoning of background tasks (core/llm.ts, M34 scenarios),
// the equivalent of the spend (M21), the medic's advice (M3), the Preset Studio's hints (M34).
import { adaptersOf } from '../adapters';
import { NANOVIA_STRINGS, nanoviaTab } from '../features/nanovia';
import type { App, Unsubscribe } from '../shared/contracts';

export interface NanoviaBridge {
    /** The card is in the Pult now. */
    shown(): boolean;
    dispose(): void;
}

export function installNanoviaBridge(app: App): NanoviaBridge {
    const nanovia = adaptersOf(app)?.nanovia;
    let offTab: Unsubscribe | null = null;
    let stringsRegistered = false;

    const sync = (): void => {
        if (!nanovia) return;
        let present = false;
        try {
            present = nanovia.present();
        } catch (error) {
            app.log.debug('Nanovia is not readable', error);
        }
        if (present && !offTab) {
            if (!stringsRegistered) {
                app.i18n.register(NANOVIA_STRINGS);
                stringsRegistered = true;
            }
            offTab = app.ui.addTab(nanoviaTab(app, nanovia));
        } else if (!present && offTab) {
            offTab();
            offTab = null;
        }
    };

    sync();
    const offChange = nanovia ? nanovia.onChange(sync) : () => {};
    return {
        shown: () => offTab !== null,
        dispose() {
            offChange();
            offTab?.();
            offTab = null;
        },
    };
}
