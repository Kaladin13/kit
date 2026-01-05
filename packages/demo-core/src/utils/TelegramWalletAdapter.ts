/**
 * Copyright (c) TonTech.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 *
 */

import type { StateInit } from '@ton/core';
import { beginCell, storeMessage, storeStateInit } from '@ton/core';
import { external } from '@ton/core';
import type {
    ApiClient,
    Base64String,
    Hex,
    PreparedSignData,
    ProofMessage,
    TransactionRequest,
    UserFriendlyAddress,
    WalletAdapter,
    WalletId,
} from '@ton/walletkit';
import { createWalletId, formatWalletAddress, Network } from '@ton/walletkit';
import { Dictionary } from '@ton/core';

import type { TelegramEnv, TelegramLaunchContext } from '../types/wallet';
import { TelegramWallet } from '../contract/TgWallet';
import { TgWalletCodeCell } from '../contract/TgWallet.source';

export type TelegramWalletAdapterConfig = {
    client: ApiClient;
    network: Network;
    /** Optional context derived from Telegram Mini App launch params. */
    context?: TelegramLaunchContext;
    /** Optional Telegram environment injected from the web app. */
    telegramEnv?: TelegramEnv;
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
    private telegramEnv?: TelegramEnv;

    readonly walletContract: TelegramWallet;

    // WalletKit currently validates only very lightly; keep these values stable & valid.
    private address: UserFriendlyAddress;
    private publicKey: Hex;

    constructor(config: TelegramWalletAdapterConfig) {
        this.client = config.client;
        this.network = config.network;
        this.context = config.context;
        this.telegramEnv = config.telegramEnv;

        const tgUserId = this.context?.user?.id;
        if (typeof tgUserId !== 'number') {
            throw new Error('Telegram wallet requires Telegram user id');
        }

        this.walletContract = TelegramWallet.createFromConfig(
            {
                signatureAllowed: true,
                tgUserId: BigInt(tgUserId),
                extensions: Dictionary.empty(),
            },
            {
                client: this.client,
                code: TgWalletCodeCell,
                workchain: 0,
            },
        );

        // Deterministic mock publicKey based on Telegram user id.
        const suffix = tgUserId.toString(16).padStart(8, '0');

        // 32 bytes hex (64 chars) without 0x in demos, but WalletAdapter expects Hex (0x...).
        this.publicKey = `0x${'11'.repeat(28)}${suffix}` as Hex;

        this.address = formatWalletAddress(
            this.walletContract.address,
            this.network.chainId === Network.testnet().chainId,
        ) as UserFriendlyAddress;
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
        if (!this.walletContract.init) {
            throw new Error('Telegram wallet contract not properly initialized');
        }

        const stateInit = beginCell()
            .store(storeStateInit(this.walletContract.init as unknown as StateInit))
            .endCell();
        return stateInit.toBoc().toString('base64');
    }

    async getSignedSendTransaction(
        _input: TransactionRequest,
        _options?: {
            fakeSignature: boolean;
        },
    ): Promise<Base64String> {
        // TODO: implement proper message body creation for Telegram wallet contract.
        // This placeholder returns a valid external message BOC with empty body.
        const ext = external({
            to: this.walletContract.address,
            init: this.walletContract.init,
            body: beginCell().endCell(),
        });
        return beginCell().store(storeMessage(ext)).endCell().toBoc().toString('base64');
    }

    async getSignedSignData(
        _input: PreparedSignData,
        _options?: {
            fakeSignature: boolean;
        },
    ): Promise<Hex> {
        // This is where Telegram signing should be integrated.
        // The adapter must NOT import @tma.js/* directly (demo-core is shared).
        // Instead, demo-wallet injects an implementation via WalletKitConfig.telegram.signPayload.
        const env = this.telegramEnv;
        if (!env?.signPayload || !env.getInitData) {
            throw new Error('Telegram signing environment is not configured');
        }

        const initData = env.getInitData();
        if (!initData) {
            throw new Error('Telegram initData is missing');
        }

        // TODO: build the correct payload to sign (likely a base64 of bytes).
        // For now this shows how to call into the injected web implementation.
        await env.signPayload({
            initData,
            initDataSignFields: { user: { id: true } },
            payload: _input.hash,
            signSha256: false,
            isPayloadBinary: false,
        });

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
