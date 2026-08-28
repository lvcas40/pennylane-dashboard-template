import { LogOut } from "lucide-react";
import { RefreshButton } from "./RefreshButton";
import { PeriodSelector } from "./PeriodSelector";

interface PeriodProps {
  selectedMonth: string;
  months: string[];
  isPartial: boolean;
  lastComplete: string;
}

// En-tête commun : contexte de page, période, actualiser, déconnexion.
// `subtitle` sert de titre de page ; `period` (optionnel) affiche le sélecteur.
export function AppHeader({ subtitle, period }: { subtitle?: string; period?: PeriodProps }) {
  return (
    <header className="sticky top-0 z-20 border-b border-border bg-surface/85 backdrop-blur">
      <div className="mx-auto max-w-6xl px-4 sm:px-6 py-3 flex items-center gap-4 flex-wrap">
        <div className="mr-auto min-w-0">
          <div className="font-display text-[10.5px] font-bold uppercase tracking-[0.12em] text-muted">
            Ma Société · Finances
          </div>
          <h1 className="font-display text-lg font-extrabold text-foreground leading-tight truncate">
            {subtitle ?? "Finances"}
          </h1>
        </div>
        {period && (
          <div className="order-last w-full border-t border-border pt-3 mt-1">
            <PeriodSelector {...period} />
          </div>
        )}
        <RefreshButton />
        <form action="/api/logout" method="post">
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 rounded-full border border-border px-3.5 py-1.5 text-sm font-medium text-muted hover:border-danger hover:text-danger transition-colors"
          >
            <LogOut size={14} />
            <span className="hidden sm:inline">Déconnexion</span>
          </button>
        </form>
      </div>
    </header>
  );
}
