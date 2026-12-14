/**
 * Shape of the account download. Secrets stay out: OAuth tokens and the
 * Trading 212 API key and secret are not part of the file.
 */

export type AccountExportProfile = {
  id: string;
  name: string | null;
  email: string | null;
  emailVerified: string | null;
  image: string | null;
};

export type Trading212ExportSource = {
  environment: string;
  accountId: string | null;
  lastSyncAt: string | null;
  createdAt: string;
  dividendsCache: unknown;
  ordersCache: unknown;
  apiKeyEnc?: string;
  apiSecretEnc?: string;
};

export type AccountExportInput = {
  exportedAt: string;
  termsVersionAccepted: string | null;
  termsAcceptedAt: string | null;
  profile: AccountExportProfile;
  signInProviders: { provider: string; providerAccountId: string }[];
  watchlist: { symbol: string; position: number; createdAt: string }[];
  holdings: {
    symbolYahoo: string;
    symbolT212: string | null;
    quantity: string;
    avgPrice: string;
    currency: string;
    brokerPrice: string | null;
    source: string;
    updatedAt: string;
  }[];
  manualDividends: {
    ticker: string;
    symbolYahoo: string | null;
    amount: string;
    currency: string;
    paidOn: string;
    note: string | null;
    createdAt: string;
  }[];
  monthlyValues: { month: string; amount: string; currency: string; updatedAt: string }[];
  accountSnapshots: { totalValue: string; currency: string; capturedAt: string }[];
  trading212: Trading212ExportSource | null;
};

export function trading212ForExport(source: Trading212ExportSource | null) {
  if (!source) return null;
  return {
    environment: source.environment,
    accountId: source.accountId,
    lastSyncAt: source.lastSyncAt,
    createdAt: source.createdAt,
    dividendsCache: source.dividendsCache,
    ordersCache: source.ordersCache,
    secretsIncluded: false,
  };
}

export function buildAccountExport(input: AccountExportInput) {
  return {
    format: "vrozex-account-export",
    version: 1,
    exportedAt: input.exportedAt,
    termsVersionAccepted: input.termsVersionAccepted,
    termsAcceptedAt: input.termsAcceptedAt,
    profile: input.profile,
    signInProviders: input.signInProviders,
    watchlist: input.watchlist,
    holdings: input.holdings,
    manualDividends: input.manualDividends,
    monthlyValues: input.monthlyValues,
    accountSnapshots: input.accountSnapshots,
    trading212: trading212ForExport(input.trading212),
    notIncluded: [
      "Trading 212 API key and secret (stored encrypted; revoke the key at Trading 212)",
      "Google OAuth access and refresh tokens",
    ],
  };
}
