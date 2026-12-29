import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { SectionPage } from "@/components/role/SectionPage";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { apiRequest, ApiRequestError } from "@/lib/ride-api";
import { ForbiddenState } from "@/components/admin/ForbiddenState";
import { UserDetailSheet } from "@/components/admin/UserDetailSheet";
import { DemoAccountsDialog } from "@/components/admin/DemoAccountsDialog";
import { can } from "@/lib/admin-permissions";
import { useMember } from "@/components/role/RoleLayout";
import { Search, RefreshCw, UserCheck, GraduationCap, Car, Trash2 } from "lucide-react";

interface AdminUserRecord {
  _id: string;
  fullName: string;
  email?: string;
  role: string;
  adminRole?: string;
  accountStatus: string;
  isVerified: boolean;
  createdAt: string;
}

const PAGE_SIZE = 25;
const ROLE_TABS = [
  { id: "", label: "All Users" },
  { id: "Student", label: "Students" },
  { id: "Driver", label: "Drivers" },
  { id: "Admin", label: "Admins" },
];
const STATUS_OPTIONS = ["", "active", "suspended", "blocked", "deactivated"];

export const Route = createFileRoute("/admin/_app/users")({
  component: AdminUsersPage,
});

function AdminUsersPage() {
  const member = useMember();
  const [forbidden, setForbidden] = useState(false);
  const [users, setUsers] = useState<AdminUserRecord[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [searchInput, setSearchInput] = useState("");
  const [query, setQuery] = useState("");
  const [roleFilter, setRoleFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [demoOpen, setDemoOpen] = useState(false);
  const requestSeq = useRef(0);
  const appliedQuery = useRef("");

  // Debounce the search box; a changed search always restarts from page 1.
  useEffect(() => {
    const t = setTimeout(() => {
      const next = searchInput.trim();
      if (next !== appliedQuery.current) {
        appliedQuery.current = next;
        setQuery(next);
        setPage(1);
      }
    }, 300);
    return () => clearTimeout(t);
  }, [searchInput]);

  const loadUsers = async () => {
    const seq = ++requestSeq.current;
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams({ page: String(page), limit: String(PAGE_SIZE) });
      if (query) params.set("q", query);
      if (roleFilter) params.set("role", roleFilter);
      if (statusFilter) params.set("status", statusFilter);
      const res = await apiRequest<{
        users: AdminUserRecord[];
        page: number;
        pages: number;
        total: number;
      }>(`/admin/users?${params.toString()}`);
      if (seq !== requestSeq.current) return; // a newer request superseded this one
      setUsers(res?.users ?? []);
      setTotalPages(res?.pages || 1);
      setTotal(res?.total ?? 0);
    } catch (e: any) {
      if (seq !== requestSeq.current) return;
      if (e instanceof ApiRequestError && e.status === 403) {
        setForbidden(true);
        return;
      }
      setError(e?.message || "Unable to load users");
    } finally {
      if (seq === requestSeq.current) setLoading(false);
    }
  };

  useEffect(() => {
    void loadUsers();
  }, [page, query, roleFilter, statusFilter]);

  if (forbidden) return <ForbiddenState role={member?.effectiveAdminRole} />;

  return (
    <SectionPage
      title="User Management"
      subtitle="Search, verify, and monitor accounts across campus passenger, driver, and staff roles."
      action={
        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            variant="outline"
            disabled={loading}
            onClick={() => void loadUsers()}
            className="rounded-xl text-xs gap-1.5"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} /> Refresh
          </Button>
          {can(member?.effectiveAdminRole, "users.removeDemo") && (
            <Button
              size="sm"
              variant="outline"
              onClick={() => setDemoOpen(true)}
              className="rounded-xl text-xs gap-1.5"
            >
              <Trash2 className="h-3.5 w-3.5 text-destructive" /> Remove demo users
            </Button>
          )}
        </div>
      }
    >
      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search by name, email, enrollment no. or user ID…"
              aria-label="Search users"
              className="h-10 pl-10 rounded-2xl text-xs w-full"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            {ROLE_TABS.map((t) => (
              <button
                key={t.id || "all"}
                type="button"
                onClick={() => {
                  setRoleFilter(t.id);
                  setPage(1);
                }}
                className={`rounded-full px-3 py-1 font-medium transition-all ${
                  roleFilter === t.id
                    ? "border-primary/40 bg-emerald-soft text-primary font-bold shadow-xs"
                    : "border border-border/70 bg-card text-muted-foreground hover:border-primary/30"
                }`}
              >
                {t.label}
              </button>
            ))}
            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
              aria-label="Filter by status"
              className="h-8 rounded-full border border-border/70 bg-card px-3 text-xs"
            >
              {STATUS_OPTIONS.map((s) => (
                <option key={s || "any"} value={s}>
                  {s ? s[0].toUpperCase() + s.slice(1) : "Any status"}
                </option>
              ))}
            </select>
          </div>
        </div>

        {error && (
          <div className="rounded-2xl border border-destructive/30 bg-destructive/10 p-3 text-xs text-destructive flex items-center justify-between gap-2">
            <span>{error}</span>
            <Button
              size="sm"
              variant="outline"
              onClick={() => void loadUsers()}
              className="h-7 text-xs"
            >
              Retry
            </Button>
          </div>
        )}

        {loading ? (
          <div className="rounded-3xl border border-border/70 bg-card p-10 text-center space-y-3 shadow-sm">
            <RefreshCw className="h-6 w-6 animate-spin mx-auto text-primary" />
            <div className="text-sm font-semibold">Loading campus accounts…</div>
          </div>
        ) : users.length === 0 ? (
          <div className="rounded-3xl border border-border/70 bg-card p-8 text-center space-y-2">
            <UserCheck className="h-8 w-8 mx-auto text-muted-foreground" />
            <div className="text-sm font-bold">No matching accounts found</div>
            <p className="text-xs text-muted-foreground">
              Try clearing search filters or checking another role.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {users.map((u) => {
              const cleanUName = (u.fullName || "")
                .replace(/\(.*?\)/g, "")
                .replace(/[^a-zA-Z\s]/g, "")
                .trim();
              const initials = (
                cleanUName
                  .split(/\s+/)
                  .map((n) => n[0])
                  .join("")
                  .slice(0, 2) || "UR"
              ).toUpperCase();
              const isActive = u.accountStatus === "active";

              return (
                <button
                  type="button"
                  key={u._id}
                  onClick={() => setSelectedId(u._id)}
                  className="flex w-full flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-border/70 bg-card p-4 text-left shadow-sm hover:border-primary/30 transition-colors"
                >
                  <div className="flex items-center gap-3">
                    <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand-gradient text-xs font-bold text-white shadow-glow">
                      {initials}
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-sm text-foreground">{u.fullName}</span>
                        <Badge
                          variant="outline"
                          className="text-[10px] uppercase font-bold py-0 h-5"
                        >
                          {u.role === "Driver" ? (
                            <Car className="mr-1 h-3 w-3 text-primary" />
                          ) : (
                            <GraduationCap className="mr-1 h-3 w-3 text-primary" />
                          )}
                          {u.role}
                        </Badge>
                      </div>
                      <div className="text-[11px] text-muted-foreground flex flex-wrap gap-2 mt-0.5">
                        {u.email ? <span>{u.email}</span> : null}
                        <span>•</span>
                        <span>ID: {u._id.slice(-8)}</span>
                        <span>•</span>
                        <span>{u.isVerified ? "Verified Email" : "Unverified"}</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 self-end sm:self-center">
                    <Badge
                      className={
                        isActive
                          ? "bg-emerald-soft text-primary hover:bg-emerald-soft border-primary/20"
                          : "bg-amber-500/15 text-amber-600 hover:bg-amber-500/15 border-amber-500/20"
                      }
                    >
                      {u.accountStatus}
                    </Badge>
                  </div>
                </button>
              );
            })}
          </div>
        )}

        <div className="flex items-center justify-between pt-2 text-xs">
          <Button
            variant="outline"
            size="sm"
            disabled={page <= 1 || loading}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            className="rounded-xl"
          >
            Previous
          </Button>
          <span className="text-muted-foreground font-medium">
            {total} {total === 1 ? "account" : "accounts"} · Page {page} of {totalPages}
          </span>
          <Button
            variant="outline"
            size="sm"
            disabled={page >= totalPages || loading}
            onClick={() => setPage((p) => p + 1)}
            className="rounded-xl"
          >
            Next
          </Button>
        </div>
      </div>

      <UserDetailSheet
        userId={selectedId}
        onClose={() => setSelectedId(null)}
        onChanged={() => void loadUsers()}
      />
      <DemoAccountsDialog
        open={demoOpen}
        onClose={() => setDemoOpen(false)}
        onRemoved={() => {
          if (page === 1) void loadUsers();
          else setPage(1); // the page that was open may no longer exist
        }}
      />
    </SectionPage>
  );
}
