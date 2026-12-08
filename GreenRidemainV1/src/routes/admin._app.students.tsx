import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { SectionPage } from "@/components/role/SectionPage";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import {
  Upload,
  Search,
  Sparkles,
  CheckCircle2,
  XCircle,
  FileText,
  ShieldCheck,
  Eye,
  Loader2,
  Database,
  UserCheck,
  AlertTriangle,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { API_BASE_URL } from "@/lib/ride-api";
import { SecureDocumentImage } from "@/components/admin/DocumentViewer";
import { useMember } from "@/components/role/RoleLayout";
import { can } from "@/lib/admin-permissions";
import { studentDecisionRequest } from "@/lib/student-review";
import { ExceptionsQueue } from "@/components/admin/ExceptionsQueue";
import { useCampusConfig } from "@/lib/campus";

export const Route = createFileRoute("/admin/_app/students")({
  component: AdminStudentsPage,
});

function AdminStudentsPage() {
  const member = useMember();
  const [notifications, setNotifications] = useState<any[]>([]);
  const [masterStudents, setMasterStudents] = useState<any[]>([]);
  const [totalMasterCount, setTotalMasterCount] = useState<number>(0);
  const [search, setSearch] = useState("");
  const [selectedNotification, setSelectedNotification] = useState<any | null>(null);
  const [uploading, setUploading] = useState(false);
  const [importResult, setImportResult] = useState<any | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [tab, setTab] = useState("pending");
  // M5: the reviewer queue of everyone waiting for a decision (server: GET /admin/exceptions).
  const showExceptions = can(member?.effectiveAdminRole, "exceptions.read");
  const { config: campusConfig } = useCampusConfig();
  const [importInstitute, setImportInstitute] = useState("");

  const fetchPendingVerifications = async () => {
    let apiList: any[] = [];
    try {
      const token = localStorage.getItem("accessToken");
      const res = await fetch(`${API_BASE_URL}/verification/pending`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "Unable to load verification queue");
      if (res.ok && data.data?.notifications) {
        apiList = data.data.notifications;
      }
    } catch (err: any) {
      setError(err.message || "Unable to load verification queue");
    }

    setNotifications(apiList);
  };

  const fetchMasterStudents = async () => {
    try {
      const res = await fetch(
        `${API_BASE_URL}/student-master?limit=500&search=${encodeURIComponent(search)}`,
        {
          headers: { Authorization: `Bearer ${localStorage.getItem("accessToken")}` },
        },
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "Unable to load student records");
      if (res.ok && data.data?.students) {
        setMasterStudents(data.data.students);
        setTotalMasterCount(data.data.total || data.data.students.length);
      }
    } catch (err: any) {
      setError(err.message || "Unable to load student records");
    }
  };

  useEffect(() => {
    fetchPendingVerifications();
    fetchMasterStudents();
  }, [search]);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploading(true);
    setImportResult(null);

    const formData = new FormData();
    formData.append("file", file);
    // N13: rows without their own institute column get this one (unknown codes are refused).
    if (importInstitute) formData.append("instituteCode", importInstitute);

    try {
      const res = await fetch(`${API_BASE_URL}/student-master/import`, {
        method: "POST",
        body: formData,
        headers: { Authorization: `Bearer ${localStorage.getItem("accessToken")}` },
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "Unable to import student records");
      if (res.ok && data.data) {
        setImportResult(data.data);
        fetchMasterStudents();
      }
    } catch (err: any) {
      setImportResult({ error: err.message || "Failed to import attendance sheet" });
    } finally {
      setUploading(false);
    }
  };

  /** Decides the submission that was opened (review #33); a stale one is refused and the queue reloads. */
  const decide = async (item: any, kind: "approve" | "reject") => {
    const fallback = kind === "approve" ? "Approval failed" : "Rejection failed";
    const request = studentDecisionRequest(
      item,
      kind,
      kind === "reject" ? "ID card text does not match university record" : undefined,
    );
    if (!request) {
      setError("This submission cannot be decided. Reload the queue.");
      return;
    }
    setLoading(true);
    setError("");
    try {
      const res = await fetch(`${API_BASE_URL}${request.path}`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${localStorage.getItem("accessToken")}`,
        },
        body: JSON.stringify(request.body),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error(data?.message || fallback);
    } catch (err: any) {
      setError(err.message || fallback);
    } finally {
      setSelectedNotification(null);
      fetchPendingVerifications();
      setLoading(false);
    }
  };
  const handleApprove = (item: any) => decide(item, "approve");
  const handleReject = (item: any) => decide(item, "reject");

  return (
    <SectionPage
      title="Student Verification Portal"
      subtitle="AI-assisted ID OCR matching against LJ University Master Attendance Database"
      action={
        <div className="flex items-center gap-2">
          <div className="relative w-64">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="Search by name or ID…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="h-10 rounded-2xl border-border/60 bg-secondary/40 pl-9 text-xs focus-visible:ring-primary"
            />
          </div>
        </div>
      }
    >
      {error && (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      )}
      <Tabs value={tab} onValueChange={setTab} className="w-full">
        <TabsList
          className={cn(
            "grid w-full rounded-2xl bg-secondary/50 p-1",
            showExceptions ? "grid-cols-3" : "grid-cols-2",
          )}
        >
          <TabsTrigger value="pending" className="rounded-xl text-xs font-semibold">
            <UserCheck className="mr-1.5 h-4 w-4" /> Manual Review ({notifications.length})
          </TabsTrigger>
          <TabsTrigger value="master" className="rounded-xl text-xs font-semibold">
            <Database className="mr-1.5 h-4 w-4" /> Master Database (
            {totalMasterCount || masterStudents.length})
          </TabsTrigger>
          {showExceptions && (
            <TabsTrigger value="exceptions" className="rounded-xl text-xs font-semibold">
              <AlertTriangle className="mr-1.5 h-4 w-4" /> Exceptions
            </TabsTrigger>
          )}
        </TabsList>

        {showExceptions && (
          <TabsContent value="exceptions" className="mt-6">
            {tab === "exceptions" && (
              <ExceptionsQueue
                role={member?.effectiveAdminRole}
                onOpenIdReview={() => setTab("pending")}
              />
            )}
          </TabsContent>
        )}

        <TabsContent value="pending" className="mt-6 space-y-4">
          <div className="overflow-hidden rounded-3xl border border-border/60 bg-card shadow-elegant">
            <div className="p-4 font-semibold text-xs border-b border-border/60 uppercase tracking-wider text-muted-foreground grid grid-cols-12 gap-4">
              <span className="col-span-4">Student Details</span>
              <span className="col-span-3">Enrollment / University</span>
              <span className="col-span-2">Match Status</span>
              <span className="col-span-3 text-right">Actions</span>
            </div>

            {notifications.length === 0 ? (
              <div className="p-8 text-center text-xs text-muted-foreground">
                <CheckCircle2 className="mx-auto h-8 w-8 text-primary/40 mb-2" />
                No student ID submissions require manual review. Normal registrations activate after
                OTP.
              </div>
            ) : (
              notifications.map((item) => (
                <div
                  key={item._id}
                  className="grid grid-cols-12 gap-4 p-4 items-center border-b border-border/60 last:border-0 hover:bg-secondary/20 transition-colors"
                >
                  <div className="col-span-4">
                    <div className="text-sm font-bold text-foreground">
                      {item.studentDetails?.fullName || item.userId?.fullName || "Student User"}
                    </div>
                    <div className="text-xs text-muted-foreground">
                      {item.studentDetails?.email || item.userId?.email}
                    </div>
                  </div>

                  <div className="col-span-3 text-xs">
                    <div className="font-mono font-bold text-primary">
                      {item.studentDetails?.enrollmentNumber ||
                        item.userId?.enrollmentNumber ||
                        "N/A"}
                    </div>
                    <div className="text-muted-foreground">
                      {item.studentDetails?.university ||
                        item.userId?.universityName ||
                        "LJ University"}
                    </div>
                  </div>

                  <div className="col-span-2">
                    <Badge
                      variant="outline"
                      className={cn(
                        "text-[10px] font-bold px-2 py-0.5",
                        item.verificationScore >= 90
                          ? "bg-emerald-soft text-primary border-primary/30"
                          : "bg-warning/15 text-warning border-warning/30",
                      )}
                    >
                      {item.verificationScore}% Score
                    </Badge>
                  </div>

                  <div className="col-span-3 flex items-center justify-end gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setSelectedNotification(item)}
                    >
                      <Eye className="mr-1 h-3.5 w-3.5" /> View Audit
                    </Button>
                    <Button
                      size="sm"
                      onClick={() => handleApprove(item)}
                      className="bg-brand-gradient text-brand-foreground shadow-sm"
                    >
                      <CheckCircle2 className="mr-1 h-4 w-4" /> Accept ID
                    </Button>
                  </div>
                </div>
              ))
            )}
          </div>
        </TabsContent>

        <TabsContent value="master" className="mt-6 space-y-4">
          <div className="rounded-3xl border-2 border-dashed border-primary/40 bg-emerald-soft p-6 text-center">
            <div className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-brand-gradient text-white shadow-glow">
              <Upload className="h-6 w-6" />
            </div>
            <h3 className="mt-3 text-sm font-bold">Import Attendance Sheet (PDF or CSV)</h3>
            <p className="text-xs text-muted-foreground mt-1">
              Supports `SEM-4-FINAL ATTENDNACE SUMMERY-TILL-22.04.2026.pdf` or any CSV/PDF
              containing student enrollment records.
            </p>
            {can(member?.effectiveAdminRole, "roster.import") && (
              <div className="mx-auto mt-4 max-w-xs text-left">
                <label htmlFor="roster-institute" className="text-xs font-semibold">
                  Institute for rows without one (optional)
                </label>
                <select
                  id="roster-institute"
                  value={importInstitute}
                  onChange={(e) => setImportInstitute(e.target.value)}
                  className="mt-1 h-9 w-full rounded-xl border border-border bg-background px-2 text-xs"
                >
                  <option value="">None: use the file's institute column</option>
                  {(campusConfig?.institutes ?? []).map((i) => (
                    <option key={i.code} value={i.code}>
                      {i.name} ({i.code})
                    </option>
                  ))}
                </select>
              </div>
            )}
            {can(member?.effectiveAdminRole, "roster.import") ? (
              <label className="mt-4 inline-flex cursor-pointer items-center gap-2 rounded-2xl bg-brand-gradient px-4 py-2.5 text-xs font-semibold text-white shadow-glow hover:opacity-90">
                {uploading ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <FileText className="h-4 w-4" />
                )}
                {uploading ? "Processing & Extracting Records..." : "Select PDF or CSV File"}
                <input
                  type="file"
                  accept=".pdf,.csv"
                  className="hidden"
                  onChange={handleFileUpload}
                />
              </label>
            ) : (
              <p role="note" className="mt-4 text-xs font-semibold text-muted-foreground">
                Only System Admins can import the roster. You can still search it below.
              </p>
            )}

            {importResult && (
              <div className="mt-4 rounded-2xl bg-card p-3 text-xs text-left border border-border">
                {importResult.error ? (
                  <span className="text-destructive">{importResult.error}</span>
                ) : (
                  <div className="text-foreground font-medium">
                    Import Result for{" "}
                    <span className="font-bold text-primary">{importResult.fileName}</span>:
                    Processed: {importResult.summary?.totalProcessed}, Inserted:{" "}
                    {importResult.summary?.inserted}, Updated: {importResult.summary?.updated}
                    {typeof importResult.summary?.withInstitute === "number" && (
                      <>
                        , With institute: {importResult.summary.withInstitute}, Campus access
                        confirmed: {importResult.summary.affiliationsUpdated ?? 0}
                        {Object.keys(importResult.summary.unknownInstitutes ?? {}).length > 0 &&
                          `, Unknown institute values ignored: ${Object.keys(
                            importResult.summary.unknownInstitutes,
                          ).join(", ")}`}
                      </>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="overflow-hidden rounded-3xl border border-border/60 bg-card shadow-elegant">
            <div className="p-4 font-semibold text-xs border-b border-border/60 uppercase tracking-wider text-muted-foreground flex justify-between">
              <span>Enrollment / Student Name / University</span>
              <span>Source Sheet</span>
            </div>
            {masterStudents.length === 0 ? (
              <div className="p-6 text-center text-xs text-muted-foreground">
                No Master Student Records found. Upload an attendance sheet above to import records.
              </div>
            ) : (
              masterStudents.map((st) => (
                <div
                  key={st._id}
                  className="flex items-center justify-between p-4 border-b border-border/60 last:border-0 hover:bg-secondary/20"
                >
                  <div>
                    <div className="text-sm font-semibold">{st.studentName}</div>
                    <div className="text-xs text-muted-foreground">
                      <span className="font-mono font-bold text-primary">
                        {st.enrollmentNumber}
                      </span>{" "}
                      · {st.universityName}{" "}
                      {st.mobileNumber && st.mobileNumber !== "N/A"
                        ? `· Mobile: ${st.mobileNumber}`
                        : ""}
                    </div>
                  </div>
                  <Badge variant="outline" className="text-[10px]">
                    {st.sourceFile || "Uploaded Sheet"}
                  </Badge>
                </div>
              ))
            )}
          </div>
        </TabsContent>
      </Tabs>

      {/* Audit Modal */}
      {selectedNotification && (
        <Dialog open={!!selectedNotification} onOpenChange={() => setSelectedNotification(null)}>
          <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <ShieldCheck className="h-5 w-5 text-primary" /> Student ID Verification Audit:{" "}
                {selectedNotification.studentDetails?.fullName ||
                  selectedNotification.userId?.fullName}
              </DialogTitle>
              <DialogDescription>
                Review OCR extracted text, database master match, and verification score.
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-4 text-xs">
              <div className="flex items-center justify-between rounded-2xl bg-emerald-soft p-4 border border-primary/30">
                <div>
                  <div className="text-sm font-bold text-foreground">
                    Verification Score:{" "}
                    <span className="text-primary">{selectedNotification.verificationScore}%</span>
                  </div>
                  <div className="text-xs text-muted-foreground mt-0.5">
                    {selectedNotification.verifiedByAI
                      ? "AI Auto-Verified (Score ≥ 90%)"
                      : "Requires Manual Operator Decision"}
                  </div>
                </div>
                <Badge
                  className={
                    selectedNotification.verificationScore >= 90
                      ? "bg-primary text-white"
                      : "bg-warning text-white"
                  }
                >
                  {selectedNotification.verificationScore >= 90
                    ? "High Confidence Match"
                    : "Review Needed"}
                </Badge>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="rounded-2xl border p-2 bg-secondary/20">
                  <div className="font-semibold text-muted-foreground mb-1">ID Card Front</div>
                  <SecureDocumentImage
                    stored={
                      selectedNotification.idCardImages?.front ||
                      selectedNotification.userId?.idCardFront
                    }
                    subjectId={String(
                      selectedNotification.userId?._id ?? selectedNotification.userId ?? "",
                    )}
                    alt="Front ID"
                    className="rounded-xl max-h-48 w-full object-cover border"
                  />
                </div>
                <div className="rounded-2xl border p-2 bg-secondary/20">
                  <div className="font-semibold text-muted-foreground mb-1">ID Card Back</div>
                  <SecureDocumentImage
                    stored={
                      selectedNotification.idCardImages?.back ||
                      selectedNotification.userId?.idCardBack
                    }
                    subjectId={String(
                      selectedNotification.userId?._id ?? selectedNotification.userId ?? "",
                    )}
                    alt="Back ID"
                    className="rounded-xl max-h-48 w-full object-cover border"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="rounded-2xl border p-3 bg-card">
                  <div className="font-bold text-foreground mb-2 flex items-center gap-1">
                    <Sparkles className="h-4 w-4 text-primary" /> Extracted OCR Data
                  </div>
                  <div className="space-y-1 text-muted-foreground">
                    <div>
                      Name:{" "}
                      <span className="font-semibold text-foreground">
                        {selectedNotification.ocrData?.studentName ||
                          selectedNotification.studentDetails?.fullName ||
                          "Not Extracted"}
                      </span>
                    </div>
                    <div>
                      Enrollment:{" "}
                      <span className="font-mono font-semibold text-foreground">
                        {selectedNotification.ocrData?.enrollmentNumber ||
                          selectedNotification.studentDetails?.enrollmentNumber ||
                          "Not Extracted"}
                      </span>
                    </div>
                    <div>
                      University:{" "}
                      <span className="font-semibold text-foreground">
                        {selectedNotification.ocrData?.universityName ||
                          selectedNotification.studentDetails?.university ||
                          "LJ University"}
                      </span>
                    </div>
                    <div>
                      Mobile:{" "}
                      <span className="font-semibold text-foreground">
                        {selectedNotification.ocrData?.mobileNumber || "N/A"}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="rounded-2xl border p-3 bg-card">
                  <div className="font-bold text-foreground mb-2 flex items-center gap-1">
                    <Database className="h-4 w-4 text-primary" /> Matched Database Record
                  </div>
                  <div className="space-y-1 text-muted-foreground">
                    <div>
                      Name:{" "}
                      <span className="font-semibold text-foreground">
                        {selectedNotification.masterData?.studentName ||
                          selectedNotification.studentDetails?.fullName}
                      </span>
                    </div>
                    <div>
                      Enrollment:{" "}
                      <span className="font-mono font-semibold text-foreground">
                        {selectedNotification.masterData?.enrollmentNumber ||
                          selectedNotification.studentDetails?.enrollmentNumber}
                      </span>
                    </div>
                    <div>
                      University:{" "}
                      <span className="font-semibold text-foreground">
                        {selectedNotification.masterData?.universityName || "LJ University"}
                      </span>
                    </div>
                    <div>
                      Mobile:{" "}
                      <span className="font-semibold text-foreground">
                        {selectedNotification.masterData?.mobileNumber || "N/A"}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <Button
                  variant="outline"
                  onClick={() => handleReject(selectedNotification)}
                  disabled={loading}
                  className="border-destructive/30 text-destructive hover:bg-destructive/10"
                >
                  <XCircle className="mr-1 h-4 w-4" /> Reject ID
                </Button>
                <Button
                  onClick={() => handleApprove(selectedNotification)}
                  disabled={loading}
                  className="bg-brand-gradient text-brand-foreground shadow-glow"
                >
                  <CheckCircle2 className="mr-1 h-4 w-4" /> Accept Student ID
                </Button>
              </div>
            </div>
          </DialogContent>
        </Dialog>
      )}
    </SectionPage>
  );
}
