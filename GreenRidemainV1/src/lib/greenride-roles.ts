import type { NavItem } from "./greenride-data";
import { CAPABILITY_ROLES } from "./admin-permissions";
import { SOS_ENABLED } from "./features";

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

const STUDENT_ITEMS: NavItem[] = [
  { title: "Home", url: "/student/dashboard", icon: "Compass" },
  { title: "Find a Ride", url: "/student/find", icon: "Search" },
  { title: "My Rides", url: "/student/bookings", icon: "Car" },
  { title: "Community", url: "/student/community", icon: "Users" },
  { title: "Account & Safety", url: "/student/profile", icon: "User" },
];

const DRIVER_ITEMS: NavItem[] = [
  { title: "Home", url: "/driver/dashboard", icon: "Compass" },
  { title: "Offer Ride", url: "/driver/offer", icon: "PlusCircle" },
  { title: "Ride Requests", url: "/driver/requests", icon: "Inbox" },
  { title: "My Rides", url: "/driver/today", icon: "Car" },
  { title: "Ride History", url: "/driver/history", icon: "History" },
  { title: "Account & Settings", url: "/driver/profile", icon: "User" },
];

const ADMIN_ITEMS: NavItem[] = [
  { title: "Dashboard", url: "/admin/dashboard", icon: "LayoutDashboard" },
  {
    title: "Live Rides",
    url: "/admin/rides",
    icon: "Radio",
    roles: CAPABILITY_ROLES["rides.monitor"],
  },
  { title: "Users", url: "/admin/users", icon: "Users", roles: CAPABILITY_ROLES["users.read"] },
  { title: "Drivers", url: "/admin/drivers", icon: "Car", roles: CAPABILITY_ROLES["drivers.read"] },
  {
    title: "Student Verification",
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
  {
    title: "Announcements",
    url: "/admin/announcements",
    icon: "Megaphone",
    roles: CAPABILITY_ROLES["announcements.manage"],
  },
  { title: "Carbon", url: "/admin/carbon", icon: "Leaf", roles: CAPABILITY_ROLES["carbon.read"] },
  {
    title: "Pickup Heatmap",
    url: "/admin/heatmap",
    icon: "Map",
    roles: CAPABILITY_ROLES["heatmap.read"],
  },
  { title: "Analytics", url: "/admin/analytics", icon: "BarChart3" },
];

export const ROLES: Record<Role, RoleConfig> = {
  student: {
    key: "student",
    label: "Student",
    emoji: "",
    tagline: "Passenger",
    description: "Find safe, verified rides across campus with intelligent corridor matching.",
    bullets: [
      "Smart route matching",
      "Green points & badges",
      SOS_ENABLED ? "SOS + live GPS tracking" : "Live GPS tracking",
    ],
    icon: "GraduationCap",
    accent: "from-emerald-400 to-teal-500",
    ring: "ring-emerald-500/30",
    home: "/student/dashboard",
    identity: {
      name: "Ananya Iyer",
      sub: "Computer Eng '26 · LJ University",
      initials: "AI",
      trust: "Trust 96",
    },
    sections: [{ label: "Navigation", items: STUDENT_ITEMS }],
    quickActions: [
      { label: "Search Ride", icon: "Search", href: "/student/find" },
      { label: "Book Ride", icon: "Ticket", href: "/student/find" },
      { label: "Cancel Ride", icon: "XCircle", href: "/student/bookings" },
      { label: "View Driver", icon: "User", href: "/student/bookings" },
      { label: "Track Ride", icon: "MapPin", href: "/student/bookings" },
      ...(SOS_ENABLED ? [{ label: "SOS", icon: "Siren", href: "/student/sos" }] : []),
      { label: "Rate Driver", icon: "Star", href: "/student/history" },
    ],
  },
  driver: {
    key: "driver",
    label: "Driver",
    emoji: "",
    tagline: "Driver workspace",
    description: "Offer rides, earn points, and cut campus emissions.",
    bullets: ["Ride offering & schedules", "Passenger requests", "Route & eco analytics"],
    icon: "Car",
    accent: "from-sky-400 to-indigo-500",
    ring: "ring-sky-500/30",
    home: "/driver/dashboard",
    identity: {
      name: "Aditi Sharma",
      sub: "Mech Eng '25 · LJ University",
      initials: "AS",
      trust: "5.0 ★",
    },
    sections: [{ label: "Navigation", items: DRIVER_ITEMS }],
    quickActions: [
      { label: "Create Ride", icon: "Plus", href: "/driver/offer" },
      { label: "Edit Ride", icon: "Pencil", href: "/driver/manage" },
      { label: "Cancel Ride", icon: "XCircle", href: "/driver/manage" },
      { label: "Accept Ride", icon: "CheckCircle2", href: "/driver/requests" },
      { label: "Reject Ride", icon: "X", href: "/driver/requests" },
      { label: "Start Ride", icon: "Play", href: "/driver/today" },
      { label: "End Ride", icon: "Square", href: "/driver/today" },
      { label: "Share Live Location", icon: "MapPin", href: "/driver/today" },
      { label: "Chat", icon: "MessageSquare", href: "/driver/messages" },
      ...(SOS_ENABLED ? [{ label: "SOS", icon: "Siren", href: "/driver/today" }] : []),
    ],
  },
  admin: {
    key: "admin",
    label: "Admin",
    emoji: "",
    tagline: "Campus operator",
    description: SOS_ENABLED
      ? "Verify users, monitor SOS reports, and analyze impact."
      : "Verify users and drivers, confirm campus access, and analyze impact.",
    bullets: [
      "User & vehicle verification",
      SOS_ENABLED ? "SOS + safety oversight" : "Campus access confirmation",
      "Campus-wide analytics",
    ],
    icon: "ShieldCheck",
    accent: "from-fuchsia-500 to-purple-600",
    ring: "ring-fuchsia-500/30",
    home: "/admin/dashboard",
    identity: {
      name: "Dr. R. Nair",
      sub: "GreenRide admin · LJ University",
      initials: "RN",
      trust: "Admin",
    },
    sections: [{ label: "Operations Hub", items: ADMIN_ITEMS }],
    quickActions: [
      { label: "Verify students", icon: "CheckCircle2", href: "/admin/students" },
      { label: "Review drivers", icon: "Car", href: "/admin/drivers" },
      ...(SOS_ENABLED ? [{ label: "Review SOS", icon: "AlertTriangle", href: "/admin/sos" }] : []),
    ],
  },
};
