/**
 * Copyright (c) TonTech.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 *
 */

import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth, useWallet } from '@ton/demo-core';

import { Layout, Button, ImportWallet, CreateWallet, LedgerSetup } from '../components';
import { NetworkSelector } from '../components/NetworkSelector';
import { useTonWallet } from '../hooks';

import { getLaunchContext, isInsideTma } from '@/lib/telegram';

type SetupTab = 'create' | 'import' | 'ledger' | 'telegram';

export const SetupWallet: React.FC = () => {
    const [activeTab, setActiveTab] = useState<SetupTab>('create');
    const [error, setError] = useState('');
    const [isLoading, setIsLoading] = useState(false);
    const [telegramNetwork, setTelegramNetwork] = useState<'mainnet' | 'testnet'>('mainnet');
    const [insideTma, setInsideTma] = useState(false);

    const navigate = useNavigate();
    const { createLedgerWallet, importWallet } = useTonWallet();
    const { setUseWalletInterfaceType } = useAuth();
    const { hasWallet, createTelegramWallet } = useWallet();

    const handleCreateWallet = async (mnemonic: string[], network: 'mainnet' | 'testnet') => {
        setError('');
        setIsLoading(true);

        try {
            setUseWalletInterfaceType('mnemonic');
            await importWallet(mnemonic, 'v5r1', network);
            navigate('/wallet');
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Failed to create wallet');
        } finally {
            setIsLoading(false);
        }
    };

    const handleImportWallet = async (
        mnemonicArray: string[],
        interfaceType: 'signer' | 'mnemonic',
        version?: 'v5r1' | 'v4r2',
        network?: 'mainnet' | 'testnet',
    ) => {
        setError('');
        setIsLoading(true);

        try {
            if (mnemonicArray.length !== 12 && mnemonicArray.length !== 24) {
                throw new Error('Mnemonic must be 12 or 24 words');
            }

            setUseWalletInterfaceType(interfaceType);
            await importWallet(mnemonicArray, version, network);
            navigate('/wallet');
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Failed to import wallet');
        } finally {
            setIsLoading(false);
        }
    };

    const handleCreateLedgerWallet = async (network: 'mainnet' | 'testnet') => {
        setError('');
        setIsLoading(true);

        try {
            setUseWalletInterfaceType('ledger');
            await createLedgerWallet(network);
            navigate('/wallet');
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Failed to create Ledger wallet');
        } finally {
            setIsLoading(false);
        }
    };

    const handleCreateTelegramWallet = async () => {
        setError('');
        setIsLoading(true);

        try {
            setUseWalletInterfaceType('telegram');
            await createTelegramWallet(undefined, telegramNetwork);
            navigate('/wallet');
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Failed to create Telegram wallet');
        } finally {
            setIsLoading(false);
        }
    };

    const tabs: { id: SetupTab; label: string }[] = [
        { id: 'create', label: 'New' },
        { id: 'import', label: 'Import' },
        { id: 'ledger', label: 'Ledger' },
        { id: 'telegram', label: 'Telegram' },
    ];

    const telegramContext = getLaunchContext();
    useEffect(() => {
        let cancelled = false;

        (async () => {
            try {
                const isTma = await isInsideTma();
                if (!cancelled) setInsideTma(isTma);
            } catch {
                if (!cancelled) setInsideTma(false);
            }
        })();

        return () => {
            cancelled = true;
        };
    }, []);

    const headerAction = hasWallet ? (
        <Button data-testid="go-to-dashboard" onClick={() => navigate('/wallet')} size="sm" variant="secondary">
            Dashboard
        </Button>
    ) : undefined;

    return (
        <Layout title="Setup Wallet" headerAction={headerAction}>
            <div className="space-y-4">
                {/* Tab Navigation */}
                <div className="flex bg-gray-200 rounded-lg p-1">
                    {tabs.map((tab) => (
                        <button
                            key={tab.id}
                            onClick={() => {
                                setActiveTab(tab.id);
                                setError('');
                            }}
                            className={`flex-1 px-4 py-2 text-sm font-medium rounded-md transition-all ${
                                activeTab === tab.id
                                    ? 'bg-white text-gray-900 shadow-sm'
                                    : 'text-gray-600 hover:text-gray-900'
                            }`}
                            data-testid={`tab-${tab.id}`}
                        >
                            {tab.label}
                        </button>
                    ))}
                </div>

                {/* Tab Content */}
                <div>
                    {activeTab === 'create' && (
                        <CreateWallet onConfirm={handleCreateWallet} isLoading={isLoading} error={error} />
                    )}

                    {activeTab === 'import' && (
                        <ImportWallet
                            onImport={handleImportWallet}
                            onBack={() => navigate('/')}
                            isLoading={isLoading}
                            error={error}
                        />
                    )}

                    {activeTab === 'ledger' && (
                        <LedgerSetup
                            onConnect={handleCreateLedgerWallet}
                            onBack={() => navigate('/')}
                            isLoading={isLoading}
                            error={error}
                        />
                    )}

                    {activeTab === 'telegram' && (
                        <div className="space-y-4">
                            <div className="text-center">
                                <h2 className="text-xl font-bold text-gray-900">Telegram Wallet</h2>
                                <p className="mt-1 text-xs text-gray-600">
                                    Create a wallet using Telegram Mini App context.
                                </p>
                            </div>

                            <div className="bg-white rounded-lg shadow-md border border-gray-200 p-4">
                                <div className="space-y-4">
                                    <div className="space-y-2 bg-gray-50 rounded-lg p-3">
                                        <NetworkSelector
                                            value={telegramNetwork}
                                            onChange={setTelegramNetwork}
                                            compact
                                        />

                                        {insideTma && telegramContext?.user ? (
                                            <div className="text-xs text-gray-700">
                                                <div className="flex items-center justify-between">
                                                    <span className="font-medium text-gray-700">User</span>
                                                    <div className="flex items-center gap-2">
                                                        {telegramContext.user.photoUrl ? (
                                                            <img
                                                                src={telegramContext.user.photoUrl}
                                                                alt="Telegram profile"
                                                                className="w-6 h-6 rounded-full object-cover border border-gray-200"
                                                            />
                                                        ) : (
                                                            <div className="w-6 h-6 rounded-full bg-gray-200 border border-gray-200" />
                                                        )}
                                                        <span className="text-gray-900">
                                                            {telegramContext.user.username
                                                                ? `@${telegramContext.user.username}`
                                                                : `${telegramContext.user.firstName || ''} ${
                                                                      telegramContext.user.lastName || ''
                                                                  }`.trim() || `id:${telegramContext.user.id}`}
                                                        </span>
                                                    </div>
                                                </div>
                                                <div className="flex items-center justify-between mt-1">
                                                    <span className="font-medium text-gray-700">User ID</span>
                                                    <span className="text-gray-900">{telegramContext.user.id}</span>
                                                </div>
                                                {telegramContext.chatInstance && (
                                                    <div className="flex items-center justify-between mt-1">
                                                        <span className="font-medium text-gray-700">Chat Instance</span>
                                                        <span className="text-gray-900 font-mono">
                                                            {telegramContext.chatInstance}
                                                        </span>
                                                    </div>
                                                )}
                                            </div>
                                        ) : insideTma ? (
                                            <div className="text-xs text-gray-700">
                                                <div className="bg-yellow-50 border border-yellow-200 rounded-md p-3">
                                                    <h3 className="text-xs font-medium text-yellow-800 mb-1">
                                                        Telegram context missing
                                                    </h3>
                                                    <p className="text-xs text-yellow-700">
                                                        Connected to Telegram Mini App, but user data is not available
                                                        in launch params.
                                                    </p>
                                                </div>
                                            </div>
                                        ) : (
                                            <div className="text-xs text-gray-700">
                                                <div className="bg-yellow-50 border border-yellow-200 rounded-md p-3">
                                                    <h3 className="text-xs font-medium text-yellow-800 mb-1">
                                                        Open in TMA
                                                    </h3>
                                                    <p className="text-xs text-yellow-700">
                                                        This wallet type requires running inside a Telegram Mini App.
                                                    </p>
                                                </div>
                                            </div>
                                        )}
                                    </div>

                                    <div className="flex space-x-3">
                                        <Button
                                            variant="secondary"
                                            onClick={() => navigate('/')}
                                            className="flex-1"
                                            disabled={isLoading}
                                        >
                                            Cancel
                                        </Button>
                                        <Button
                                            onClick={handleCreateTelegramWallet}
                                            isLoading={isLoading}
                                            className="flex-1"
                                            disabled={!insideTma}
                                        >
                                            Continue
                                        </Button>
                                    </div>

                                    {error && <div className="text-red-600 text-xs text-center">{error}</div>}
                                </div>
                            </div>
                        </div>
                    )}
                </div>
            </div>
        </Layout>
    );
};
