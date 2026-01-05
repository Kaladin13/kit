/**
 * Copyright (c) TonTech.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 *
 */

import {
    setDebug,
    themeParams,
    initData,
    viewport,
    init as initSDK,
    mockTelegramEnv,
    retrieveLaunchParams,
    emitEvent,
    miniApp,
    backButton,
} from '@tma.js/sdk-react';

/**
 * Initializes the application and configures its dependencies.
 */
export async function init(options: { debug: boolean; eruda: boolean; mockForMacOS: boolean }): Promise<void> {
    // Set @telegram-apps/sdk-react debug mode and initialize it.
    setDebug(options.debug);
    initSDK();

    // Telegram for macOS has a ton of bugs, including cases, when the client doesn't
    // even response to the "web_app_request_theme" method. It also generates an incorrect
    // event for the "web_app_request_safe_area" method.
    if (options.mockForMacOS) {
        let firstThemeSent = false;
        mockTelegramEnv({
            onEvent(event, next) {
                if (event.name === 'web_app_request_theme') {
                    let tp: Record<string, `#${string}` | undefined> = {};
                    if (firstThemeSent) {
                        tp = themeParams.state() as unknown as Record<string, `#${string}` | undefined>;
                    } else {
                        firstThemeSent = true;
                        tp ||= retrieveLaunchParams().tgWebAppThemeParams as unknown as Record<
                            string,
                            `#${string}` | undefined
                        >;
                    }
                    return emitEvent('theme_changed', { theme_params: tp });
                }

                if (event.name === 'web_app_request_safe_area') {
                    return emitEvent('safe_area_changed', { left: 0, top: 0, right: 0, bottom: 0 });
                }

                next();
            },
        });
    }

    // Mount all components used in the project.
    backButton.mount.ifAvailable();
    initData.restore();

    if (miniApp.mount.isAvailable()) {
        themeParams.mount();
        miniApp.mount();
        themeParams.bindCssVars();
    }

    if (viewport.mount.isAvailable()) {
        viewport.mount().then(() => {
            viewport.bindCssVars();
        });
    }
}
