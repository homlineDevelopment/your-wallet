"use client";

import { useState } from "react";
import { Activity } from "lucide-react";
import { chartMonths } from "@/lib/finance/report";
import { formatMoney, fromPaise, monthLabel, toPaise } from "@/lib/finance/money";
import type { ChartRange, MonthSummary } from "@/lib/finance/types";

/** Adapted finance-module chart; amounts stay exact, only SVG coordinates are numbers. */
export default function BalanceChart({ months, today }: { months: MonthSummary[]; today: string }) {
  const [range, setRange] = useState<ChartRange>("6M");
  const [selectedMonth, setSelectedMonth] = useState<string | null>(null);
  const candles = chartMonths(months, range, today);
  const selected = candles.find(row => row.month === selectedMonth) ?? candles.findLast(row => row.count > 0) ?? candles.at(-1);
  let minimum = BigInt(0), maximum = BigInt(0);
  if (candles.length) {
    minimum = toPaise(candles[0].low); maximum = toPaise(candles[0].high);
    for (const row of candles) { const low = toPaise(row.low), high = toPaise(row.high); if (low < minimum) minimum = low; if (high > maximum) maximum = high; }
  }
  const span = maximum - minimum || BigInt(10000);
  const padding = span * BigInt(12) / BigInt(100) || BigInt(1);
  const bottom = minimum - padding, top = maximum + padding;
  const y = (value: string) => 24 + Number((top - toPaise(value)) * BigInt(196000) / (top - bottom)) / 1000;
  const width = Math.max(640, 85 + candles.length * 42), plotWidth = width - 85;
  const step = plotWidth / Math.max(1, candles.length), bodyWidth = Math.min(26, step * 0.5);
  const ticks = Array.from({ length: 4 }, (_, i) => top - (top - bottom) * BigInt(i) / BigInt(3));
  const compact = (value: bigint) => new Intl.NumberFormat("en-IN", { notation: "compact", maximumFractionDigits: 1 }).format(Number(value) / 100);

  return <section aria-labelledby="balance-chart-title" className="overflow-hidden rounded-2xl border border-white/10 bg-zinc-900/70 p-4 shadow-xl backdrop-blur-md sm:p-6">
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
      <div><h2 id="balance-chart-title" className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider"><Activity size={16} className="text-emerald-400" />Balance History</h2><p className="mt-1 text-[11px] text-zinc-400">Monthly opening, closing, high and low recorded balances</p></div>
      <div role="group" aria-label="Chart date range" className="inline-flex rounded-xl border border-white/10 bg-white/[0.03] p-0.5">
        {(["6M", "1Y", "ALL"] as const).map(value => <button key={value} type="button" aria-pressed={range === value} onClick={() => { setRange(value); setSelectedMonth(null); }} className={`min-h-9 rounded-lg px-3 text-xs font-semibold transition ${range === value ? "bg-white/10 text-foreground" : "text-zinc-400 hover:text-zinc-200"}`}>{value}</button>)}
      </div>
    </div>
    {!months.length ? <div className="px-4 py-14 text-center"><Activity size={23} className="mx-auto mb-3 text-zinc-500" /><p className="text-sm text-zinc-300">No balance history yet</p><p className="mt-2 text-xs text-zinc-500">Your first transaction will generate the chart.</p></div> : <>
      {selected && <div aria-live="polite" className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/5 bg-black/40 px-3.5 py-2.5 font-mono text-[11px]">
        <span className="font-semibold uppercase">{monthLabel(selected.month)}{selected.count === 0 && <span className="ml-2 text-[10px] font-normal normal-case text-zinc-500">Unchanged</span>}</span>
        <div className="flex flex-wrap gap-x-3 gap-y-1">{([['Open', selected.open], ['High', selected.high], ['Low', selected.low], ['Close', selected.close]] as const).map(([label, value]) => <span key={label}><span className="mr-1 text-zinc-500">{label}:</span><span className={label === "High" ? "text-emerald-400" : label === "Low" ? "text-rose-400" : "text-zinc-200"}>{formatMoney(value)}</span></span>)}</div>
      </div>}
      <div className="overflow-x-auto rounded-xl border border-white/5 bg-black/30 p-2 sm:p-3">
        <svg role="group" aria-label="Monthly balance candlesticks" aria-describedby="balance-chart-hint" viewBox={`0 0 ${width} 260`} style={{ width, minWidth: "100%" }} className="h-64">
          {ticks.map((tick, i) => <g key={i}><line x1={65} x2={width - 20} y1={y(fromPaise(tick))} y2={y(fromPaise(tick))} stroke="rgba(255,255,255,0.06)" strokeDasharray="3 3" /><text x={57} y={y(fromPaise(tick)) + 4} textAnchor="end" className="fill-zinc-500 font-mono text-[10px]">₹{compact(tick)}</text></g>)}
          {bottom <= BigInt(0) && top >= BigInt(0) && <line x1={65} x2={width - 20} y1={y("0.00")} y2={y("0.00")} stroke="rgba(255,255,255,0.2)" strokeDasharray="2 3" />}
          {candles.map((row, index) => {
            const x = 65 + step * (index + 0.5), opening = y(row.open), closing = y(row.close);
            const color = toPaise(row.close) > toPaise(row.open) ? "#34d399" : toPaise(row.close) < toPaise(row.open) ? "#fb7185" : "#71717a";
            const label = `${monthLabel(row.month)}: opening ${formatMoney(row.open)}, high ${formatMoney(row.high)}, low ${formatMoney(row.low)}, closing ${formatMoney(row.close)}, ${row.count} transactions`;
            return <g key={row.month} id={`candle-${row.month}`} role="button" tabIndex={row.month === selected?.month ? 0 : -1} aria-label={label} aria-pressed={row.month === selected?.month}
              onMouseEnter={() => setSelectedMonth(row.month)} onFocus={() => setSelectedMonth(row.month)} onClick={() => setSelectedMonth(row.month)}
              onKeyDown={event => {
                if (event.key === "Enter" || event.key === " ") { event.preventDefault(); setSelectedMonth(row.month); }
                if (["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) {
                  event.preventDefault();
                  const nextIndex = event.key === "Home" ? 0 : event.key === "End" ? candles.length - 1 : Math.max(0, Math.min(candles.length - 1, index + (event.key === "ArrowRight" ? 1 : -1)));
                  const next = candles[nextIndex]; setSelectedMonth(next.month); document.getElementById(`candle-${next.month}`)?.focus();
                }
              }} className="cursor-pointer outline-none">
              <title>{label}</title>
              <rect x={x - step / 2} y={18} width={step} height={210} rx={4} fill={row.month === selected?.month ? "rgba(255,255,255,0.04)" : "transparent"} />
              <line x1={x} x2={x} y1={y(row.high)} y2={y(row.low)} stroke={color} strokeWidth={1.5} />
              <rect x={x - bodyWidth / 2} y={Math.min(opening, closing)} width={bodyWidth} height={Math.max(2, Math.abs(closing - opening))} rx={2} fill={color} opacity={row.count ? 0.9 : 0.5} />
              <text x={x} y={245} textAnchor="middle" className="fill-zinc-500 font-mono text-[10px]">{monthLabel(row.month)}</text>
            </g>;
          })}
        </svg>
      </div>
      <p id="balance-chart-hint" className="mt-3 text-[10px] leading-relaxed text-zinc-500">Select a candle for exact values. Keyboard: focus the chart and use arrow keys. Scroll within the chart for more months. Green: balance increased · Rose: decreased · Grey: unchanged.</p>
      <p className="mt-1.5 text-[10px] leading-relaxed text-zinc-600">Includes the opening balance carried from earlier records. Within a day, records are ordered by creation time, then ID. This is recorded cash flow, not investment performance.</p>
    </>}
  </section>;
}
