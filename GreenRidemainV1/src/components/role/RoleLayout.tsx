import { Link, Outlet, useRouterState } from "@tanstack/react-router";
import * as Icons from "lucide-react";
import { Leaf, Search, Bell, Sun, Moon, ChevronDown, LogOut, Menu } from "lucide-react";
import { createContext, useContext, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Sheet, SheetContent, SheetTrigger, SheetTitle } from "@/components/ui/sheet";
import type { NavItem } from "@/lib/greenride-data";
import { ROLES, type Role } from "@/lib/greenride-roles";
import { cn } from "@/lib/utils";

import { apiRequest } from "@/lib/ride-api";
type Member = { fullName: string; role: string; isVerified: boolean };
const MemberContext = createContext<Member | null>(null);
function useConfig(role: Role) {
  const member = useContext(MemberContext);
  const name = member?.fullName || "Account";
  return {
    ...ROLES[role],
    identity: {
      name,
      sub: member?.role || "",
      initials: name
        .split(" ")
        .map((n) => n[0])
        .slice(0, 2)
        .join(""),
      trust: member?.isVerified ? "Email verified" : "",
    },
  };
}
async function signOut() {
  try {
    await apiRequest("/auth/logout", "POST");
  } catch {
    // Local credentials are cleared even when the server cannot be reached.
  } finally {
    ["accessToken", "refreshToken", "token", "authToken", "user", "userRole"].forEach((k) =>
      localStorage.removeItem(k),
    );
    window.location.assign("/login");
  }
}
function Icon({ name, className }: { name: string; className?: string }) {
  const C = (Icons as unknown as Record<string, React.ComponentType<{ className?: string }>>)[name];
  return C ? <C className={className} /> : null;
}

function SidebarContent({
  role,
  pathname,
  onNavigate,
}: {
  role: Role;
  pathname: string;
  onNavigate?: () => void;
}) {
  const cfg = useConfig(role);
  const [filter, setFilter] = useState("");
  return (
    <div className="flex h-full flex-col bg-sidebar text-sidebar-foreground">
      <div className="flex items-center gap-2 px-6 py-5">
        <div className="grid h-9 w-9 place-items-center rounded-xl bg-brand-gradient text-white shadow-glow">
          <Leaf className="h-5 w-5" />
        </div>
        <div>
          <div className="text-sm font-bold leading-tight">GreenRide.AI</div>
          <div className="text-[10px] uppercase tracking-widest text-muted-foreground">
            {cfg.label} · {cfg.tagline}
          </div>
        </div>
      </div>

      <div className="px-4">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            aria-label="Search navigation"
            placeholder="Search navigation…"
            onChange={(e) => setFilter(e.target.value)}
            className="h-9 rounded-xl pl-9 text-sm"
          />
          <kbd className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 rounded border border-border bg-secondary px-1.5 py-0.5 text-[10px] text-muted-foreground hidden md:inline-block">
            ⌘K
          </kbd>
        </div>
      </div>

      <nav className="mt-6 flex-1 overflow-y-auto px-3 pb-6">
        {cfg.sections.map((s) => (
          <NavSection
            key={s.label}
            label={s.label}
            items={s.items.filter((item) =>
              item.title.toLowerCase().includes(filter.toLowerCase()),
            )}
            pathname={pathname}
            onNavigate={onNavigate}
          />
        ))}
      </nav>

      <div className="border-t border-sidebar-border p-3">
        <div className="flex items-center gap-3 rounded-2xl bg-sidebar-accent/60 p-3">
          <div className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-brand-gradient text-xs font-bold text-white">
            {cfg.identity.initials}
          </div>
          <div className="min-w-0 flex-1">
            <div className="truncate text-sm font-semibold">{cfg.identity.name}</div>
            <div className="truncate text-xs text-muted-foreground">
              {cfg.identity.sub} · {cfg.identity.trust}
            </div>
          </div>
          <Button
            onClick={() => void signOut()}
            size="icon"
            variant="ghost"
            className="h-8 w-8"
            aria-label="Sign out"
          >
            <LogOut className="h-4 w-4" />
          </Button>
        </div>
      </div>
    </div>
  );
}

export function RoleLayout({ role }: { role: Role }) {
  const [member, setMember] = useState<Member | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    let live = true;
    const expired = () => window.location.assign("/login");
    window.addEventListener("greenride-session-expired", expired);
    if (!localStorage.getItem("accessToken")) {
      expired();
      return;
    }
    apiRequest<{ user: Member }>("/auth/me")
      .then(({ user }) => {
        if (!live) return;
        const actual = user.role.toLowerCase();
        if (
          (role === "admin" && actual !== "admin") ||
          (role === "driver" && actual !== "driver")
        ) {
          window.location.assign(actual === "admin" ? "/admin/dashboard" : "/student/dashboard");
          return;
        }
        setMember(user);
      })
      .catch((e) => {
        if (live) setError(e.message);
      });
    return () => {
      live = false;
      window.removeEventListener("greenride-session-expired", expired);
    };
  }, [role]);
  if (!member)
    return (
      <main className="p-8" role="status">
        {error || "Checking your session…"}
      </main>
    );
  return (
    <MemberContext.Provider value={member}>
      <AuthenticatedLayout role={role} />
    </MemberContext.Provider>
  );
}
const BOTTOM_NAV_DESTINATIONS: Record<Role, { title: string; url: string; icon: string }[]> = {
  student: [
    { title: "Home", url: "/student/dashboard", icon: "Home" },
    { title: "Find", url: "/student/find", icon: "Search" },
    { title: "My Rides", url: "/student/bookings", icon: "Car" },
    { title: "SOS", url: "/student/sos", icon: "ShieldAlert" },
    { title: "Profile", url: "/student/profile", icon: "User" },
  ],
  driver: [
    { title: "Home", url: "/driver/dashboard", icon: "Home" },
    { title: "Offer", url: "/driver/offer", icon: "PlusCircle" },
    { title: "Today", url: "/driver/today", icon: "Navigation" },
    { title: "Requests", url: "/driver/requests", icon: "Users" },
    { title: "Profile", url: "/driver/profile", icon: "User" },
  ],
  admin: [
    { title: "Dashboard", url: "/admin/dashboard", icon: "LayoutDashboard" },
    { title: "SOS Alerts", url: "/admin/sos", icon: "AlertTriangle" },
    { title: "Drivers", url: "/admin/drivers", icon: "ShieldCheck" },
    { title: "Students", url: "/admin/students", icon: "GraduationCap" },
    { title: "Analytics", url: "/admin/analytics", icon: "BarChart3" },
  ],
};

function AuthenticatedLayout({ role }: { role: Role }) {
  const cfg = useConfig(role);
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const [dark, setDark] = useState<boolean | null>(null);
  const [mobileOpen, setMobileOpen] = useState(false);
  const isFullBleedMapPage = pathname.includes('/track/') || pathname.endsWith('/track');
  const bottomNavItems = BOTTOM_NAV_DESTINATIONS[role] || [];

  useEffect(() => {
    setDark(localStorage.getItem("greenride-theme") === "dark");
  }, []);
  useEffect(() => {
    if (dark === null) return;
    document.documentElement.classList.toggle("dark", dark);
    localStorage.setItem("greenride-theme", dark ? "dark" : "light");
  }, [dark]);

  return (
    <div className="flex min-h-dvh w-full bg-background">
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 border-r border-sidebar-border md:block">
        <SidebarContent role={role} pathname={pathname} />
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className={cn("sticky top-0 z-30 w-full border-b border-border bg-background/95 backdrop-blur-md shadow-xs", isFullBleedMapPage && "hidden md:block")}>
          {/* Dedicated status bar / camera punch hole clearance spacer on mobile */}
          <div className="h-[var(--sat)] w-full md:hidden pointer-events-none" aria-hidden="true" />

          <div className="flex h-14 items-center gap-2.5 px-3 md:px-8 md:h-16">
            <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
              <SheetTrigger asChild>
                <Button size="icon" variant="ghost" className="md:hidden h-11 w-11 min-h-[44px] min-w-[44px] rounded-xl touch-manipulation active:scale-95 transition-transform" aria-label="Open menu">
                  <Menu className="h-5 w-5" />
                </Button>
              </SheetTrigger>
              <SheetContent side="left" className="w-72 p-0">
                <SheetTitle className="sr-only">Navigation</SheetTitle>
                <SidebarContent
                  role={role}
                  pathname={pathname}
                  onNavigate={() => setMobileOpen(false)}
                />
              </SheetContent>
            </Sheet>

            <div className="flex items-center gap-2 md:hidden">
              <div className="grid h-8 w-8 place-items-center rounded-lg bg-brand-gradient text-white shadow-xs">
                <Leaf className="h-4 w-4" />
              </div>
              <span className="font-bold tracking-tight text-base">GreenRide</span>
            </div>
            <Badge
              variant="outline"
              className="hidden gap-1.5 border-primary/30 bg-emerald-soft px-3 py-1 text-xs font-medium text-primary md:inline-flex"
            >
              <span className="h-2 w-2 rounded-full bg-primary animate-pulse" /> {cfg.label} workspace
            </Badge>
            <div className="ml-auto flex items-center gap-1.5 sm:gap-2">
              <Button
                size="icon"
                variant="ghost"
                className="h-11 w-11 min-h-[44px] min-w-[44px] rounded-xl touch-manipulation active:scale-95 transition-transform"
                onClick={() => setDark(!dark)}
                aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}
              >
                {dark ? <Sun className="h-4 w-4 text-amber-500" /> : <Moon className="h-4 w-4" />}
              </Button>
              <Button
                size="icon"
                variant="ghost"
                className="relative h-11 w-11 min-h-[44px] min-w-[44px] rounded-xl touch-manipulation active:scale-95 transition-transform"
                aria-label="Notifications"
                onClick={() =>
                  window.location.assign(role === "admin" ? "/admin/sos" : `/${role}/notifications`)
                }
              >
                <Bell className="h-4 w-4" />
                <span className="absolute right-2 top-2 h-2 w-2 rounded-full bg-primary animate-ping" />
                <span className="absolute right-2 top-2 h-2 w-2 rounded-full bg-primary" />
              </Button>
              <div className="ml-1 hidden items-center gap-2.5 rounded-full border border-border/80 bg-card/90 px-3 py-1.5 shadow-sm sm:flex">
                <div className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-brand-gradient text-[10px] font-bold text-white shadow-glow">
                  {cfg.identity.initials}
                </div>
                <div className="hidden text-left leading-tight sm:block">
                  <div className="text-xs font-bold text-foreground">
                    {cfg.identity.name.split(" ")[0]}
                  </div>
                  <div className="text-[10px] font-medium text-muted-foreground">
                    {cfg.identity.trust}
                  </div>
                </div>
                <ChevronDown className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
              </div>
            </div>
          </div>
        </header>

        <main className={cn(
          "flex-1 min-w-0 max-w-full overflow-x-hidden",
          isFullBleedMapPage
            ? "p-0 h-dvh md:p-0"
            : "px-4 py-4 pb-[calc(var(--sab)+5.5rem)] md:px-8 md:py-8"
        )}>
          <Outlet />
        </main>

        {/* Mobile App Shell Bottom Navigation */}
        <nav
          aria-label="Mobile Navigation"
          className={cn(
            "fixed bottom-0 left-0 right-0 z-40 border-t border-border/80 bg-background/95 backdrop-blur-lg supports-[backdrop-filter]:bg-background/80 md:hidden shadow-lg pb-[var(--sab)]",
            isFullBleedMapPage && "hidden"
          )}
        >
          <div className="flex h-14 items-center justify-around px-1">
            {bottomNavItems.map((item) => {
              const isActive =
                pathname === item.url ||
                (item.url !== `/${role}/dashboard` && pathname.startsWith(item.url));
              return (
                <Link
                  key={item.url}
                  to={item.url}
                  className={cn(
                    "flex flex-1 flex-col items-center justify-center gap-0.5 py-1 min-h-[44px] rounded-xl transition-all select-none active:scale-95 touch-manipulation",
                    item.title === "SOS"
                      ? isActive
                        ? "text-rose-600 font-bold"
                        : "text-rose-500 hover:text-rose-600 font-semibold"
                      : isActive
                        ? "text-primary font-semibold"
                        : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  <div
                    className={cn(
                      "flex h-7 w-12 items-center justify-center rounded-full transition-colors",
                      item.title === "SOS"
                        ? isActive
                          ? "bg-rose-500/20 text-rose-600"
                          : "bg-rose-500/10 text-rose-500"
                        : isActive && "bg-primary/15 text-primary"
                    )}
                  >
                    <Icon name={item.icon} className="h-5 w-5" />
                  </div>
                  <span className="text-[10px] tracking-tight leading-none">{item.title}</span>
                </Link>
              );
            })}
          </div>
        </nav>
      </div>
    </div>
  );
}

function NavSection({
  label,
  items,
  pathname,
  onNavigate,
}: {
  label: string;
  items: NavItem[];
  pathname: string;
  onNavigate?: () => void;
}) {
  return (
    <div className="mb-5">
      <div className="mb-1 px-3 text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">
        {label}
      </div>
      <div className="space-y-0.5">
        {items.map((item) => {
          const active = pathname === item.url;
          return (
            <Link
              key={item.url}
              to={item.url}
              onClick={onNavigate}
              className={cn(
                "group flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition-all",
                active
                  ? "bg-brand-gradient text-brand-foreground shadow-glow"
                  : "text-sidebar-foreground/80 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
              )}
            >
              <Icon name={item.icon} className="h-4 w-4" />
              <span className="flex-1">{item.title}</span>
              {item.badge && (
                <Badge
                  className={cn(
                    "h-5 min-w-5 rounded-full px-1.5 text-[10px]",
                    active
                      ? "bg-white/20 text-white hover:bg-white/20"
                      : "bg-primary/15 text-primary hover:bg-primary/15",
                  )}
                >
                  {item.badge}
                </Badge>
              )}
            </Link>
          );
        })}
      </div>
    </div>
  );
}
