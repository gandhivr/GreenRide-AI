export type NavItem = {
  title: string;
  url: string;
  icon: string;
  badge?: string;
  /** Admin roles allowed to see this item (omit = everyone). */
  roles?: string[];
};

export const SIDEBAR_MAIN: NavItem[] = [
  { title: "Dashboard", url: "/app", icon: "LayoutDashboard" },
  { title: "Find Ride", url: "/app/find", icon: "Search" },
  { title: "Offer Ride", url: "/app/offer", icon: "Car" },
  { title: "My Bookings", url: "/app/bookings", icon: "Ticket", badge: "3" },
  { title: "Ride History", url: "/app/history", icon: "History" },
  { title: "Messages", url: "/app/messages", icon: "MessageSquare", badge: "5" },
  { title: "Notifications", url: "/app/notifications", icon: "Bell" },
];

export const SIDEBAR_INSIGHTS: NavItem[] = [
  { title: "Leaderboard", url: "/app/leaderboard", icon: "Trophy" },
  { title: "Green Dashboard", url: "/app/green", icon: "Leaf" },
  { title: "Analytics", url: "/app/analytics", icon: "BarChart3" },
];

export const SIDEBAR_ACCOUNT: NavItem[] = [
  { title: "Profile", url: "/app/profile", icon: "User" },
  { title: "Settings", url: "/app/settings", icon: "Settings" },
  { title: "Admin", url: "/app/admin", icon: "ShieldCheck" },
];

export const RIDES = [
  {
    id: "r1",
    driver: "Aditi Sharma",
    avatar: "AS",
    from: "North Gate Hostel",
    to: "Main Campus — Block A",
    time: "08:15 AM",
    date: "Today",
    seats: 3,
    price: 22,
    rating: 4.9,
    trust: 96,
    aiMatch: 98,
    eta: "12 min",
    distance: "3.4 km",
    vehicle: "Tesla Model 3",
    plate: "KA 05 GR 4421",
    tags: ["Women only", "AC", "Music"],
    green: true,
  },
  {
    id: "r2",
    driver: "Rohan Verma",
    avatar: "RV",
    from: "East Residency",
    to: "Engineering Block",
    time: "08:30 AM",
    date: "Today",
    seats: 2,
    price: 18,
    rating: 4.8,
    trust: 92,
    aiMatch: 94,
    eta: "9 min",
    distance: "2.1 km",
    vehicle: "Ather 450X",
    plate: "KA 03 EV 8812",
    tags: ["Helmet", "EV"],
    green: true,
  },
  {
    id: "r3",
    driver: "Priya Nair",
    avatar: "PN",
    from: "Library Lane",
    to: "Innovation Hub",
    time: "09:00 AM",
    date: "Today",
    seats: 4,
    price: 25,
    rating: 5.0,
    trust: 99,
    aiMatch: 91,
    eta: "15 min",
    distance: "4.8 km",
    vehicle: "Hyundai Ioniq",
    plate: "KA 01 EV 2201",
    tags: ["Luggage", "Music", "AC"],
    green: true,
  },
  {
    id: "r4",
    driver: "Kabir Menon",
    avatar: "KM",
    from: "South Gate",
    to: "Sports Complex",
    time: "07:45 AM",
    date: "Today",
    seats: 1,
    price: 15,
    rating: 4.7,
    trust: 88,
    aiMatch: 86,
    eta: "6 min",
    distance: "1.6 km",
    vehicle: "Bajaj Chetak",
    plate: "KA 02 EC 9911",
    tags: ["Helmet", "EV"],
    green: true,
  },
];

export const LEADERS = [
  { rank: 1, name: "Ananya Iyer", college: "CS '26", points: 4820, rides: 142, avatar: "AI", trend: "+12%" },
  { rank: 2, name: "Vihaan Patel", college: "ME '25", points: 4610, rides: 138, avatar: "VP", trend: "+9%" },
  { rank: 3, name: "Sara Khan", college: "EE '27", points: 4390, rides: 129, avatar: "SK", trend: "+7%" },
  { rank: 4, name: "Dev Malhotra", college: "CS '25", points: 4110, rides: 121, avatar: "DM", trend: "+5%" },
  { rank: 5, name: "Mira Kapoor", college: "AR '26", points: 3980, rides: 118, avatar: "MK", trend: "+4%" },
  { rank: 6, name: "Aarav Singh", college: "CE '25", points: 3720, rides: 109, avatar: "AS", trend: "+3%" },
  { rank: 7, name: "Isha Rao", college: "IT '27", points: 3540, rides: 104, avatar: "IR", trend: "+2%" },
];

export const ACTIVITY = [
  { t: "5 min ago", title: "Ride confirmed with Aditi Sharma", desc: "North Gate → Block A · 08:15 AM", type: "confirm" },
  { t: "1 hr ago", title: "You earned 24 Green Points", desc: "Shared ride with 3 students", type: "green" },
  { t: "Today", title: "New badge unlocked: Eco Streak", desc: "5 green rides in a row", type: "badge" },
  { t: "Yesterday", title: "Trip completed with Rohan Verma", desc: "Rated 5 stars · saved 1.2 kg CO₂", type: "trip" },
];
