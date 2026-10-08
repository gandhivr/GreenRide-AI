import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { SectionPage } from "@/components/role/SectionPage";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { apiRequest } from "@/lib/ride-api";
import { Search, RefreshCw, UserCheck, ShieldAlert, GraduationCap, Car } from "lucide-react";
import { toast } from "sonner";

interface AdminUserRecord {
  _id: string;
  fullName: string;
  role: string;
  adminRole?: string;
  accountStatus: string;
  isVerified: boolean;
  createdAt: string;
}

export const Route = createFileRoute("/admin/_app/users")({
  component: AdminUsersPage,
});

function AdminUsersPage() {
  const [users, setUsers] = useState<AdminUserRecord[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [roleFilter, setRoleFilter] = useState("all");

  const loadUsers = async (p = 1) => {
    setLoading(true);
    setError("");
    try {
      const res = await apiRequest<{ users: AdminUserRecord[]; page: number; pages: number }>(
        `/admin/users?page=${p}`
      );
      if (res?.users) {
        setUsers(res.users);
        setPage(res.page || 1);
        setTotalPages(res.pages || 1);
      }
    } catch (e: any) {
      setError(e?.message || "Unable to load users");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadUsers(page);
  }, [page]);

  const filteredUsers = users.filter((u) => {
    const matchesSearch = !searchQuery.trim() ||
      u.fullName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      u._id.toLowerCase().includes(searchQuery.toLowerCase());
    
    const matchesRole =
      roleFilter === "all" ||
      u.role.toLowerCase() === roleFilter.toLowerCase();

    return matchesSearch && matchesRole;
  });

  return (
    <SectionPage
      title="User Management"
      subtitle="Search, verify, and monitor accounts across campus passenger, driver, and staff roles."
      action={
        <div className="flex items-center gap-2">
          <Button
            size="sm"
            variant="outline"
            disabled={loading}
            onClick={() => void loadUsers(page)}
            className="rounded-xl text-xs gap-1.5"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} /> Refresh
          </Button>
        </div>
      }
    >
      <div className="space-y-4">
        {/* Search and Role Filter Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by name or user ID…"
              className="h-10 pl-10 rounded-2xl text-xs w-full"
            />
          </div>

          <div className="flex flex-wrap gap-1.5 text-xs">
            {[
              { id: "all", label: "All Users" },
              { id: "student", label: "Students" },
              { id: "driver", label: "Drivers" },
              { id: "admin", label: "Admins" },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setRoleFilter(t.id)}
                className={`rounded-full px-3 py-1 font-medium transition-all ${
                  roleFilter === t.id
                    ? "border-primary/40 bg-emerald-soft text-primary font-bold shadow-xs"
                    : "border border-border/70 bg-card text-muted-foreground hover:border-primary/30"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        {error && (
          <div className="rounded-2xl border border-destructive/30 bg-destructive/10 p-3 text-xs text-destructive flex items-center justify-between gap-2">
            <span>{error}</span>
            <Button size="sm" variant="outline" onClick={() => void loadUsers(page)} className="h-7 text-xs">
              Retry
            </Button>
          </div>
        )}

        {/* Users List / Responsive Card View */}
        {loading ? (
          <div className="rounded-3xl border border-border/70 bg-card p-10 text-center space-y-3 shadow-sm">
            <RefreshCw className="h-6 w-6 animate-spin mx-auto text-primary" />
            <div className="text-sm font-semibold">Loading campus accounts…</div>
          </div>
        ) : filteredUsers.length === 0 ? (
          <div className="rounded-3xl border border-border/70 bg-card p-8 text-center space-y-2">
            <UserCheck className="h-8 w-8 mx-auto text-muted-foreground" />
            <div className="text-sm font-bold">No matching accounts found</div>
            <p className="text-xs text-muted-foreground">Try clearing search filters or checking another role.</p>
          </div>
        ) : (
          <div className="space-y-3">
            {filteredUsers.map((u) => {
              const cleanUName = (u.fullName || "").replace(/\(.*?\)/g, "").replace(/[^a-zA-Z\s]/g, "").trim();
              const initials = (cleanUName.split(/\s+/).map((n) => n[0]).join("").slice(0, 2) || "UR").toUpperCase();
              const isApproved = u.accountStatus === "active" || u.accountStatus === "approved";

              return (
                <div
                  key={u._id}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-border/70 bg-card p-4 shadow-sm hover:border-primary/30 transition-colors"
                >
                  <div className="flex items-center gap-3">
                    <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand-gradient text-xs font-bold text-white shadow-glow">
                      {initials}
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-sm text-foreground">{u.fullName}</span>
                        <Badge variant="outline" className="text-[10px] uppercase font-bold py-0 h-5">
                          {u.role === "driver" ? <Car className="mr-1 h-3 w-3 text-primary" /> : <GraduationCap className="mr-1 h-3 w-3 text-primary" />}
                          {u.role}
                        </Badge>
                      </div>
                      <div className="text-[11px] text-muted-foreground flex flex-wrap gap-2 mt-0.5">
                        <span>ID: {u._id.slice(-8)}</span>
                        <span>•</span>
                        <span>{u.isVerified ? "Verified Email" : "Unverified"}</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 self-end sm:self-center">
                    <Badge
                      className={
                        isApproved
                          ? "bg-emerald-soft text-primary hover:bg-emerald-soft border-primary/20"
                          : "bg-amber-500/15 text-amber-600 hover:bg-amber-500/15 border-amber-500/20"
                      }
                    >
                      {u.accountStatus}
                    </Badge>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Pagination Controls */}
        {totalPages > 1 && (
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
              Page {page} of {totalPages}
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
        )}
      </div>
    </SectionPage>
  );
}
