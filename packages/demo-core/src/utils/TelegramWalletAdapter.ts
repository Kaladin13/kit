/**
 * Copyright (c) TonTech.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 *
 */

import { beginCell } from '@ton/core';
import type {
    ApiClient,
    Base64String,
    Hex,
    Network,
    PreparedSignData,
    ProofMessage,
    TransactionRequest,
    UserFriendlyAddress,
    WalletAdapter,
    WalletId,
} from '@ton/walletkit';
import { createWalletId } from '@ton/walletkit';

import type { TelegramLaunchContext } from '../types/wallet';

export type TelegramWalletAdapterConfig = {
    client: ApiClient;
    network: Network;
    /** Optional context derived from Telegram Mini App launch params. */
    context?: TelegramLaunchContext;
};

/**
 * TelegramWalletAdapter (stub)
 *
 * Starting ground for a Telegram Mini App wallet.
 *
 * For now this adapter is intentionally mocked: it provides stable identity
 * (address/publicKey) and implements required WalletAdapter methods.
 * Signing will be implemented later via Telegram TMA API.
 */
export class TelegramWalletAdapter implements WalletAdapter {
    readonly version = 'telegram';

    private client: ApiClient;
    private network: Network;
    private context?: TelegramLaunchContext;

    // WalletKit currently validates only very lightly; keep these values stable & valid.
    private address: UserFriendlyAddress;
    private publicKey: Hex;

    constructor(config: TelegramWalletAdapterConfig) {
        this.client = config.client;
        this.network = config.network;
        this.context = config.context;

        // Deterministic mock values based on Telegram user id, if present.
        const userId = this.context?.user?.id;
        const suffix = typeof userId === 'number' ? userId.toString(16).padStart(8, '0') : '00000000';

        // 32 bytes hex (64 chars) without 0x in demos, but WalletAdapter expects Hex (0x...).
        this.publicKey = `0x${'11'.repeat(28)}${suffix}` as Hex;

        // Valid friendly address string for WalletKit; does not need to match publicKey yet.
        // (Later we will derive address from an actual contract config.)
        this.address = 'EQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAM9c' as UserFriendlyAddress;
    }

    getPublicKey(): Hex {
        return this.publicKey;
    }

    getNetwork(): Network {
        return this.network;
    }

    getClient(): ApiClient {
        return this.client;
    }

    getAddress(_options?: { testnet?: boolean }): UserFriendlyAddress {
        return this.address;
    }

    getWalletId(): WalletId {
        return createWalletId(this.getNetwork(), this.getAddress());
    }

    async getStateInit(): Promise<Base64String> {
        // Placeholder stateInit so the method exists and returns a valid BOC.
        return beginCell().endCell().toBoc().toString('base64');
    }

    async getSignedSendTransaction(
        _input: TransactionRequest,
        _options?: {
            fakeSignature: boolean;
        },
    ): Promise<Base64String> {
        throw new Error('Telegram wallet signing is not implemented yet');
    }

    async getSignedSignData(
        _input: PreparedSignData,
        _options?: {
            fakeSignature: boolean;
        },
    ): Promise<Hex> {
        throw new Error('Telegram wallet signData is not implemented yet');
    }

    async getSignedTonProof(
        _input: ProofMessage,
        _options?: {
            fakeSignature: boolean;
        },
    ): Promise<Hex> {
        throw new Error('Telegram wallet tonProof is not implemented yet');
    }
}
