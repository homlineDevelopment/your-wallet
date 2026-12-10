"use client";

import { useId, useState } from "react";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Legend, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import DashboardCard from "./DashboardCard";
import { inr, MOCK_PAYMENTS, PALETTE, PERIODS, type MockOverview, type Period } from "./mock-data";

const axis = { tick: { fontSize: 12, fill: "#6b7a74" }, axisLine: false, tickLine: false };
const moneyTooltip = (value: unknown) => inr(Number(value));
const tooltipStyle = { borderRadius: 12, border: "1px solid #eee" };
const chartDimensions = { width: 500, height: 256 };

export default function DashboardCharts({ overview }: { overview: MockOverview }) {
  const [period, setPeriod] = useState<Period>("Monthly");
  const [compactPie, setCompactPie] = useState(false);
  const gradientId = useId().replace(/:/g, "");
  const data = overview.series[period];
  const trend = data.map(d => ({ ...d, net: d.income - d.expense }));

  return <div className="grid min-w-0 gap-5 lg:grid-cols-2">
    <div className="min-w-0 lg:col-span-2">
      <DashboardCard title="Income vs Expenses" action={<div role="group" aria-label="Chart period" className="flex rounded-lg bg-paper p-1 text-xs">
        {PERIODS.map(p => <button type="button" key={p} onClick={() => setPeriod(p)} aria-pressed={p === period}
          className={`rounded-md px-2.5 py-1 transition ${p === period ? "bg-forest text-paper" : "text-forest/70 hover:text-forest"}`}>{p}</button>)}
      </div>}>
        <div className="h-72 min-w-0" role="img" aria-label={`Mock ${period.toLowerCase()} income and expenses comparison`}>
          <ResponsiveContainer width="100%" height="100%" minWidth={0} initialDimension={chartDimensions}>
            <BarChart data={data} barGap={4}>
              <CartesianGrid vertical={false} stroke="#0B3B2E15" /><XAxis dataKey="name" {...axis} />
              <YAxis {...axis} width={64} tickFormatter={v => `₹${Number(v) / 1000}k`} />
              <Tooltip formatter={moneyTooltip} contentStyle={tooltipStyle} /><Legend iconType="circle" />
              <Bar dataKey="income" name="Income" fill="#0B3B2E" radius={[6, 6, 0, 0]} isAnimationActive={false} />
              <Bar dataKey="expense" name="Expenses" fill="#B8913A" radius={[6, 6, 0, 0]} isAnimationActive={false} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </DashboardCard>
    </div>
    <DashboardCard title="Expenses by Category">
      <div className="h-64 min-w-0" role="img" aria-label="Mock expenses by category donut chart">
        <ResponsiveContainer width="100%" height="100%" minWidth={0} initialDimension={chartDimensions} onResize={width => setCompactPie(width < 360)}>
          <PieChart>
            <Pie data={overview.categories} dataKey="value" nameKey="name" innerRadius={compactPie ? 42 : 55} outerRadius={compactPie ? 72 : 90} paddingAngle={3} isAnimationActive={false}>
              {overview.categories.map((c, i) => <Cell key={c.name} fill={PALETTE[i]} />)}
            </Pie>
            <Tooltip formatter={moneyTooltip} contentStyle={tooltipStyle} />
            <Legend iconType="circle" layout={compactPie ? "horizontal" : "vertical"} align={compactPie ? "center" : "right"} verticalAlign={compactPie ? "bottom" : "middle"} wrapperStyle={{ fontSize: 12 }} />
          </PieChart>
        </ResponsiveContainer>
      </div>
    </DashboardCard>
    <DashboardCard title="Payment Methods">
      <div className="h-64 min-w-0" role="img" aria-label="Mock payment method percentages">
        <ResponsiveContainer width="100%" height="100%" minWidth={0} initialDimension={chartDimensions}>
          <BarChart data={MOCK_PAYMENTS} layout="vertical">
            <XAxis type="number" hide /><YAxis type="category" dataKey="name" {...axis} width={95} />
            <Tooltip formatter={value => `${value}%`} />
            <Bar dataKey="value" name="Share" radius={[0, 6, 6, 0]} isAnimationActive={false}>
              {MOCK_PAYMENTS.map((p, i) => <Cell key={p.name} fill={PALETTE[i]} />)}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </DashboardCard>
    <div className="min-w-0 lg:col-span-2">
      <DashboardCard title="Financial Trend (Net Savings)">
        <div className="h-64 min-w-0" role="img" aria-label={`Mock ${period.toLowerCase()} net savings trend`}>
          <ResponsiveContainer width="100%" height="100%" minWidth={0} initialDimension={chartDimensions}>
            <AreaChart data={trend}>
              <defs><linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#B8913A" stopOpacity={0.4} /><stop offset="100%" stopColor="#B8913A" stopOpacity={0} />
              </linearGradient></defs>
              <CartesianGrid vertical={false} stroke="#0B3B2E15" /><XAxis dataKey="name" {...axis} />
              <YAxis {...axis} width={64} tickFormatter={v => `₹${Number(v) / 1000}k`} />
              <Tooltip formatter={moneyTooltip} contentStyle={tooltipStyle} />
              <Area dataKey="net" name="Net" stroke="#B8913A" strokeWidth={2.5} fill={`url(#${gradientId})`} isAnimationActive={false} />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </DashboardCard>
    </div>
  </div>;
}
