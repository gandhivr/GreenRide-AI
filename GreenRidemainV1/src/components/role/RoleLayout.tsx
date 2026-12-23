import { Link, Outlet, useRouterState, useNavigate } from "@tanstack/react-router";
import {
  Leaf,
  Search,
  Bell,
  Sun,
  Moon,
  ChevronDown,
  LogOut,
  Menu,
  Phone,
  ShieldAlert,
} from "lucide-react";
import { NamedIcon } from "@/components/ui/named-icon";
import { createContext, useContext, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Sheet, SheetContent, SheetTrigger, SheetTitle } from "@/components/ui/sheet";
import type { NavItem } from "@/lib/greenride-data";
import { ROLES, type Role } from "@/lib/greenride-roles";
import { CAPABILITY_ROLES } from "@/lib/admin-permissions";
import { SOS_ENABLED, EMERGENCY_NUMBER } from "@/lib/features";
import { cn } from "@/lib/utils";
import { useNotifications } from "@/lib/useNotifications";

import { apiRequest, clearSessionAndNotify, serverLogout } from "@/lib/ride-api";
import { DriverLiveProvider } from "@/components/live/DriverLiveProvider";
export type Member = {
  _id?: string;
  id?: string;
  fullName: string;
  role: string;
  isVerified: boolean;
  adminRole?: string | null;
  /** Server-resolved admin role (admins only). Use this for permission checks. */
  effectiveAdminRole?: string;
};
const MemberContext = createContext<Member | null>(null);
export function useMember(): Member | null {
  return useContext(MemberContext);
}
function visibleItems<T extends { roles?: string[] }>(items: T[], member: Member | null): T[] {
  return items.filter(
    (i) =>
      !i.roles || (!!member?.effectiveAdminRole && i.roles.includes(member.effectiveAdminRole)),
  );
}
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
    await serverLogout();
  } catch {
    // Local credentials are cleared even when the server cannot be reached.
  } finally {
    clearSessionAndNotify();
    window.location.assign("/login");
  }
}
function Icon({ name, className }: { name: string; className?: string }) {
  return <NamedIcon name={name} className={className} />;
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
  const member = useMember();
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

      <nav className="mt-2 flex-1 overflow-y-auto px-3 pb-6">
        {cfg.sections.map((s) => (
          <NavSection
            key={s.label}
            label={s.label}
            items={visibleItems(s.items, member)}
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
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let live = true;
    const expired = () => window.location.assign("/login");
    window.addEventListener("greenride-session-expired", expired);
    if (!localStorage.getItem("accessToken")) {
      expired();
      return;
    }
    setError("");
    apiRequest<{ user: Member; effectiveAdminRole?: string }>("/auth/me")
      .then(({ user, effectiveAdminRole }) => {
        if (!live) return;
        const actual = user.role.toLowerCase();
        if (
          (role === "admin" && actual !== "admin") ||
          (role === "driver" && actual !== "driver")
        ) {
          window.location.assign(actual === "admin" ? "/admin/dashboard" : "/student/dashboard");
          return;
        }
        setMember({ ...user, effectiveAdminRole });
      })
      .catch((e) => {
        if (live) setError(e?.message || "Could not reach the server. Please try again.");
      });
    return () => {
      live = false;
      window.removeEventListener("greenride-session-expired", expired);
    };
  }, [role, attempt]);
  if (!member)
    return (
      <main
        className="flex min-h-dvh flex-col items-center justify-center bg-background px-6 pt-[calc(var(--sat)+1.5rem)] pb-[calc(var(--sab)+1.5rem)] text-center text-foreground"
        role="status"
      >
        <div className="max-w-sm space-y-4 rounded-3xl border border-border/70 bg-card p-6 shadow-sm">
          <div className="text-base font-bold">
            {error ? "Couldn't connect to GreenRide" : "Checking your session…"}
          </div>
          <p className="text-xs text-muted-foreground">
            {error ||
              "Connecting to the server. On free hosting this can take a few seconds to wake up."}
          </p>
          {error && (
            <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
              <Button
                size="sm"
                className="min-h-[44px] rounded-xl bg-brand-gradient px-5 text-brand-foreground"
                onClick={() => setAttempt((a) => a + 1)}
              >
                Retry
              </Button>
              <Button
                size="sm"
                variant="outline"
                className="min-h-[44px] rounded-xl px-5"
                onClick={() => {
                  clearSessionAndNotify();
                  window.location.assign("/login");
                }}
              >
                Sign in again
              </Button>
            </div>
          )}
        </div>
      </main>
    );
  return (
    <MemberContext.Provider value={member}>
      {/* M6: the driver's live session (heartbeat, GPS, offers) follows them to every driver page. */}
      {role === "driver" ? (
        <DriverLiveProvider>
          <AuthenticatedLayout role={role} />
        </DriverLiveProvider>
      ) : (
        <AuthenticatedLayout role={role} />
      )}
    </MemberContext.Provider>
  );
}
function isDestinationActive(tabUrl: string, currentPath: string): boolean {
  if (currentPath === tabUrl) return true;
  if (tabUrl === "/student/dashboard") {
    return (
      currentPath === "/student/dashboard" ||
      currentPath === "/student/find" ||
      currentPath === "/student/ai"
    );
  }
  if (tabUrl === "/student/bookings") {
    return (
      currentPath.startsWith("/student/bookings") ||
      currentPath.startsWith("/student/history") ||
      currentPath.startsWith("/student/track") ||
      currentPath.startsWith("/student/ride")
    );
  }
  if (tabUrl === "/student/community") {
    return (
      currentPath.startsWith("/student/community") ||
      currentPath.startsWith("/student/leaderboard") ||
      currentPath.startsWith("/student/carbon") ||
      currentPath.startsWith("/student/green") ||
      currentPath.startsWith("/student/events")
    );
  }
  if (tabUrl === "/student/profile") {
    return (
      currentPath.startsWith("/student/profile") ||
      currentPath.startsWith("/student/settings") ||
      currentPath.startsWith("/student/messages")
    );
  }
  if (tabUrl === "/driver/dashboard") {
    return currentPath === "/driver/dashboard";
  }
  if (tabUrl === "/driver/offer") {
    return currentPath.startsWith("/driver/offer") || currentPath.startsWith("/driver/manage");
  }
  if (tabUrl === "/driver/today") {
    return currentPath.startsWith("/driver/today");
  }
  if (tabUrl === "/driver/profile") {
    return (
      currentPath.startsWith("/driver/profile") ||
      currentPath.startsWith("/driver/settings") ||
      currentPath.startsWith("/driver/vehicles") ||
      currentPath.startsWith("/driver/analytics") ||
      currentPath.startsWith("/driver/messages")
    );
  }
  // Admin Hub Mappings
  if (tabUrl === "/admin/dashboard") {
    return currentPath === "/admin/dashboard";
  }
  if (tabUrl.startsWith("/admin/")) {
    // Each admin item highlights only for its own path (and sub-paths).
    return currentPath === tabUrl || currentPath.startsWith(tabUrl + "/");
  }
  return currentPath.startsWith(tabUrl);
}

type BottomItem = { title: string; url: string; icon: string; roles?: string[] };
const BOTTOM_NAV_DESTINATIONS: Record<Role, BottomItem[]> = {
  student: [
    { title: "Home", url: "/student/dashboard", icon: "Compass" },
    { title: "Find", url: "/student/find", icon: "Search" },
    { title: "My Rides", url: "/student/bookings", icon: "Car" },
    { title: "Community", url: "/student/community", icon: "Users" },
    { title: "Account", url: "/student/profile", icon: "User" },
  ],
  driver: [
    { title: "Home", url: "/driver/dashboard", icon: "Compass" },
    { title: "Offer", url: "/driver/offer", icon: "PlusCircle" },
    { title: "Requests", url: "/driver/requests", icon: "Inbox" },
    { title: "My Rides", url: "/driver/today", icon: "Car" },
    { title: "Account", url: "/driver/profile", icon: "User" },
  ],
  admin: [
    { title: "Dashboard", url: "/admin/dashboard", icon: "LayoutDashboard" },
    { title: "Users", url: "/admin/users", icon: "Users", roles: CAPABILITY_ROLES["users.read"] },
    {
      title: "Drivers",
      url: "/admin/drivers",
      icon: "Car",
      roles: CAPABILITY_ROLES["drivers.read"],
    },
    {
      title: "Students",
      url: "/admin/students",
      icon: "ShieldCheck",
      roles: CAPABILITY_ROLES["students.verify"],
    },
    // SOS is switched off by college decision (9 Dec 2026, lib/features.ts).
    ...(SOS_ENABLED
      ? [
          {
            title: "SOS",
            url: "/admin/sos",
            icon: "AlertTriangle",
            roles: CAPABILITY_ROLES["sos.manage"],
          },
        ]
      : []),
    { title: "Analytics", url: "/admin/analytics", icon: "BarChart3" },
  ],
};

function AuthenticatedLayout({ role }: { role: Role }) {
  const navigate = useNavigate();
  const { unreadCount } = useNotifications();
  const cfg = useConfig(role);
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const [dark, setDark] = useState<boolean | null>(null);
  const [mobileOpen, setMobileOpen] = useState(false);
  const isFullBleedMapPage = pathname.includes("/track/") || pathname.endsWith("/track");
  const member = useMember();
  const bottomNavItems = visibleItems(BOTTOM_NAV_DESTINATIONS[role] || [], member);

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
        <header
          className={cn(
            "sticky top-0 z-30 w-full border-b border-border bg-background/95 backdrop-blur-md shadow-xs",
            isFullBleedMapPage && "hidden md:block",
          )}
        >
          {/* Dedicated status bar / camera punch hole clearance spacer on mobile */}
          <div className="h-[var(--sat)] w-full md:hidden pointer-events-none" aria-hidden="true" />

          <div className="flex h-14 items-center gap-2.5 px-3 md:px-8 md:h-16">
            {/* Mobile drawer menu (gives every role, including admins, access to all nav + sign out) */}
            <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
              <SheetTrigger asChild>
                <Button
                  size="icon"
                  variant="ghost"
                  className="h-11 w-11 min-h-[44px] min-w-[44px] rounded-xl md:hidden touch-manipulation"
                  aria-label="Open navigation menu"
                >
                  <Menu className="h-5 w-5" />
                </Button>
              </SheetTrigger>
              <SheetContent side="left" className="w-72 p-0 bg-sidebar">
                <SheetTitle className="sr-only">Navigation menu</SheetTitle>
                <SidebarContent
                  role={role}
                  pathname={pathname}
                  onNavigate={() => setMobileOpen(false)}
                />
              </SheetContent>
            </Sheet>
            {/* Uber & Rapido clean mobile brand mark */}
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
              <span className="h-2 w-2 rounded-full bg-primary animate-pulse" /> {cfg.label}{" "}
              workspace
            </Badge>
            <div className="ml-auto flex items-center gap-1 sm:gap-2">
              {SOS_ENABLED ? (
                <Link
                  to={
                    role === "admin"
                      ? "/admin/sos"
                      : role === "student"
                        ? "/student/sos"
                        : "/driver/today"
                  }
                  aria-label="Emergency SOS Safety Shield"
                  className="inline-flex"
                >
                  <Button
                    size="icon"
                    variant="ghost"
                    className="h-11 w-11 min-h-[44px] min-w-[44px] rounded-xl text-rose-500 hover:text-rose-600 hover:bg-rose-500/10 touch-manipulation active:scale-95 transition-transform"
                    aria-label="Emergency SOS Shield"
                  >
                    <ShieldAlert className="h-4 w-4" />
                  </Button>
                </Link>
              ) : role !== "admin" ? (
                // SOS is off (college decision, 9 Dec 2026): the phone's own call to 112, nothing sent to GreenRide.
                <a
                  href={`tel:${EMERGENCY_NUMBER}`}
                  aria-label={`Emergency: call ${EMERGENCY_NUMBER}. Opens your phone's dialer; GreenRide is not told.`}
                  className="inline-flex h-11 min-h-[44px] min-w-[44px] items-center justify-center gap-1 rounded-xl px-2 text-xs font-bold text-rose-500 hover:text-rose-600 hover:bg-rose-500/10 touch-manipulation active:scale-95 transition-transform"
                >
                  <Phone className="h-4 w-4" aria-hidden="true" />
                  {EMERGENCY_NUMBER}
                </a>
              ) : null}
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
                onClick={() => navigate({ to: `/${role}/notifications` as any })}
              >
                <Bell className="h-4 w-4" />
                {unreadCount > 0 && (
                  <span className="absolute top-1.5 right-1.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-rose-500 px-1 text-[9px] font-black text-white shadow-xs animate-in zoom-in-75 duration-200">
                    {unreadCount > 9 ? "9+" : unreadCount}
                  </span>
                )}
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

        <main
          className={cn(
            "flex-1 min-w-0 max-w-full overflow-x-hidden",
            isFullBleedMapPage
              ? "p-0 h-dvh md:h-[calc(100dvh-4rem)] md:p-0"
              : "px-4 py-4 pb-[calc(var(--sab)+5.5rem)] md:px-8 md:py-8",
          )}
        >
          <Outlet />
        </main>

        {/* Mobile App Shell Bottom Navigation */}
        <nav
          aria-label="Mobile Navigation"
          className={cn(
            "fixed bottom-0 left-0 right-0 z-40 border-t border-border/80 bg-background/95 backdrop-blur-lg supports-[backdrop-filter]:bg-background/80 md:hidden shadow-lg pb-[var(--sab)]",
            isFullBleedMapPage && "hidden",
          )}
        >
          <div className="flex h-14 items-center justify-around px-2">
            {bottomNavItems.map((item) => {
              const isActive = isDestinationActive(item.url, pathname);
              return (
                <Link
                  key={item.url}
                  to={item.url}
                  className={cn(
                    "flex flex-1 flex-col items-center justify-center gap-0.5 py-1 min-h-[44px] rounded-xl transition-all select-none active:scale-95 touch-manipulation",
                    isActive
                      ? "text-primary font-semibold"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  <div
                    className={cn(
                      "flex h-7 w-14 items-center justify-center rounded-full transition-colors",
                      isActive && "bg-primary/15 text-primary font-bold",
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
    <div className="mb-4">
      <div className="mb-2 px-3 text-[10px] font-bold uppercase tracking-wider text-muted-foreground/80">
        {label}
      </div>
      <div className="space-y-1">
        {items.map((item) => {
          const active = isDestinationActive(item.url, pathname);
          return (
            <Link
              key={item.url}
              to={item.url}
              onClick={onNavigate}
              className={cn(
                "group flex items-center gap-3 rounded-2xl px-3.5 py-2.5 text-sm font-semibold transition-all",
                active
                  ? "bg-brand-gradient text-white shadow-glow"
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
