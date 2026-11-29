import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { SectionPage } from "@/components/role/SectionPage";
import { useMember } from "@/components/role/RoleLayout";
import { ForbiddenState } from "@/components/admin/ForbiddenState";
import { DriverDetailSheet, statusLabel } from "@/components/admin/DriverDetailSheet";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Pagination,
  PaginationContent,
  PaginationItem,
  PaginationNext,
  PaginationPrevious,
} from "@/components/ui/pagination";
import { CheckCircle2, Loader2, Search } from "lucide-react";
import { apiRequest } from "@/lib/ride-api";

export const Route = createFileRoute("/admin/_app/drivers")({
  component: AdminDriverVerificationPage,
});

const TABS = [
  { value: "in_review", label: "In review" },
  { value: "pending_documents", label: "Pending documents" },
  { value: "verified", label: "Verified" },
  { value: "rejected", label: "Rejected" },
  { value: "revoked", label: "Revoked" },
] as const;
type TabValue = (typeof TABS)[number]["value"];

const PAGE_SIZE = 20;

type DriverRow = {
  driverProfile: Record<string, any>;
  user: { _id: string; fullName?: string; email?: string } | null;
  vehicle: Record<string, any> | null;
};
type DriverPage = {
  drivers: DriverRow[];
  page: number;
  limit: number;
  total: number;
  pages: number;
};

const dash = (v: unknown) => (v === undefined || v === null || v === "" ? "—" : String(v));

export function AdminDriverVerificationPage() {
  const member = useMember();
  const [tab, setTab] = useState<TabValue>("in_review");
  const [searchInput, setSearchInput] = useState("");
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const [data, setData] = useState<DriverPage | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [forbidden, setForbidden] = useState(false);
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);

  // 300 ms debounce between typing and querying.
  useEffect(() => {
    const t = setTimeout(() => {
      setQ(searchInput.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [searchInput]);

  const requestSeq = useRef(0);

  const load = useCallback(async () => {
    const seq = ++requestSeq.current;
    setLoading(true);
    setError("");
    setForbidden(false);
    try {
      const params = new URLSearchParams({
        status: tab,
        page: String(page),
        limit: String(PAGE_SIZE),
      });
      if (q) params.set("q", q);
      const res = await apiRequest<DriverPage>(`/admin/drivers?${params.toString()}`);
      if (seq !== requestSeq.current) return; // a newer request superseded this one
      setData(res);
    } catch (e) {
      if (seq !== requestSeq.current) return;
      setData(null);
      if ((e as { status?: number }).status === 403) setForbidden(true);
      else setError(e instanceof Error ? e.message : "Unable to load drivers");
    } finally {
      if (seq === requestSeq.current) setLoading(false);
    }
  }, [tab, page, q]);

  useEffect(() => {
    void load();
  }, [load]);

  if (forbidden) return <ForbiddenState role={member?.effectiveAdminRole} />;

  const rows = data?.drivers ?? [];

  return (
    <SectionPage
      title="Drivers"
      subtitle="Review verification requests, inspect documents, and manage driver eligibility."
    >
      <div className="space-y-4">
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <Tabs
            value={tab}
            onValueChange={(v) => {
              setTab(v as TabValue);
              setPage(1);
            }}
          >
            <TabsList className="flex-wrap h-auto">
              {TABS.map((t) => (
                <TabsTrigger key={t.value} value={t.value}>
                  {t.label}
                </TabsTrigger>
              ))}
            </TabsList>
          </Tabs>
          <div className="relative w-full md:w-72">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Name, email, licence, plate, student ID"
              aria-label="Search drivers"
              className="pl-9"
            />
          </div>
        </div>

        {error ? (
          <div
            role="alert"
            className="flex flex-col items-center gap-3 rounded-3xl border border-destructive/30 p-10 text-center text-sm"
          >
            <p className="text-destructive">{error}</p>
            <Button size="sm" variant="outline" onClick={() => void load()}>
              Retry
            </Button>
          </div>
        ) : loading && !data ? (
          <div className="flex items-center justify-center p-12 text-sm text-muted-foreground">
            <Loader2 className="mr-2 h-5 w-5 animate-spin text-primary" /> Loading drivers...
          </div>
        ) : rows.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-border/60 p-12 text-center text-sm text-muted-foreground">
            <CheckCircle2 className="mx-auto mb-2 h-8 w-8 text-emerald-500" />
            {q
              ? "No drivers match your search."
              : tab === "in_review"
                ? "No pending reviews."
                : "No drivers in this group."}
          </div>
        ) : (
          <div className={loading ? "opacity-60 transition-opacity" : "transition-opacity"}>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Driver</TableHead>
                  <TableHead>Student ID</TableHead>
                  <TableHead>Licence</TableHead>
                  <TableHead>Vehicle</TableHead>
                  <TableHead>Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map(({ driverProfile: dp, user, vehicle }) => (
                  <TableRow
                    key={dp._id}
                    tabIndex={0}
                    role="button"
                    aria-label={`Open ${user?.fullName || "driver"}`}
                    className="cursor-pointer"
                    onClick={() => user && setSelectedUserId(user._id)}
                    onKeyDown={(e) => {
                      if ((e.key === "Enter" || e.key === " ") && user) {
                        e.preventDefault();
                        setSelectedUserId(user._id);
                      }
                    }}
                  >
                    <TableCell>
                      <div className="font-semibold">{dash(user?.fullName)}</div>
                      <div className="text-xs text-muted-foreground">{dash(user?.email)}</div>
                    </TableCell>
                    <TableCell className="font-mono text-xs">{dash(dp.studentId)}</TableCell>
                    <TableCell className="font-mono text-xs">
                      {dash(dp.drivingLicenseNumber)}
                    </TableCell>
                    <TableCell className="font-mono text-xs">
                      {dash(vehicle?.registrationNumber)}
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline">{statusLabel(dp)}</Badge>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>

            {data && data.pages > 1 ? (
              <Pagination className="mt-4">
                <PaginationContent>
                  <PaginationItem>
                    <PaginationPrevious
                      href="#"
                      aria-disabled={page <= 1}
                      className={page <= 1 ? "pointer-events-none opacity-50" : undefined}
                      onClick={(e) => {
                        e.preventDefault();
                        setPage((p) => Math.max(1, p - 1));
                      }}
                    />
                  </PaginationItem>
                  <PaginationItem>
                    <span className="px-3 text-sm text-muted-foreground">
                      Page {data.page} of {data.pages} ({data.total} drivers)
                    </span>
                  </PaginationItem>
                  <PaginationItem>
                    <PaginationNext
                      href="#"
                      aria-disabled={page >= data.pages}
                      className={page >= data.pages ? "pointer-events-none opacity-50" : undefined}
                      onClick={(e) => {
                        e.preventDefault();
                        setPage((p) => Math.min(data.pages, p + 1));
                      }}
                    />
                  </PaginationItem>
                </PaginationContent>
              </Pagination>
            ) : null}
          </div>
        )}
      </div>

      <DriverDetailSheet
        userId={selectedUserId}
        onClose={() => setSelectedUserId(null)}
        onChanged={() => void load()}
      />
    </SectionPage>
  );
}
