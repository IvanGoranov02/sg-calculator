import { auth } from "@/auth";
import { buildAccountExport, type Trading212ExportSource } from "@/lib/accountExport";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

function iso(value: Date | null | undefined): string | null {
  return value ? value.toISOString() : null;
}

function money(value: { toString(): string } | null | undefined): string | null {
  return value ? value.toString() : null;
}

export async function GET() {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) return Response.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      include: {
        accounts: { select: { provider: true, providerAccountId: true } },
        watchlistSymbols: { orderBy: { position: "asc" } },
        portfolioHoldings: { orderBy: { symbolYahoo: "asc" } },
        manualDividends: { orderBy: { paidOn: "asc" } },
        manualMonthlyValues: { orderBy: { month: "asc" } },
        accountSnapshots: { orderBy: { capturedAt: "asc" } },
        trading212Connection: true,
      },
    });
    if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });

    const trading212: Trading212ExportSource | null = user.trading212Connection
      ? {
          environment: user.trading212Connection.environment,
          accountId: user.trading212Connection.accountId,
          lastSyncAt: iso(user.trading212Connection.lastSyncAt),
          createdAt: user.trading212Connection.createdAt.toISOString(),
          dividendsCache: user.trading212Connection.dividendsCache,
          ordersCache: user.trading212Connection.ordersCache,
          apiKeyEnc: user.trading212Connection.apiKeyEnc,
          apiSecretEnc: user.trading212Connection.apiSecretEnc,
        }
      : null;

    const body = buildAccountExport({
      exportedAt: new Date().toISOString(),
      termsVersionAccepted: user.termsVersion,
      termsAcceptedAt: iso(user.termsAcceptedAt),
      profile: {
        id: user.id,
        name: user.name,
        email: user.email,
        emailVerified: iso(user.emailVerified),
        image: user.image,
      },
      signInProviders: user.accounts.map((account) => ({
        provider: account.provider,
        providerAccountId: account.providerAccountId,
      })),
      watchlist: user.watchlistSymbols.map((row) => ({
        symbol: row.symbol,
        position: row.position,
        createdAt: row.createdAt.toISOString(),
      })),
      holdings: user.portfolioHoldings.map((row) => ({
        symbolYahoo: row.symbolYahoo,
        symbolT212: row.symbolT212,
        quantity: row.quantity.toString(),
        avgPrice: row.avgPrice.toString(),
        currency: row.currency,
        brokerPrice: money(row.brokerPrice),
        source: row.source,
        updatedAt: row.updatedAt.toISOString(),
      })),
      manualDividends: user.manualDividends.map((row) => ({
        ticker: row.ticker,
        symbolYahoo: row.symbolYahoo,
        amount: row.amount.toString(),
        currency: row.currency,
        paidOn: row.paidOn.toISOString(),
        note: row.note,
        createdAt: row.createdAt.toISOString(),
      })),
      monthlyValues: user.manualMonthlyValues.map((row) => ({
        month: row.month,
        amount: row.amount.toString(),
        currency: row.currency,
        updatedAt: row.updatedAt.toISOString(),
      })),
      accountSnapshots: user.accountSnapshots.map((row) => ({
        totalValue: row.totalValue.toString(),
        currency: row.currency,
        capturedAt: row.capturedAt.toISOString(),
      })),
      trading212,
    });

    return new Response(JSON.stringify(body, null, 2), {
      status: 200,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": 'attachment; filename="vrozex-account.json"',
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    console.error("[legal] account export failed", error);
    return Response.json({ error: "Could not export the account." }, { status: 500 });
  }
}
