"use client";

import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from "recharts";

export type ChartPoint = { label: string; a: number; b?: number };

const fmtCompact = (v: number) => {
  const abs = Math.abs(v);
  const sign = v < 0 ? "-" : "";
  if (abs >= 1_000_000) return `${sign}R$ ${(abs / 1_000_000).toFixed(1).replace(".", ",")}M`;
  if (abs >= 1_000) return `${sign}R$ ${(abs / 1_000).toFixed(0)}k`;
  return `${sign}R$ ${abs.toFixed(0)}`;
};

const fmtBrl = (v: number) =>
  v.toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 2 });

interface InteractiveBarChartProps {
  data: ChartPoint[];
  aLabel: string;
  bLabel?: string;
  aColor?: string;
  bColor?: string;
  height?: number;
}

export function InteractiveBarChart({
  data,
  aLabel,
  bLabel,
  aColor = "#3080ff",
  bColor = "#059669",
  height = 260,
}: InteractiveBarChartProps) {
  const hasB = Boolean(bLabel);

  return (
    <div style={{ width: "100%", height }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 12, left: 4, bottom: 4 }} barGap={4}>
          <CartesianGrid strokeDasharray="3 3" stroke="#1f2c44" vertical={false} />
          <XAxis
            dataKey="label"
            tick={{ fill: "#8fa2be", fontSize: 11 }}
            axisLine={{ stroke: "#1f2c44" }}
            tickLine={false}
          />
          <YAxis
            tickFormatter={fmtCompact}
            tick={{ fill: "#8fa2be", fontSize: 11 }}
            axisLine={false}
            tickLine={false}
            width={72}
          />
          <Tooltip
            cursor={{ fill: "rgba(48, 128, 255, 0.08)" }}
            contentStyle={{
              backgroundColor: "#0e1726",
              border: "1px solid #24344f",
              borderRadius: 12,
              fontSize: 12,
              color: "#e5edf8",
              boxShadow: "0 12px 28px rgba(0,0,0,0.45)",
            }}
            labelStyle={{ color: "#e5edf8", fontWeight: 600, marginBottom: 4 }}
            formatter={(value: unknown, name: unknown) => [
              fmtBrl(Number(value ?? 0)),
              String(name ?? ""),
            ]}
          />
          {hasB && (
            <Legend
              wrapperStyle={{ fontSize: 11.5, color: "#b9c7dc", paddingTop: 8 }}
              iconType="circle"
            />
          )}
          <Bar dataKey="a" name={aLabel} fill={aColor} radius={[5, 5, 0, 0]} maxBarSize={38} />
          {hasB && (
            <Bar dataKey="b" name={bLabel} fill={bColor} radius={[5, 5, 0, 0]} maxBarSize={38} />
          )}
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
