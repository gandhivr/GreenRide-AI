import type { NavItem } from "./greenride-data";

export type Role = "student" | "driver" | "admin";

export type RoleConfig = {
  key: Role;
  label: string;
  emoji: string;
  tagline: string;
  description: string;
  bullets: string[];
  icon: string;
  accent: string;
  ring: string;
  home: string;
  identity: { name: string; sub: string; initials: string; trust: string };
  sections: { label: string; items: NavItem[] }[];
  quickActions: { label: string; icon: string; href?: string }[];
};

const STUDENT_MAIN: NavItem[] = [
  { title: "Dashboard", url: "/student/dashboard", icon: "LayoutDashboard" },
  { title: "Find Ride", url: "/student/find", icon: "Search" },
  { title: "My Bookings", url: "/student/bookings", icon: "Ticket", badge: "3" },
  { title: "Live Tracking", url: "/student/track/r1", icon: "MapPin", badge: "Live" },
  { title: "Ride History", url: "/student/history", icon: "History" },
  { title: "Messages", url: "/student/messages", icon: "MessageSquare", badge: "5" },
  { title: "Notifications", url: "/student/notifications", icon: "Bell" },
  { title: "SOS", url: "/student/sos", icon: "Siren", badge: "!" },
];
const STUDENT_INSIGHTS: NavItem[] = [
  { title: "AI Insights", url: "/student/ai", icon: "Sparkles", badge: "AI" },
  { title: "Leaderboard", url: "/student/leaderboard", icon: "Trophy" },
  { title: "Green Dashboard", url: "/student/green", icon: "Leaf" },
  { title: "Carbon Dashboard", url: "/student/carbon", icon: "Wind" },
  { title: "Route Community", url: "/student/community", icon: "Users" },
  { title: "Campus Events", url: "/student/events", icon: "Calendar" },
];
const STUDENT_ACCOUNT: NavItem[] = [
  { title: "Profile", url: "/student/profile", icon: "User" },
  { title: "Settings", url: "/student/settings", icon: "Settings" },
];

const DRIVER_MAIN: NavItem[] = [
  { title: "Dashboard", url: "/driver/dashboard", icon: "LayoutDashboard" },
  { title: "Offer Ride", url: "/driver/offer", icon: "Car" },
  { title: "Manage Rides", url: "/driver/manage", icon: "SlidersHorizontal" },
  { title: "Booking Requests", url: "/driver/requests", icon: "Inbox", badge: "4" },
  { title: "Today's Rides", url: "/driver/today", icon: "CalendarClock" },
  { title: "Ride History", url: "/driver/history", icon: "History" },
  { title: "Vehicle Management", url: "/driver/vehicles", icon: "Truck" },
  { title: "Messages", url: "/driver/messages", icon: "MessageSquare", badge: "2" },
  { title: "Notifications", url: "/driver/notifications", icon: "Bell" },
];
const DRIVER_INSIGHTS: NavItem[] = [
  { title: "Analytics", url: "/driver/analytics", icon: "BarChart3" },
  { title: "Green Dashboard", url: "/driver/green", icon: "Leaf" },
];
const DRIVER_ACCOUNT: NavItem[] = [
  { title: "Profile", url: "/driver/profile", icon: "User" },
  { title: "Settings", url: "/driver/settings", icon: "Settings" },
];

const ADMIN_MAIN: NavItem[] = [
  { title: "Dashboard", url: "/admin/dashboard", icon: "LayoutDashboard" },
  { title: "Student Verification", url: "/admin/students", icon: "GraduationCap", badge: "12" },
  { title: "Driver Verification", url: "/admin/drivers", icon: "Car", badge: "8" },
  { title: "Vehicle Verification", url: "/admin/vehicles", icon: "Truck", badge: "5" },
  { title: "Manage Users", url: "/admin/users", icon: "Users" },
];
const ADMIN_INSIGHTS: NavItem[] = [
  { title: "Analytics", url: "/admin/analytics", icon: "BarChart3" },
  { title: "Ride Reports", url: "/admin/reports", icon: "FileText" },
  { title: "SOS Reports", url: "/admin/sos", icon: "AlertTriangle", badge: "3" },
  { title: "Campus Heat Map", url: "/admin/heatmap", icon: "Flame" },
  { title: "Carbon Analytics", url: "/admin/carbon", icon: "Wind" },
];
const ADMIN_ACCOUNT: NavItem[] = [
  { title: "Announcements", url: "/admin/announcements", icon: "Megaphone" },
  { title: "Settings", url: "/admin/settings", icon: "Settings" },
];

export const ROLES: Record<Role, RoleConfig> = {
  student: {
    key: "student",
    label: "Student",
    emoji: "👨‍🎓",
    tagline: "Passenger",
    description: "Find safe, verified rides across campus with AI matching.",
    bullets: ["AI ride matching", "Green points & streaks", "SOS + live tracking"],
    icon: "GraduationCap",
    accent: "from-emerald-400 to-teal-500",
    ring: "ring-emerald-500/30",
    home: "/student/dashboard",
    identity: { name: "Ananya Iyer", sub: "CS '26 · MIT", initials: "AI", trust: "Trust 96" },
    sections: [
      { label: "Main", items: STUDENT_MAIN },
      { label: "Insights", items: STUDENT_INSIGHTS },
      { label: "Account", items: STUDENT_ACCOUNT },
    ],
    quickActions: [
      { label: "Search Ride", icon: "Search", href: "/student/find" },
      { label: "Book Ride", icon: "Ticket", href: "/student/find" },
      { label: "Cancel Ride", icon: "XCircle", href: "/student/bookings" },
      { label: "View Driver", icon: "User", href: "/student/bookings" },
      { label: "Track Ride", icon: "MapPin", href: "/student/bookings" },
      { label: "SOS", icon: "Siren" },
      { label: "Rate Driver", icon: "Star", href: "/student/history" },
    ],
  },
  driver: {
    key: "driver",
    label: "Driver",
    emoji: "🚗",
    tagline: "Verified campus driver",
    description: "Offer rides, earn points, and cut campus emissions.",
    bullets: ["Ride offering & pricing", "Passenger requests", "Route + earnings analytics"],
    icon: "Car",
    accent: "from-sky-400 to-indigo-500",
    ring: "ring-sky-500/30",
    home: "/driver/dashboard",
    identity: { name: "Aditi Sharma", sub: "ME '25 · MIT", initials: "AS", trust: "5.0 ★" },
    sections: [
      { label: "Main", items: DRIVER_MAIN },
      { label: "Insights", items: DRIVER_INSIGHTS },
      { label: "Account", items: DRIVER_ACCOUNT },
    ],
    quickActions: [
      { label: "Create Ride", icon: "Plus", href: "/driver/offer" },
      { label: "Edit Ride", icon: "Pencil", href: "/driver/manage" },
      { label: "Cancel Ride", icon: "XCircle", href: "/driver/manage" },
      { label: "Accept Ride", icon: "CheckCircle2", href: "/driver/requests" },
      { label: "Reject Ride", icon: "X", href: "/driver/requests" },
      { label: "Start Ride", icon: "Play", href: "/driver/today" },
      { label: "End Ride", icon: "Square", href: "/driver/today" },
      { label: "Share Live Location", icon: "MapPin" },
      { label: "Chat", icon: "MessageSquare", href: "/driver/messages" },
      { label: "SOS", icon: "Siren" },
    ],
  },
  admin: {
    key: "admin",
    label: "Admin",
    emoji: "🛡️",
    tagline: "Campus operator",
    description: "Verify users, monitor SOS reports, and analyze impact.",
    bullets: ["User & vehicle verification", "SOS + safety oversight", "Campus-wide analytics"],
    icon: "ShieldCheck",
    accent: "from-fuchsia-500 to-purple-600",
    ring: "ring-fuchsia-500/30",
    home: "/admin/dashboard",
    identity: { name: "Dr. R. Nair", sub: "Campus Ops · MIT", initials: "RN", trust: "Admin" },
    sections: [
      { label: "Main", items: ADMIN_MAIN },
      { label: "Insights", items: ADMIN_INSIGHTS },
      { label: "Account", items: ADMIN_ACCOUNT },
    ],
    quickActions: [
      { label: "Approve pending", icon: "CheckCircle2", href: "/admin/students" },
      { label: "Review SOS", icon: "AlertTriangle", href: "/admin/sos" },
      { label: "New announcement", icon: "Megaphone", href: "/admin/announcements" },
    ],
  },
};
