"use client";

import { useState } from "react";

export default function LoginPage() {
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      if (res.ok) {
        // Redirection vers la page demandée (ou l'accueil).
        const params = new URLSearchParams(window.location.search);
        window.location.href = params.get("from") || "/";
        return;
      }
      const data = await res.json().catch(() => ({}));
      setError(data.error || "Connexion impossible.");
    } catch {
      setError("Connexion impossible.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="min-h-screen flex items-center justify-center p-6">
      <form
        onSubmit={onSubmit}
        className="w-full max-w-sm bg-surface border border-border rounded-2xl p-8 shadow-card"
      >
        <div className="mb-6 flex items-center gap-3">
          <span className="grid place-items-center h-10 w-10 rounded-xl bg-accent text-accent-contrast font-display font-extrabold shrink-0">
            C
          </span>
          <div>
            <h1 className="font-display text-lg font-extrabold leading-tight">Ma Société</h1>
            <p className="text-[11px] font-display font-bold uppercase tracking-[0.12em] text-muted">
              Cockpit financier
            </p>
          </div>
        </div>

        <label className="block text-sm font-medium mb-1.5" htmlFor="password">
          Mot de passe
        </label>
        <input
          id="password"
          type="password"
          autoFocus
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className="w-full rounded-lg border border-border bg-surface-2/50 px-3 py-2.5 outline-none focus:border-accent focus:bg-surface"
          placeholder="••••••••••"
        />

        {error && <p className="text-sm text-danger mt-3">{error}</p>}

        <button
          type="submit"
          disabled={loading || password.length === 0}
          className="mt-5 w-full rounded-full bg-accent text-accent-contrast py-2.5 font-semibold hover:bg-accent-hover disabled:opacity-50 transition-colors"
        >
          {loading ? "Connexion…" : "Se connecter"}
        </button>
        <p className="text-xs text-muted mt-4 text-center">Accès réservé aux associés.</p>
      </form>
    </main>
  );
}
