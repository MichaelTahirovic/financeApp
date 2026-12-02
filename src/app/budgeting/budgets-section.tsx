"use client";

import { useMemo, useState } from "react";
import CardAddToggle from "@/components/card-add-toggle";
import {
  cumulativeBudgetDeviation,
  formatCurrency,
  monthLabel,
  resolveMonthBudgets,
  shiftMonth,
} from "@/lib/finance/calculations";
import type { Budget, Expense, MonthlySnapshot, PurchaseType } from "@/types/finance";
import BudgetForm from "./budget-form";
import BudgetListItem from "./budget-list-item";

/**
 * Budgets card on the Budgeting page:
 * - Month switcher to inspect current and previous months' budgets (past months
 *   use archived `monthly_snapshots` when available, otherwise current limits
 *   against that month's expenses, and render read-only).
 * - Persistent all-time deviation counter next to the Total budget count
 *   showing how far cumulative spending has deviated from total budget over time.
 */
export default function BudgetsSection({
  currentMonth,
  budgets,
  expenses,
  types,
  snapshots,
  availableCashFlow,
}: {
  currentMonth: string;
  budgets: Budget[];
  expenses: Expense[];
  types: PurchaseType[];
  snapshots: MonthlySnapshot[];
  availableCashFlow: number;
}) {
  const [selectedMonth, setSelectedMonth] = useState(currentMonth);
  const [showDeviationInfo, setShowDeviationInfo] = useState(false);

  const isCurrentMonth = selectedMonth === currentMonth;

  // Build descending list of months from `currentMonth` back to the earliest
  // known month (at least 1 month back so previous-month navigation is always visible).
  const monthOptions = useMemo(() => {
    let earliest = shiftMonth(currentMonth, -1);

    for (const s of snapshots) {
      const m = s.month.slice(0, 7);
      if (m && m < earliest) earliest = m;
    }
    for (const e of expenses) {
      const m = e.occurred_on.slice(0, 7);
      if (m && m < earliest) earliest = m;
    }
    for (const b of budgets) {
      const m = b.created_at?.slice(0, 7);
      if (m && m < earliest) earliest = m;
    }
    if (selectedMonth < earliest) {
      earliest = selectedMonth;
    }

    const list: string[] = [];
    let cursor = currentMonth;
    let guard = 0;
    while (cursor >= earliest && guard < 120) {
      list.push(cursor);
      cursor = shiftMonth(cursor, -1);
      guard++;
    }
    return list;
  }, [currentMonth, snapshots, expenses, budgets, selectedMonth]);

  const { rows, totalLimit, totalSpent, fromSnapshot } = useMemo(
    () => resolveMonthBudgets(selectedMonth, currentMonth, budgets, expenses, snapshots),
    [selectedMonth, currentMonth, budgets, expenses, snapshots]
  );

  const cumulative = useMemo(
    () => cumulativeBudgetDeviation(currentMonth, budgets, expenses, snapshots),
    [currentMonth, budgets, expenses, snapshots]
  );

  const deviationTone =
    cumulative.deviation > 0
      ? "border-red-600/40 text-red-600"
      : cumulative.deviation < 0
        ? "border-green-600/40 text-green-600"
        : "border-gray-400/40 text-gray-500";

  const deviationLabel =
    cumulative.deviation > 0
      ? `+${formatCurrency(cumulative.deviation)} over`
      : cumulative.deviation < 0
        ? `-${formatCurrency(Math.abs(cumulative.deviation))} under`
        : "$0.00 on budget";

  return (
    <section className="rounded border">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-2">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-lg font-medium">Budgets</h2>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setSelectedMonth(shiftMonth(selectedMonth, -1))}
              aria-label="Previous month"
              className="rounded border px-2 py-0.5 text-xs hover:bg-neutral-100 dark:hover:bg-neutral-800"
            >
              ←
            </button>
            <select
              aria-label="Select budget month"
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              className="rounded border bg-background px-2 py-0.5 text-xs font-medium"
            >
              {monthOptions.map((m) => (
                <option key={m} value={m}>
                  {monthLabel(m)}
                  {m === currentMonth ? " (Current)" : ""}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => setSelectedMonth(shiftMonth(selectedMonth, 1))}
              disabled={isCurrentMonth}
              aria-label="Next month"
              className="rounded border px-2 py-0.5 text-xs hover:bg-neutral-100 disabled:opacity-30 dark:hover:bg-neutral-800"
            >
              →
            </button>
            {!isCurrentMonth && (
              <button
                type="button"
                onClick={() => setSelectedMonth(currentMonth)}
                className="rounded border px-2 py-0.5 text-xs text-gray-500 hover:text-black dark:hover:text-white"
              >
                Current
              </button>
            )}
          </div>
        </div>
        {isCurrentMonth && (
          <CardAddToggle title="Add Budget">
            <BudgetForm availableCashFlow={availableCashFlow} />
          </CardAddToggle>
        )}
      </div>

      {!isCurrentMonth && (
        <div className="border-b bg-neutral-50 px-4 py-1.5 text-xs text-gray-600 dark:bg-neutral-900 dark:text-gray-300">
          {fromSnapshot
            ? `Viewing archived budgets for ${monthLabel(selectedMonth)}.`
            : `Viewing ${monthLabel(selectedMonth)} (using current budget limits and purchases from that month).`}
        </div>
      )}

      <div className="px-4 py-2">
        {rows.length === 0 ? (
          <p className="py-1 text-sm text-gray-500">
            {isCurrentMonth ? "No budgets yet." : `No budgets recorded for ${monthLabel(selectedMonth)}.`}
          </p>
        ) : (
          <ul className="flex flex-col gap-2 py-1">
            {rows.map(({ budget, spent }) => (
              <BudgetListItem
                key={budget.id}
                budget={budget}
                spent={spent}
                expenses={expenses}
                types={types}
                month={selectedMonth}
                readonly={!isCurrentMonth}
                availableCashFlow={availableCashFlow}
              />
            ))}
          </ul>
        )}
      </div>

      <div className="border-t px-4 py-2">
        <div className="flex flex-wrap items-center justify-between gap-2 font-bold">
          <span>Total</span>
          <span className="flex flex-wrap items-center gap-2">
            <span>
              <span className={totalSpent > totalLimit ? "text-red-600" : ""}>
                {formatCurrency(totalSpent)}
              </span>
              {" / "}
              {formatCurrency(totalLimit)}
            </span>
            {cumulative.monthsCount > 0 && (
              <span className="inline-flex items-center gap-1">
                <span
                  className={`rounded border px-2 py-0.5 text-xs font-medium ${deviationTone}`}
                  title={`All-time spending (${formatCurrency(cumulative.totalSpent)}) vs. total budget (${formatCurrency(cumulative.totalBudget)}) across ${cumulative.monthsCount} ${cumulative.monthsCount === 1 ? "month" : "months"}`}
                >
                  All-time: {deviationLabel}
                </span>
                <button
                  type="button"
                  onClick={() => setShowDeviationInfo((v) => !v)}
                  aria-label="About all-time budget deviation"
                  aria-expanded={showDeviationInfo}
                  className="flex h-4 w-4 items-center justify-center rounded-full border border-gray-400 text-[10px] font-normal leading-none text-gray-500 hover:text-black dark:hover:text-white"
                >
                  i
                </button>
              </span>
            )}
          </span>
        </div>
        {showDeviationInfo && cumulative.monthsCount > 0 && (
          <p className="mt-1 text-xs font-normal text-gray-500">
            Cumulative spending of {formatCurrency(cumulative.totalSpent)} vs. total budget of{" "}
            {formatCurrency(cumulative.totalBudget)} across {cumulative.monthsCount}{" "}
            {cumulative.monthsCount === 1 ? "month" : "months"} (persists across month views).
          </p>
        )}
      </div>
    </section>
  );
}
