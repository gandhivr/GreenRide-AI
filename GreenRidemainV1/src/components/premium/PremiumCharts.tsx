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

function Tip({
  active,
  payload,
  label,
}: {
  active?: boolean;
  payload?: Array<{ name: string; value: number; color: string }>;
  label?: string;
}) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-xl border border-border/60 bg-card/95 px-3 py-2 text-xs shadow-elegant backdrop-blur-md">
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

export function PremiumAreaChart({
  data,
  dataKeys,
  height = 240,
}: {
  data: Array<Record<string, number | string>>;
  dataKeys: { key: string; name: string; color: string }[];
  height?: number;
}) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <AreaChart data={data} margin={{ top: 10, right: 8, left: -20, bottom: 0 }}>
        <defs>
          {dataKeys.map((d) => (
            <linearGradient key={d.key} id={`grad-${d.key}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={d.color} stopOpacity={0.55} />
              <stop offset="100%" stopColor={d.color} stopOpacity={0} />
            </linearGradient>
          ))}
        </defs>
        <CartesianGrid strokeDasharray="3 3" stroke="oklch(0.9 0 0 / 0.35)" vertical={false} />
        <XAxis dataKey={Object.keys(data[0] || { d: "" })[0]} tickLine={false} axisLine={false} className="text-xs" />
        <YAxis tickLine={false} axisLine={false} className="text-xs" />
        <Tooltip content={<Tip />} />
        {dataKeys.map((d) => (
          <Area
            key={d.key}
            type="monotone"
            dataKey={d.key}
            name={d.name}
            stroke={d.color}
            strokeWidth={2.5}
            fill={`url(#grad-${d.key})`}
            animationDuration={900}
          />
        ))}
      </AreaChart>
    </ResponsiveContainer>
  );
}

export function PremiumBarChart({
  data,
  dataKey,
  color = "oklch(0.6 0.17 158)",
  height = 220,
}: {
  data: Array<Record<string, number | string>>;
  dataKey: string;
  color?: string;
  height?: number;
}) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
        <defs>
          <linearGradient id={`barGrad-${dataKey}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={color} stopOpacity={1} />
            <stop offset="100%" stopColor={color} stopOpacity={0.35} />
          </linearGradient>
        </defs>
        <CartesianGrid strokeDasharray="3 3" stroke="oklch(0.9 0 0 / 0.35)" vertical={false} />
        <XAxis dataKey={Object.keys(data[0] || { d: "" })[0]} tickLine={false} axisLine={false} className="text-xs" />
        <YAxis tickLine={false} axisLine={false} className="text-xs" />
        <Tooltip content={<Tip />} cursor={{ fill: "oklch(0.94 0.05 155 / 0.25)" }} />
        <Bar dataKey={dataKey} fill={`url(#barGrad-${dataKey})`} radius={[10, 10, 4, 4]} animationDuration={900} />
      </BarChart>
    </ResponsiveContainer>
  );
}

export function PremiumRadial({
  value,
  label,
  color = "oklch(0.6 0.17 158)",
  size = 180,
}: {
  value: number;
  label: string;
  color?: string;
  size?: number;
}) {
  const data = [{ name: label, value, fill: color }];
  const isSmall = size <= 125;
  const isMedium = size > 125 && size <= 155;

  const valueTextClass = isSmall
    ? "text-lg font-black tracking-tight leading-none"
    : isMedium
    ? "text-2xl font-black tracking-tight leading-none"
    : "text-3xl font-black tracking-tight leading-none";

  const labelTextClass = isSmall
    ? "text-[9px] font-bold uppercase tracking-wider text-muted-foreground mt-0.5"
    : "text-[10px] font-bold uppercase tracking-widest text-muted-foreground mt-1";

  return (
    <div className="relative flex items-center justify-center shrink-0" style={{ width: size, height: size }}>
      <ResponsiveContainer width="100%" height="100%">
        <RadialBarChart innerRadius="82%" outerRadius="98%" data={data} startAngle={90} endAngle={-270}>
          <PolarAngleAxis type="number" domain={[0, 100]} tick={false} />
          <RadialBar background={{ fill: "oklch(0.94 0.02 158 / 0.35)" }} dataKey="value" cornerRadius={10} animationDuration={1100} />
        </RadialBarChart>
      </ResponsiveContainer>
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center p-1">
        <div className={valueTextClass} style={{ color }}>{value}%</div>
        <div className={labelTextClass}>{label}</div>
      </div>
    </div>
  );
}

export function PremiumDonut({
  data,
  colors,
  height = 200,
}: {
  data: { name: string; value: number }[];
  colors: string[];
  height?: number;
}) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <PieChart>
        <Pie data={data} innerRadius={54} outerRadius={82} paddingAngle={4} dataKey="value" stroke="none" animationDuration={900}>
          {data.map((_, i) => (
            <Cell key={i} fill={colors[i % colors.length]} />
          ))}
        </Pie>
        <Tooltip content={<Tip />} />
      </PieChart>
    </ResponsiveContainer>
  );
}

export function PremiumLineChart({
  data,
  dataKey,
  color = "oklch(0.6 0.17 158)",
  height = 200,
}: {
  data: Array<Record<string, number | string>>;
  dataKey: string;
  color?: string;
  height?: number;
}) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <LineChart data={data} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="oklch(0.9 0 0 / 0.35)" vertical={false} />
        <XAxis dataKey={Object.keys(data[0] || { d: "" })[0]} tickLine={false} axisLine={false} className="text-xs" />
        <YAxis tickLine={false} axisLine={false} className="text-xs" />
        <Tooltip content={<Tip />} />
        <Line type="monotone" dataKey={dataKey} stroke={color} strokeWidth={2.5} dot={{ r: 3, fill: color }} activeDot={{ r: 6 }} animationDuration={900} />
      </LineChart>
    </ResponsiveContainer>
  );
}