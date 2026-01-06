/**
 * Copyright (c) TonTech.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 *
 */

import type { StateInit } from '@ton/core';
import { Address, beginCell, Cell, internal, loadStateInit, SendMode, storeMessage, storeStateInit } from '@ton/core';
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
    Network,
} from '@ton/walletkit';
import {
    CallForSuccess,
    createWalletId,
    ERROR_CODES,
    FakeSignature,
    formatWalletAddress,
    HexToUint8Array,
    WalletKitError,
} from '@ton/walletkit';
import { Dictionary } from '@ton/core';

import type { TelegramEnv, TelegramLaunchContext } from '../types/wallet';
import { TelegramWallet } from '../contract/TgWallet';
import { TgWalletCodeCell } from '../contract/TgWallet.source';
import { ActionSendMsg, packActionsList } from '../contract/actions';

function decodeBase64UrlToBuffer(data: string): Buffer {
    if (typeof data !== 'string' || !data) {
        throw new Error('Invalid base64url: expected non-empty string');
    }
    if (typeof Buffer === 'undefined') {
        throw new Error('Buffer is not available in this environment');
    }

    // Convert base64url to base64 and add padding.
    const base64 = data.replace(/\s+/g, '').replace(/-/g, '+').replace(/_/g, '/');
    const padLen = base64.length % 4;
    const padded = padLen ? base64 + '='.repeat(4 - padLen) : base64;
    return Buffer.from(padded, 'base64');
}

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
    private tgUserId: bigint;

    readonly walletContract: TelegramWallet;

    // WalletKit currently validates only very lightly; keep these values stable & valid.
    // private address: UserFriendlyAddress;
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

        this.tgUserId = BigInt(tgUserId);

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

        // this.address = formatWalletAddress(
        //     this.walletContract.address,
        //     this.network.chainId === Network.testnet().chainId,
        // ) as UserFriendlyAddress;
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

    getAddress(options?: { testnet?: boolean }): UserFriendlyAddress {
        return formatWalletAddress(this.walletContract.address, options?.testnet);
    }

    getWalletId(): WalletId {
        return createWalletId(this.getNetwork(), this.getAddress());
    }

    /**
     * Get current sequence number
     */
    async getSeqno(): Promise<number> {
        return await this.walletContract.seqno;
        // return 0;
    }

    async getStateInit(): Promise<Base64String> {
        if (!this.walletContract.init) {
            throw new Error('Telegram wallet contract not properly initialized');
        }

        const stateInit = beginCell().store(storeStateInit(this.walletContract.init)).endCell();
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
        // const ext = external({
        //     to: this.walletContract.address,
        //     init: this.walletContract.init,
        //     body: beginCell().endCell(),
        // });
        // return beginCell().store(storeMessage(ext)).endCell().toBoc().toString('base64');

        const actions = packActionsList(
            _input.messages.map((m) => {
                let bounce = true;
                const parsedAddress = Address.parseFriendly(m.address);
                if (parsedAddress.isBounceable === false) {
                    bounce = false;
                }

                const msg = internal({
                    to: m.address,
                    value: BigInt(m.amount),
                    bounce: bounce,
                    extracurrency: m.extraCurrency
                        ? Object.fromEntries(Object.entries(m.extraCurrency).map(([k, v]) => [Number(k), BigInt(v)]))
                        : undefined,
                });

                if (m.payload) {
                    try {
                        msg.body = Cell.fromBase64(m.payload);
                    } catch (error) {
                        throw WalletKitError.fromError(
                            ERROR_CODES.CONTRACT_VALIDATION_FAILED,
                            'Failed to parse transaction payload',
                            error,
                        );
                    }
                }

                if (m.stateInit) {
                    try {
                        msg.init = loadStateInit(Cell.fromBase64(m.stateInit).asSlice());
                    } catch (error) {
                        throw WalletKitError.fromError(
                            ERROR_CODES.CONTRACT_VALIDATION_FAILED,
                            'Failed to parse state init',
                            error,
                        );
                    }
                }
                return new ActionSendMsg(SendMode.PAY_GAS_SEPARATELY + SendMode.IGNORE_ERRORS, msg);
            }),
        );

        let seqno = 0;
        try {
            seqno = await CallForSuccess(async () => this.getSeqno(), 5, 1000);
        } catch (_) {
            //
        }

        const tgUserId = this.tgUserId;

        const bodyTg = await this.createBodyTelegramMessage(seqno, tgUserId, actions);

        const ext = external({
            to: this.walletContract.address,
            init: this.walletContract.init,
            body: bodyTg,
        });
        return beginCell().store(storeMessage(ext)).endCell().toBoc().toString('base64');
    }

    async getSignedSignData(
        _input: PreparedSignData,
        _options?: {
            fakeSignature: boolean;
        },
    ): Promise<Hex> {
        // // This is where Telegram signing should be integrated.
        // // The adapter must NOT import @tma.js/* directly (demo-core is shared).
        // // Instead, demo-wallet injects an implementation via WalletKitConfig.telegram.signPayload.
        // const env = this.telegramEnv;
        // if (!env?.signPayload || !env.getInitData) {
        //     throw new Error('Telegram signing environment is not configured');
        // }

        // const initData = env.getInitData();
        // if (!initData) {
        //     throw new Error('Telegram initData is missing');
        // }

        // // TODO: build the correct payload to sign (likely a base64 of bytes).
        // // For now this shows how to call into the injected web implementation.
        // await env.signPayload({
        //     initData,
        //     initDataSignFields: { user: { id: true } },
        //     payload: _input.hash,
        //     signSha256: false,
        //     isPayloadBinary: false,
        // });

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

    async createBodyTelegramMessage(seqno: number, tgUserId: bigint, actionsList: Cell) {
        const Opcodes = {
            auth_signed: 0x7369676e,
        };

        const payloadForTma = beginCell().storeUint(seqno, 32).storeSlice(actionsList.asSlice());
        const payloadHash = payloadForTma.asCell().hash().toString('base64');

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
        const signedResult = await env.signPayload({
            initData,
            initDataSignFields: { user: { id: true } },
            payload: payloadHash,
            signSha256: false,
            isPayloadBinary: true,
        });

        /*
        const resutFromTgJson: TgResponseInput = {
  init_data: {
    user: {
      id: 964514710,
    },
  },
  payload: "BES/4N7cUQVRMhQHOynjCPDdE2QlIvCtq58O5yROmJg=",
  auth_date: "1767525365",
  signature:
    "xw6ZVgeXOtjZfdZujKib9b_Y9rlQS3b3QJbwqLHt27jx6dRevkVv3znLTBrwySS44A4PejyoVaSlb9WByjW9DA",
  hash: "e47e81dcb4b66651681ece62f878ffb57ca0baa2c8f5b941675ba72a8544fe01",
};
        */

        const authDate = signedResult.parsed.auth_date as string;
        const tgSign = signedResult.parsed.signature as string;

        const actualSignature = decodeBase64UrlToBuffer(tgSign);

        const tgMessage = beginCell()
            .storeUint(Opcodes.auth_signed, 32)
            .storeInt(tgUserId, 128) // user id
            .storeUint(parseInt(authDate), 32) // auth date
            .storeBuffer(actualSignature) // 128 + 32 + 512
            .storeSlice(payloadForTma.asSlice());

        // const payload = beginCell()
        //     .storeUint(Opcodes.auth_signed, 32)
        //     .storeUint(tgUserId, 32)
        //     .storeUint(expireAt, 32)
        //     .storeUint(seqno, 32) // seqno
        //     .storeSlice(actionsList.beginParse())
        //     .endCell();

        // const signingData = payload.hash();
        // const signature = options.fakeSignature ? FakeSignature(signingData) : await this.sign(signingData);

        return tgMessage.asCell();
    }
}
