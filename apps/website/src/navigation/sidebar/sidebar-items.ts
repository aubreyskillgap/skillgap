import {
  Banknote,
  Calendar,
  ChartBar,
  Fingerprint,
  Forklift,
  Gauge,
  GraduationCap,
  Kanban,
  LayoutDashboard,
  Lock,
  type LucideIcon,
  Mail,
  Megaphone,
  MessageSquare,
  ReceiptText,
  ShoppingBag,
  SquareArrowUpRight,
  Users,
} from "lucide-react";
import { HiOutlineExclamationTriangle } from "react-icons/hi2";
import { LiaChessKingSolid } from "react-icons/lia";
import { MdOutlineAdminPanelSettings } from "react-icons/md";
import { GiWhistle } from "react-icons/gi";
import { IconType } from "react-icons/lib";
import { IoSettingsOutline } from "react-icons/io5";

export interface NavSubItem {
  title: string;
  url: string;
  icon?: LucideIcon;
  comingSoon?: boolean;
  newTab?: boolean;
  isNew?: boolean;
  requiredPermissions?: string | string[];
}

export interface NavMainItem {
  title: string;
  url: string;
  icon?: LucideIcon | IconType;
  subItems?: NavSubItem[];
  comingSoon?: boolean;
  newTab?: boolean;
  isNew?: boolean;
  requiredPermissions?: string | string[];
}

export interface NavGroup {
  id: number;
  label?: string;
  items: NavMainItem[];
}

export const sidebarItems: NavGroup[] = [
  {
    id: 1,
    label: "Dashboards",
    items: [
      {
        title: "Dashboard",
        url: "/dashboard",
        icon: LayoutDashboard,
        // requiredPermissions: ["view dashboard"],
      },
      {
        title: "Categories",
        url: "/dashboard/categories",
        icon: Kanban,
        requiredPermissions: ["manage categories"],
      },
      {
        title: "Disputes",
        url: "/dashboard/disputes",
        icon: HiOutlineExclamationTriangle,
        requiredPermissions: ["manage disputes"],
      },
      {
        title: "Players",
        url: "/dashboard/players",
        icon: LiaChessKingSolid,
        requiredPermissions: ["manage players"],
      },
      {
        title: "Referees",
        url: "/dashboard/referees",
        icon: GiWhistle,
        requiredPermissions: ["manage referees"],
      },
      {
        title: "Roles & Permissions",
        url: "/dashboard/roles-permissions",
        icon: MdOutlineAdminPanelSettings,
        requiredPermissions: ["manage admins", "manage roles", "manage permissions"],
      },
      {
        title: "System Settings",
        url: "/dashboard/system-settings",
        icon: IoSettingsOutline,
        requiredPermissions: ["manage settings"],
      },
      {
        title: "Broadcasts",
        url: "/dashboard/broadcasts",
        icon: Megaphone,
        requiredPermissions: ["manage notifications"],
      },
    ],
  },
];
