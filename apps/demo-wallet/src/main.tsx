/**
 * Copyright (c) TonTech.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 *
 */

import '@telegram-apps/telegram-ui/dist/styles.css';

import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { retrieveLaunchParams } from '@tma.js/sdk-react';

import './index.css';
import App from './App.tsx';
import { init } from './init.ts';
import './mockEnv.ts';

const root = createRoot(document.getElementById('root')!);

try {
    const launchParams = retrieveLaunchParams();
    const { tgWebAppPlatform: platform } = launchParams;
    const debug = (launchParams.tgWebAppStartParam || '').includes('debug') || import.meta.env.DEV;

    await init({
        debug,
        eruda: false,
        mockForMacOS: platform === 'macos',
    });

    root.render(
        <StrictMode>
            <App />
        </StrictMode>,
    );
} catch {
    // If not inside Telegram, still render or show a fallback.
    root.render(
        <StrictMode>
            <App />
        </StrictMode>,
    );
}
