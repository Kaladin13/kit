/**
 * Copyright (c) TonTech.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 *
 */

import { invokeCustomMethod, isTMA, retrieveLaunchParams, retrieveRawInitData } from '@tma.js/sdk-react';
import type {
    TelegramLaunchContext,
    TelegramSignPayloadParams,
    TelegramSignPayloadResult,
    TelegramUserPreview,
} from '@ton/demo-core';

export type SignPayloadParams = TelegramSignPayloadParams;
export type SignPayloadResult = TelegramSignPayloadResult;

function parseQueryString(raw: string): Record<string, unknown> {
    const params = new URLSearchParams(raw);
    const parsed: Record<string, unknown> = {};
    for (const [key, value] of params.entries()) {
        try {
            parsed[key] = JSON.parse(value);
        } catch {
            parsed[key] = value;
        }
    }
    return parsed;
}

export async function isInsideTma() {
    return await isTMA('complete');
}

export function getInitData(): string | null {
    try {
        // Prefer the SDK helper which returns the *raw* initData querystring.
        // This is what Telegram expects in `init_data` when calling custom methods.
        const raw = retrieveRawInitData();
        if (typeof raw === 'string') {
            const trimmed = raw.trim();
            if (trimmed && trimmed !== '[object Object]') return trimmed;
        }

        const params = retrieveLaunchParams();
        const data: unknown = (params as unknown as { tgWebAppData?: unknown }).tgWebAppData;
        if (typeof data === 'string') return data;

        if (data && typeof data === 'object') {
            const toString = (data as { toString?: unknown }).toString;
            if (typeof toString === 'function') {
                const raw = String(toString.call(data));
                if (!raw || raw === '[object Object]') return null;
                return raw;
            }
        }

        return null;
    } catch {
        return null;
    }
}

function parseTelegramUserPreview(raw: unknown): TelegramUserPreview | undefined {
    if (!raw || typeof raw !== 'object') return undefined;

    const obj = raw as Record<string, unknown>;
    const id = obj.id;
    const parsedId = typeof id === 'number' ? id : typeof id === 'string' ? Number.parseInt(id, 10) : Number.NaN;
    if (!Number.isFinite(parsedId)) return undefined;

    const username = typeof obj.username === 'string' ? obj.username : undefined;
    const firstName = typeof obj.first_name === 'string' ? obj.first_name : undefined;
    const lastName = typeof obj.last_name === 'string' ? obj.last_name : undefined;
    const photoUrl = typeof obj.photo_url === 'string' ? obj.photo_url : undefined;

    return { id: parsedId, username, firstName, lastName, photoUrl };
}

export function getLaunchContext(): TelegramLaunchContext | null {
    try {
        const params = retrieveLaunchParams();
        const tgWebAppDataUnknown: unknown = (params as unknown as { tgWebAppData?: unknown }).tgWebAppData;

        // In @tma.js/sdk-react v3, tgWebAppData is usually a parsed object (InitDataQuery)
        // which also has a stable .toString() that serializes to querystring.
        if (tgWebAppDataUnknown && typeof tgWebAppDataUnknown === 'object') {
            const obj = tgWebAppDataUnknown as Record<string, unknown>;
            const user = parseTelegramUserPreview(obj.user);
            const chatInstance =
                (typeof obj.chat_instance === 'string' ? obj.chat_instance : undefined) ||
                (typeof obj.chatInstance === 'string' ? obj.chatInstance : undefined);

            if (user || chatInstance) {
                return { user, chatInstance };
            }

            // Fall back to string serialization when available.
            const toString = (tgWebAppDataUnknown as { toString?: unknown }).toString;
            if (typeof toString === 'function') {
                const raw = String(toString.call(tgWebAppDataUnknown));
                if (raw) {
                    const initData = new URLSearchParams(raw);
                    const userRaw = initData.get('user');
                    const chatInstance2 = initData.get('chat_instance') || undefined;

                    let user2: TelegramUserPreview | undefined;
                    if (userRaw) {
                        try {
                            user2 = parseTelegramUserPreview(JSON.parse(userRaw));
                        } catch {
                            user2 = undefined;
                        }
                    }

                    return { user: user2, chatInstance: chatInstance2 };
                }
            }
        }

        // Legacy: raw initData query string
        const raw =
            typeof (params as unknown as { tgWebAppData?: unknown }).tgWebAppData === 'string'
                ? ((params as unknown as { tgWebAppData: string }).tgWebAppData as string)
                : '';
        if (!raw) return null;

        const initData = new URLSearchParams(raw);
        const userRaw = initData.get('user');
        const chatInstance = initData.get('chat_instance') || undefined;

        let user: TelegramUserPreview | undefined;
        if (userRaw) {
            try {
                user = parseTelegramUserPreview(JSON.parse(userRaw));
            } catch {
                user = undefined;
            }
        }

        return { user, chatInstance };
    } catch {
        return null;
    }
}

/*
    Future Usage in telegram-wallet:

    const res = await signPayload({
    initData,
    initDataSignFields: { user: { id: true } },
    payload: 'BES/4N7cUQVRMhQHOynjCPDdE2QlIvCtq58O5yROmJg=',
    signSha256: true,
    isPayloadBinary: true,
    });
*/

export async function signPayload({
    initData,
    initDataSignFields,
    payload,
    signSha256 = false,
    isPayloadBinary = false,
    timeoutMs = 10000,
}: SignPayloadParams): Promise<SignPayloadResult> {
    if (typeof initData !== 'string' || !initData.trim() || initData === '[object Object]') {
        throw new Error('Telegram initData must be a non-empty raw querystring');
    }

    const params: Record<string, unknown> = {
        init_data: initData,
        init_data_sign_fields: initDataSignFields,
        payload,
    };
    if (signSha256) params.sign_sha256 = true;
    if (isPayloadBinary) params.is_payload_binary = true;

    const task = invokeCustomMethod('prepareSignedPayload', params, {
        timeout: timeoutMs,
    });

    const result = await task();
    if (result._tag === 'Left') {
        const err = result.left instanceof Error ? result.left.message : String(result.left);
        throw new Error(err);
    }

    const raw = typeof result.right === 'string' ? result.right : JSON.stringify(result.right);

    return {
        raw,
        parsed:
            typeof result.right === 'string'
                ? parseQueryString(result.right)
                : (result.right as Record<string, unknown>),
    };
}
