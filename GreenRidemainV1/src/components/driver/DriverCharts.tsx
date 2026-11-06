import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  PolarAngleAxis,
  RadialBar,
  RadialBarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

const CARPOOL_STATS = [
  { d: "Mon", carpooled: 8, trips: 4 },
  { d: "Tue", carpooled: 12, trips: 6 },
  { d: "Wed", carpooled: 14, trips: 7 },
  { d: "Thu", carpooled: 10, trips: 5 },
  { d: "Fri", carpooled: 16, trips: 8 },
  { d: "Sat", carpooled: 6, trips: 3 },
  { d: "Sun", carpooled: 4, trips: 2 },
];

const PASSENGERS = [
  { d: "W1", pax: 42 },
  { d: "W2", pax: 58 },
  { d: "W3", pax: 71 },
  { d: "W4", pax: 96 },
];

const MIX = [
  { name: "Solo", value: 18 },
  { name: "Shared (2)", value: 34 },
  { name: "Shared (3+)", value: 48 },
];

const CARBON = [
  { d: "Mon", saved: 2.1 },
  { d: "Tue", saved: 3.4 },
  { d: "Wed", saved: 4.0 },
  { d: "Thu", saved: 2.8 },
  { d: "Fri", saved: 5.2 },
  { d: "Sat", saved: 1.6 },
  { d: "Sun", saved: 0.9 },
];

const COLORS = ["oklch(0.72 0.14 220)", "oklch(0.68 0.16 200)", "oklch(0.62 0.17 158)"];

function TipBox({ active, payload, label }: { active?: boolean; payload?: Array<{ name: string; value: number; color: string }>; label?: string }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-xl border border-border/60 bg-card px-3 py-2 text-xs shadow-elegant">
      {label && <div className="mb-1 font-semibold">{label}</div>}
      {payload.map((p) => (
        <div key={p.name} className="flex items-center gap-2">
          <span className="h-2 w-2 rounded-full" style={{ background: p.color }} />
          <span className="text-muted-foreground">{p.name}</span>
          <span className="ml-auto font-semibold">{p.value}</span>
        </div>
      ))}
    </div>
  );
}

export function SharedCommutesChart() {
  return (
    <ResponsiveContainer width="100%" height={220}>
      <AreaChart data={CARPOOL_STATS} margin={{ top: 10, right: 8, left: -20, bottom: 0 }}>
        <defs>
          <linearGradient id="earnGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="oklch(0.68 0.16 200)" stopOpacity={0.55} />
            <stop offset="100%" stopColor="oklch(0.68 0.16 200)" stopOpacity={0} />
          </linearGradient>
        </defs>
        <CartesianGrid strokeDasharray="3 3" stroke="oklch(0.9 0 0 / 0.4)" vertical={false} />
        <XAxis dataKey="d" tickLine={false} axisLine={false} className="text-xs" />
        <YAxis tickLine={false} axisLine={false} className="text-xs" />
        <Tooltip content={<TipBox />} />
        <Area type="monotone" dataKey="carpooled" name="Students Carpooled" stroke="oklch(0.55 0.17 220)" strokeWidth={2.5} fill="url(#earnGrad)" />
      </AreaChart>
    </ResponsiveContainer>
  );
}

export const EarningsAreaChart = SharedCommutesChart;

export function TripsBarChart() {
  return (
    <ResponsiveContainer width="100%" height={200}>
      <BarChart data={CARPOOL_STATS} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="oklch(0.9 0 0 / 0.4)" vertical={false} />
        <XAxis dataKey="d" tickLine={false} axisLine={false} className="text-xs" />
        <YAxis tickLine={false} axisLine={false} className="text-xs" />
        <Tooltip content={<TipBox />} cursor={{ fill: "oklch(0.94 0.05 220 / 0.3)" }} />
        <Bar dataKey="trips" name="Trips" fill="oklch(0.62 0.17 158)" radius={[8, 8, 4, 4]} />
      </BarChart>
    </ResponsiveContainer>
  );
}

export function PassengersLineChart() {
  return (
    <ResponsiveContainer width="100%" height={200}>
      <LineChart data={PASSENGERS} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="oklch(0.9 0 0 / 0.4)" vertical={false} />
        <XAxis dataKey="d" tickLine={false} axisLine={false} className="text-xs" />
        <YAxis tickLine={false} axisLine={false} className="text-xs" />
        <Tooltip content={<TipBox />} />
        <Line type="monotone" dataKey="pax" name="Passengers" stroke="oklch(0.55 0.17 220)" strokeWidth={2.5} dot={{ r: 3 }} activeDot={{ r: 5 }} />
      </LineChart>
    </ResponsiveContainer>
  );
}

export function RideMixDonut() {
  return (
    <ResponsiveContainer width="100%" height={200}>
      <PieChart>
        <Pie data={MIX} innerRadius={52} outerRadius={78} paddingAngle={4} dataKey="value" stroke="none">
          {MIX.map((_, i) => (
            <Cell key={i} fill={COLORS[i]} />
          ))}
        </Pie>
        <Tooltip content={<TipBox />} />
      </PieChart>
    </ResponsiveContainer>
  );
}

export function CarbonSavedChart() {
  return (
    <ResponsiveContainer width="100%" height={200}>
      <BarChart data={CARBON} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="oklch(0.9 0 0 / 0.4)" vertical={false} />
        <XAxis dataKey="d" tickLine={false} axisLine={false} className="text-xs" />
        <YAxis tickLine={false} axisLine={false} className="text-xs" />
        <Tooltip content={<TipBox />} cursor={{ fill: "oklch(0.94 0.05 155 / 0.3)" }} />
        <Bar dataKey="saved" name="CO₂ saved (kg)" fill="oklch(0.6 0.17 158)" radius={[8, 8, 4, 4]} />
      </BarChart>
    </ResponsiveContainer>
  );
}

export function SuccessRadial({ value = 96 }: { value?: number }) {
  const data = [{ name: "success", value, fill: "oklch(0.6 0.17 158)" }];
  return (
    <ResponsiveContainer width="100%" height={180}>
      <RadialBarChart innerRadius="70%" outerRadius="100%" data={data} startAngle={90} endAngle={-270}>
        <PolarAngleAxis type="number" domain={[0, 100]} tick={false} />
        <RadialBar background dataKey="value" cornerRadius={12} />
      </RadialBarChart>
    </ResponsiveContainer>
  );
}