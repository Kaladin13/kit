/**
 * Copyright (c) TonTech.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 *
 */

import type {
    ConnectionRequestEvent,
    JSBridgeTransportFunction,
    StorageAdapter as KitStorageAdapter,
    SignDataRequestEvent,
    TransactionRequestEvent,
} from '@ton/walletkit';

export interface SavedWallet {
    id: string;
    name: string;
    address: string;
    publicKey: string;
    encryptedMnemonic?: string;
    ledgerConfig?: LedgerConfig;
    telegramContext?: TelegramLaunchContext;
    walletType: 'mnemonic' | 'signer' | 'ledger' | 'telegram';
    walletInterfaceType: 'signer' | 'mnemonic' | 'ledger' | 'telegram';
    version?: 'v5r1' | 'v4r2';
    network: 'mainnet' | 'testnet';
    createdAt: number;
    /** WalletKit wallet ID */
    kitWalletId?: string;
}

export type TelegramUserPreview = {
    id: number;
    username?: string;
    firstName?: string;
    lastName?: string;
    photoUrl?: string;
};

export type TelegramLaunchContext = {
    /** Telegram user derived from TMA launch params (if available). */
    user?: TelegramUserPreview;

    /** A stable string identifying chat instance (if available). */
    chatInstance?: string;
};

export type TelegramSignPayloadParams = {
    initData: string;
    initDataSignFields: Record<string, unknown>;
    payload: string;
    signSha256?: boolean;
    isPayloadBinary?: boolean;
    timeoutMs?: number;
};

export type TelegramSignPayloadResult = {
    raw: string;
    parsed: Record<string, unknown>;
};

export type TelegramEnv = {
    /** Returns true when the app is running inside Telegram Mini App runtime. */
    isInsideTma: () => boolean | Promise<boolean>;

    /** Returns a small, serializable subset of TMA launch params needed by demo-core. */
    getLaunchContext: () => TelegramLaunchContext | null;

    /** Returns initData as querystring (web only). */
    getInitData?: () => string | null;

    /** Signs payload via Telegram (web only). */
    signPayload?: (params: TelegramSignPayloadParams) => Promise<TelegramSignPayloadResult>;
};

export interface AuthState {
    auth: {
        currentPassword?: string;
        passwordHash?: number[];
        isPasswordSet?: boolean;
        isUnlocked?: boolean;
        persistPassword?: boolean;
        holdToSign?: boolean;
        useWalletInterfaceType?: 'signer' | 'mnemonic' | 'ledger' | 'telegram';
        ledgerAccountNumber?: number;
    };
}

export interface PreviewTransaction {
    id: string;
    messageHash: string;
    type: 'send' | 'receive';
    amount: string;
    address: string;
    timestamp: number;
    status: 'pending' | 'confirmed' | 'failed';
    traceId?: string;
    externalMessageHash?: string;
}

export interface DisconnectNotification {
    walletAddress: string;
    reason?: string;
    timestamp: number;
}

export interface QueueRequestBase {
    id: string;
    timestamp: number;
    expiresAt: number;
}

export interface QueuedRequestConnect {
    type: 'connect';
    request: ConnectionRequestEvent;
}

export interface QueuedRequestTransaction {
    type: 'transaction';
    request: TransactionRequestEvent;
}

export interface QueuedRequestSignData {
    type: 'signData';
    request: SignDataRequestEvent;
}

export type QueuedRequestData = QueuedRequestConnect | QueuedRequestTransaction | QueuedRequestSignData;

export type QueuedRequest = QueueRequestBase & QueuedRequestData;

export interface RequestQueue {
    items: QueuedRequest[];
    currentRequestId?: string;
    isProcessing: boolean;
}

export interface LedgerConfig {
    publicKey: string;
    path: number[];
    walletId: number;
    version: string;
    network: string;
    workchain: number;
    accountIndex: number;
}

export interface WalletKitConfig {
    storage?: KitStorageAdapter;
    jsBridgeTransport?: JSBridgeTransportFunction;
    disableHttpBridge?: boolean;
    disableNetworkSend?: boolean;
    bridgeUrl?: string;
    tonApiKeyMainnet?: string;
    tonApiKeyTestnet?: string;

    /** Optional Telegram Mini App integration (web only). */
    telegram?: TelegramEnv;
}
