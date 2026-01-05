/**
 * Copyright (c) TonTech.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 *
 */

import type { AccountStatus, Address, Cell, Contract, ContractProvider, Sender } from '@ton/core';
import { beginCell, contractAddress, Dictionary, SendMode } from '@ton/core';
import type { ApiClient } from '@ton/walletkit';
import { ParseStack } from '@ton/walletkit';

export type TgWalletConfig = {
    signatureAllowed: boolean;
    tgUserId: bigint;
    extensions: Dictionary<bigint, bigint>;
};

export type TgWalletOptions = {
    client: ApiClient;
    code: Cell;
    workchain: number;
};

export function tgWalletConfigToCell(config: TgWalletConfig): Cell {
    return beginCell()
        .storeBit(config.signatureAllowed)
        .storeUint(0, 32)
        .storeInt(config.tgUserId, 128)
        .storeDict(config.extensions, Dictionary.Keys.BigUint(256), Dictionary.Values.BigInt(1))
        .endCell();
}

export const Opcodes = {
    action_send_msg: 0x0ec3c86d,
    action_set_code: 0xad4de08e,
    action_extended_set_data: 0x1ff8ea0b,
    action_extended_add_extension: 0x02,
    action_extended_remove_extension: 0x03,
    action_extended_set_signature_auth_allowed: 0x04,
    auth_extension: 0x6578746e,
    auth_signed: 0x7369676e,
    auth_signed_internal: 0x73696e74,
};

export class TelegramWallet implements Contract {
    constructor(
        readonly client: ApiClient,
        readonly address: Address,
        readonly init?: { code: Cell; data: Cell },
    ) {}

    static createFromAddress(client: ApiClient, address: Address) {
        return new TelegramWallet(client, address);
    }

    static createFromConfig(config: TgWalletConfig, options: TgWalletOptions) {
        const data = tgWalletConfigToCell(config);
        const init = { code: options.code, data };
        return new TelegramWallet(options.client, contractAddress(options.workchain, init), init);
    }

    async sendDeploy(provider: ContractProvider, via: Sender, value: bigint) {
        await provider.internal(via, {
            value,
            sendMode: SendMode.PAY_GAS_SEPARATELY,
            body: beginCell().endCell(),
        });
    }

    async sendInternalSignedMessage(
        provider: ContractProvider,
        via: Sender,
        opts: {
            value: bigint;
            body: Cell;
        },
    ) {
        await provider.internal(via, {
            value: opts.value,
            sendMode: SendMode.PAY_GAS_SEPARATELY,
            body: beginCell().storeSlice(opts.body.beginParse()).endCell(),
        });
    }

    async sendInternalMessageFromExtension(
        provider: ContractProvider,
        via: Sender,
        opts: {
            value: bigint;
            body: Cell;
        },
    ) {
        await provider.internal(via, {
            value: opts.value,
            sendMode: SendMode.PAY_GAS_SEPARATELY,
            body: beginCell()
                .storeUint(Opcodes.auth_extension, 32)
                .storeUint(0, 64) // query id
                .storeSlice(opts.body.beginParse())
                .endCell(),
        });
    }

    async sendInternal(provider: ContractProvider, via: Sender, opts: Parameters<ContractProvider['internal']>[1]) {
        await provider.internal(via, opts);
    }

    async sendExternalSignedMessage(provider: ContractProvider, body: Cell) {
        await provider.external(body);
    }

    async sendExternal(provider: ContractProvider, body: Cell) {
        await provider.external(body);
    }

    get status(): Promise<AccountStatus> {
        return this.client.getAccountState(this.address.toString()).then((state) => state.status);
    }

    get publicKey(): Promise<bigint> {
        return this.client.runGetMethod(this.address.toString(), 'get_public_key').then((data) => {
            if (data.exitCode === 0) {
                const parsedStack = ParseStack(data.stack);
                if (parsedStack[0]?.type === 'int') {
                    return parsedStack[0].value;
                }
                throw new Error('Stack is not an int');
            }
            // Telegram wallet config does not store public key in data; return 0 for now.
            return 0n;
        });
    }

    get seqno(): Promise<number> {
        return this.client.runGetMethod(this.address.toString(), 'seqno').then((data) => {
            if (data.exitCode === 0) {
                const parsedStack = ParseStack(data.stack);
                if (parsedStack[0]?.type === 'int') {
                    return Number(parsedStack[0].value);
                }
                throw new Error('Stack is not an int');
            }
            return 0;
        });
    }

    get isSignatureAuthAllowed(): Promise<boolean> {
        return this.client.runGetMethod(this.address.toString(), 'is_signature_allowed').then((data) => {
            if (data.exitCode === 0) {
                const parsedStack = ParseStack(data.stack);
                if (parsedStack[0]?.type === 'int') {
                    return Boolean(parsedStack[0].value);
                }
                throw new Error('Stack is not an int');
            }
            return false;
        });
    }

    get tgUserId(): Promise<bigint> {
        return this.client.runGetMethod(this.address.toString(), 'get_subwallet_id').then((data) => {
            if (data.exitCode === 0) {
                const parsedStack = ParseStack(data.stack);
                if (parsedStack[0]?.type === 'int') {
                    return parsedStack[0].value;
                }
                throw new Error('Stack is not an int');
            }

            // Fallback to init data if available: signatureAllowed(1) + seqno(32) then tgUserId(128)
            if (this.init) {
                try {
                    return this.init.data
                        .asSlice()
                        .skip(1 + 32)
                        .loadIntBig(128);
                } catch {
                    return 0n;
                }
            }

            return 0n;
        });
    }
}
