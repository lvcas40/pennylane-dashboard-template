"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  Scale,
  Banknote,
  Receipt,
  Gauge,
  Wallet,
  LineChart,
  Users,
  Truck,
  Coffee,
  AlertTriangle,
  Package,
  Inbox,
  Settings,
  Menu,
  X,
  type LucideIcon,
} from "lucide-react";

// Navigation à deux groupes : Piloter (synthèse) + Explorer (détail). Config à part.
type NavEntry = { href: string; label: string; icon: LucideIcon };

const PILOTER: NavEntry[] = [
  { href: "/", label: "Vue d’ensemble", icon: LayoutDashboard },
  { href: "/bilan", label: "Bilan", icon: Scale },
  { href: "/revenus", label: "Revenus", icon: Banknote },
  { href: "/charges", label: "Charges", icon: Receipt },
  { href: "/rentabilite", label: "Rentabilité", icon: Gauge },
  { href: "/tresorerie", label: "Trésorerie", icon: Wallet },
  { href: "/projection", label: "Projection", icon: LineChart },
];
const EXPLORER: NavEntry[] = [
  { href: "/clients", label: "Clients", icon: Users },
  { href: "/fournisseurs", label: "Fournisseurs", icon: Truck },
  { href: "/machines", label: "Machines", icon: Coffee },
  { href: "/impayes", label: "Impayés", icon: AlertTriangle },
  { href: "/oneoff", label: "One-off", icon: Package },
  { href: "/classer", label: "À classer", icon: Inbox },
];

function isActive(pathname: string, href: string): boolean {
  return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);
}

function NavLink({
  entry,
  active,
  onNavigate,
}: {
  entry: NavEntry;
  active: boolean;
  onNavigate?: () => void;
}) {
  const Icon = entry.icon;
  return (
    <Link
      href={entry.href}
      onClick={onNavigate}
      aria-current={active ? "page" : undefined}
      className={`relative flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm transition-colors ${
        active
          ? "bg-accent-soft text-foreground font-semibold"
          : "text-muted-strong hover:bg-surface-2 hover:text-foreground"
      }`}
    >
      {active && (
        <span
          aria-hidden
          className="absolute left-0 top-1/2 -translate-y-1/2 h-5 w-[3px] rounded-full bg-accent"
        />
      )}
      <Icon size={16} strokeWidth={2} className={active ? "text-accent" : "text-muted"} />
      <span className="truncate">{entry.label}</span>
    </Link>
  );
}

function Group({
  title,
  items,
  pathname,
  onNavigate,
}: {
  title: string;
  items: NavEntry[];
  pathname: string;
  onNavigate?: () => void;
}) {
  return (
    <div className="mb-5">
      <div className="px-3 mb-1.5 font-display text-[10.5px] font-bold uppercase tracking-[0.1em] text-muted/80">
        {title}
      </div>
      <ul className="flex flex-col gap-0.5">
        {items.map((it) => (
          <li key={it.href}>
            <NavLink entry={it} active={isActive(pathname, it.href)} onNavigate={onNavigate} />
          </li>
        ))}
      </ul>
    </div>
  );
}

function Brand() {
  return (
    <div className="flex items-center gap-2.5 px-4 py-4 border-b border-border">
      <span className="grid place-items-center h-8 w-8 rounded-lg bg-accent text-accent-contrast font-display font-extrabold text-sm shrink-0">
        C
      </span>
      <span className="min-w-0">
        <span className="block font-display font-extrabold text-[15px] leading-tight text-foreground truncate">
          Ma Société
        </span>
        <span className="block text-[11px] text-muted leading-tight">Cockpit financier</span>
      </span>
    </div>
  );
}

function NavContent({ pathname, onNavigate }: { pathname: string; onNavigate?: () => void }) {
  return (
    <div className="flex flex-col h-full">
      <Brand />
      <nav className="flex-1 overflow-y-auto p-3">
        <Group title="Piloter" items={PILOTER} pathname={pathname} onNavigate={onNavigate} />
        <Group title="Explorer" items={EXPLORER} pathname={pathname} onNavigate={onNavigate} />
      </nav>
      <div className="border-t border-border p-3">
        <NavLink
          entry={{ href: "/config", label: "Config", icon: Settings }}
          active={isActive(pathname, "/config")}
          onNavigate={onNavigate}
        />
      </div>
    </div>
  );
}

export function AppNav() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  if (pathname === "/login") return null;

  return (
    <>
      {/* Desktop : barre latérale fixe */}
      <aside className="hidden lg:block w-60 shrink-0 border-r border-border bg-surface sticky top-0 h-screen">
        <NavContent pathname={pathname} />
      </aside>

      {/* Mobile : barre haute avec burger */}
      <div className="lg:hidden sticky top-0 z-30 flex items-center gap-3 border-b border-border bg-surface/90 backdrop-blur px-4 py-2.5">
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label="Ouvrir le menu"
          className="grid place-items-center rounded-lg border border-border h-9 w-9 text-foreground hover:bg-surface-2"
        >
          <Menu size={18} />
        </button>
        <span className="grid place-items-center h-7 w-7 rounded-md bg-accent text-accent-contrast font-display font-extrabold text-xs">
          C
        </span>
        <span className="font-display font-extrabold text-foreground">Ma Société</span>
      </div>

      {/* Mobile : tiroir */}
      {open && (
        <div className="lg:hidden fixed inset-0 z-40" role="dialog" aria-modal="true">
          <div className="absolute inset-0 bg-foreground/30 backdrop-blur-sm" onClick={() => setOpen(false)} />
          <div className="absolute inset-y-0 left-0 w-64 max-w-[82%] bg-surface border-r border-border shadow-pop">
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Fermer le menu"
              className="absolute right-2 top-2 z-10 grid place-items-center rounded-lg h-8 w-8 text-muted hover:bg-surface-2 hover:text-foreground"
            >
              <X size={18} />
            </button>
            <NavContent pathname={pathname} onNavigate={() => setOpen(false)} />
          </div>
        </div>
      )}
    </>
  );
}
