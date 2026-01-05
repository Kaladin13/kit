/**
 * Copyright (c) TonTech.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 *
 */

import { emitEvent, isTMA, mockTelegramEnv } from '@tma.js/sdk-react';

function maybeParseJson(value: string): unknown {
    const trimmed = value.trim();
    if ((trimmed.startsWith('{') && trimmed.endsWith('}')) || (trimmed.startsWith('[') && trimmed.endsWith(']'))) {
        try {
            return JSON.parse(trimmed);
        } catch {
            return value;
        }
    }
    return value;
}

function parseInitData(rawInitData: string): Record<string, unknown> {
    const parsed: Record<string, unknown> = {};
    const params = new URLSearchParams(rawInitData);
    for (const [key, rawValue] of params.entries()) {
        parsed[key] = maybeParseJson(rawValue);
    }
    return parsed;
}

// It is important, to mock the environment only for development purposes. When building the
// application, import.meta.env.DEV will become false, and the code inside will be tree-shaken,
// so you will not see it in your final bundle.
if (import.meta.env.DEV) {
    if (!(await isTMA('complete'))) {
        const themeParams = {
            accent_text_color: '#6ab2f2',
            bg_color: '#17212b',
            button_color: '#5288c1',
            button_text_color: '#ffffff',
            destructive_text_color: '#ec3942',
            header_bg_color: '#17212b',
            hint_color: '#708499',
            link_color: '#6ab3f3',
            secondary_bg_color: '#232e3c',
            section_bg_color: '#17212b',
            section_header_text_color: '#6ab3f3',
            subtitle_text_color: '#708499',
            text_color: '#f5f5f5',
        } as const;
        const noInsets = { left: 0, top: 0, bottom: 0, right: 0 } as const;

        mockTelegramEnv({
            onEvent(e) {
                // Here you can write your own handlers for all known Telegram Mini Apps methods:
                // https://docs.telegram-mini-apps.com/platform/methods
                if (e.name === 'web_app_request_theme') {
                    return emitEvent('theme_changed', { theme_params: themeParams });
                }
                if (e.name === 'web_app_request_viewport') {
                    return emitEvent('viewport_changed', {
                        height: window.innerHeight,
                        width: window.innerWidth,
                        is_expanded: true,
                        is_state_stable: true,
                    });
                }
                if (e.name === 'web_app_request_content_safe_area') {
                    return emitEvent('content_safe_area_changed', noInsets);
                }
                if (e.name === 'web_app_request_safe_area') {
                    return emitEvent('safe_area_changed', noInsets);
                }
                if (e.name === 'web_app_invoke_custom_method') {
                    const params = e.params as
                        | {
                              method?: string;
                              params?: { init_data?: string; payload?: string; init_data_sign_fields?: unknown };
                              req_id?: string;
                          }
                        | undefined;
                    if (params?.method === 'prepareSignedPayload' && params.req_id) {
                        const response = new URLSearchParams();
                        response.set('auth_date', String(Math.floor(Date.now() / 1000)));
                        response.set('signature', 'mock_signature');
                        if (params.params?.payload) {
                            response.set('payload', params.params.payload);
                        }
                        if (params.params?.init_data) {
                            response.set('init_data', JSON.stringify(parseInitData(params.params.init_data)));
                        }
                        if (params.params?.init_data_sign_fields) {
                            response.set('init_data_sign_fields', JSON.stringify(params.params.init_data_sign_fields));
                        }
                        return emitEvent('custom_method_invoked', {
                            req_id: params.req_id,
                            result: response.toString(),
                        });
                    }
                }
            },
            launchParams: new URLSearchParams([
                // Discover more launch parameters:
                // https://docs.telegram-mini-apps.com/platform/launch-parameters#parameters-list
                ['tgWebAppThemeParams', JSON.stringify(themeParams)],
                // Your init data goes here. Learn more about it here:
                // https://docs.telegram-mini-apps.com/platform/init-data#parameters-list
                //
                // Note that to make sure, you are using a valid init data, you must pass it exactly as it
                // is sent from the Telegram application. The reason is in case you will sort its keys
                // (auth_date, hash, user, etc.) or values your own way, init data validation will more
                // likely to fail on your server side. So, to make sure you are working with a valid init
                // data, it is better to take a real one from your application and paste it here. It should
                // look something like this (a correctly encoded URL search params):
                // ```
                // user=%7B%22id%22%3A279058397%2C%22first_name%22%3A%22Vladislav%22%2C%22last_name%22...
                // ```
                // But in case you don't really need a valid init data, use this one:
                [
                    'tgWebAppData',
                    new URLSearchParams([
                        ['auth_date', ((new Date().getTime() / 1000) | 0).toString()],
                        ['hash', 'some-hash'],
                        ['signature', 'some-signature'],
                        ['user', JSON.stringify({ id: 1, first_name: 'Vladislav' })],
                    ]).toString(),
                ],
                ['tgWebAppVersion', '8.4'],
                ['tgWebAppPlatform', 'tdesktop'],
                ['tgWebAppStartParam', 'mock_env'],
            ]),
        });

        console.info(
            '⚠️ As long as the current environment was not considered as the Telegram-based one, it was mocked. Take a note, that you should not do it in production and current behavior is only specific to the development process. Environment mocking is also applied only in development mode. So, after building the application, you will not see this behavior and related warning, leading to crashing the application outside Telegram.',
        );
    }
}
