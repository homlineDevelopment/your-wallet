import { formatMoney } from "@/lib/finance/money";
import type { FinancialReport } from "@/lib/finance/types";
import { usePlanning } from "@/components/planning/PlanningProvider";

export default function FinancialCards({ report, bankId }: { report: FinancialReport; bankId: string }) {
  const { overview } = usePlanning();
  const balance = overview?.status === "ready" ? overview.data.balances.find(b => b.bank_id === bankId) : null;
  return <section data-ui="wallet-balance" aria-label="Wallet balance">
    <div><p data-ui="balance-label">Total balance</p><p data-ui="balance-amount" title={formatMoney(report.balance)}>{formatMoney(report.balance)}</p></div>
    {balance && <p data-ui="balance-note">{formatMoney(balance.reserved)} reserved for savings goals</p>}
  </section>;
}
