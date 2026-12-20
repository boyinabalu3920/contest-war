"use client";

import {
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
} from "recharts";
import { PieChart as PieChartIcon } from "lucide-react";

interface DecisionChartProps {
  eligible: number;
  ineligible: number;
  insufficient: number;
}

const COLORS = {
  eligible: "#059669",
  ineligible: "#DC2626",
  insufficient: "#D97706",
};

export function DecisionChart({
  eligible,
  ineligible,
  insufficient,
}: DecisionChartProps) {
  const total = eligible + ineligible + insufficient;

  if (total === 0) {
    return (
      <div className="flex h-64 flex-col items-center justify-center rounded-md border border-dashed text-center px-4">
        <PieChartIcon
          className="h-9 w-9 text-muted-foreground/50 mb-2"
          aria-hidden="true"
        />
        <p className="text-sm font-medium text-foreground">
          No verified analysis runs yet
        </p>
        <p className="mt-1 text-xs text-muted-foreground max-w-xs">
          Distribution updates automatically from real backend decisions stored
          in your analysis history.
        </p>
      </div>
    );
  }

  const data = [
    { name: "Eligible", value: eligible, color: COLORS.eligible },
    { name: "Ineligible", value: ineligible, color: COLORS.ineligible },
    {
      name: "Insufficient Info",
      value: insufficient,
      color: COLORS.insufficient,
    },
  ].filter((d) => d.value > 0);

  return (
    <div className="h-64 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie
            data={data}
            dataKey="value"
            nameKey="name"
            cx="50%"
            cy="46%"
            innerRadius={56}
            outerRadius={84}
            paddingAngle={3}
            strokeWidth={0}
          >
            {data.map((entry) => (
              <Cell key={entry.name} fill={entry.color} />
            ))}
          </Pie>
          <Tooltip
            formatter={(value: number, name: string) => [
              `${value} (${Math.round((value / total) * 100)}%)`,
              name,
            ]}
            contentStyle={{
              borderRadius: "8px",
              border: "1px solid hsl(var(--border))",
              backgroundColor: "hsl(var(--card))",
              color: "hsl(var(--foreground))",
              fontSize: "12px",
            }}
          />
          <Legend
            verticalAlign="bottom"
            height={32}
            iconType="circle"
            formatter={(value) => (
              <span className="text-xs text-foreground">{value}</span>
            )}
          />
        </PieChart>
      </ResponsiveContainer>
    </div>
  );
}
