import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

const CARBON = [
  { d: "Mon", saved: 0.9, driven: 0.4 },
  { d: "Tue", saved: 1.4, driven: 0.6 },
  { d: "Wed", saved: 1.1, driven: 0.5 },
  { d: "Thu", saved: 1.8, driven: 0.7 },
  { d: "Fri", saved: 2.2, driven: 0.9 },
  { d: "Sat", saved: 0.6, driven: 0.3 },
  { d: "Sun", saved: 0.4, driven: 0.2 },
];

const WEEK = [
  { d: "Mon", rides: 3 },
  { d: "Tue", rides: 4 },
  { d: "Wed", rides: 2 },
  { d: "Thu", rides: 5 },
  { d: "Fri", rides: 6 },
  { d: "Sat", rides: 2 },
  { d: "Sun", rides: 1 },
];

const SPLIT = [
  { name: "Green rides", value: 78 },
  { name: "Standard", value: 22 },
];

const COLORS = ["oklch(0.7 0.15 158)", "oklch(0.85 0.02 250)"];

function TipBox({ active, payload, label }: { active?: boolean; payload?: Array<{ name: string; value: number; color: string }>; label?: string }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-xl border border-border/60 bg-card px-3 py-2 text-xs shadow-elegant">
      <div className="mb-1 font-semibold">{label}</div>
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

export function CarbonAreaChart() {
  return (
    <ResponsiveContainer width="100%" height={220}>
      <AreaChart data={CARBON} margin={{ top: 10, right: 8, left: -20, bottom: 0 }}>
        <defs>
          <linearGradient id="carbonSaved" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="oklch(0.7 0.15 158)" stopOpacity={0.6} />
            <stop offset="100%" stopColor="oklch(0.7 0.15 158)" stopOpacity={0} />
          </linearGradient>
        </defs>
        <CartesianGrid strokeDasharray="3 3" stroke="oklch(0.9 0 0 / 0.4)" vertical={false} />
        <XAxis dataKey="d" tickLine={false} axisLine={false} stroke="currentColor" className="text-xs text-muted-foreground" />
        <YAxis tickLine={false} axisLine={false} stroke="currentColor" className="text-xs text-muted-foreground" />
        <Tooltip content={<TipBox />} />
        <Area type="monotone" dataKey="saved" name="CO₂ saved (kg)" stroke="oklch(0.55 0.17 158)" strokeWidth={2.5} fill="url(#carbonSaved)" />
        <Area type="monotone" dataKey="driven" name="Would emit (kg)" stroke="oklch(0.75 0.02 250)" strokeWidth={2} strokeDasharray="4 4" fill="transparent" />
      </AreaChart>
    </ResponsiveContainer>
  );
}

export function WeeklyRidesChart() {
  return (
    <ResponsiveContainer width="100%" height={200}>
      <BarChart data={WEEK} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="oklch(0.9 0 0 / 0.4)" vertical={false} />
        <XAxis dataKey="d" tickLine={false} axisLine={false} className="text-xs" />
        <YAxis tickLine={false} axisLine={false} className="text-xs" />
        <Tooltip content={<TipBox />} cursor={{ fill: "oklch(0.94 0.05 155 / 0.3)" }} />
        <Bar dataKey="rides" name="Rides" fill="oklch(0.6 0.17 158)" radius={[8, 8, 4, 4]} />
      </BarChart>
    </ResponsiveContainer>
  );
}

export function RideSplitDonut() {
  return (
    <ResponsiveContainer width="100%" height={200}>
      <PieChart>
        <Pie data={SPLIT} innerRadius={52} outerRadius={78} paddingAngle={4} dataKey="value" stroke="none">
          {SPLIT.map((_, i) => (
            <Cell key={i} fill={COLORS[i]} />
          ))}
        </Pie>
        <Tooltip content={<TipBox />} />
      </PieChart>
    </ResponsiveContainer>
  );
}