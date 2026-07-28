"use client";

import Image from "next/image";
import Link from "next/link";
import { User, ArrowUpRight, LogOut } from "lucide-react";
import { useIdentity } from "@/lib/supabase/useIdentity";
import { signOut } from "@/app/actions";

interface AppHeaderProps {
  homeHref: string;
  variant?: "overlay" | "solid";
  displayNameOverride?: string;
  actions?: React.ReactNode;
}

// Shared across LandingPage/MissionHub/ResultsPage so the logo->home link and
// the identity chip (real account name + sign-out, or guest name) only exist
// once. `variant` keeps Landing's floating hero-overlay look distinct from
// Hub/Results' solid sticky bar — a deliberate visual difference, not drift.
export default function AppHeader({ homeHref, variant = "solid", displayNameOverride, actions }: AppHeaderProps) {
  const identity = useIdentity();
  const displayName = identity.isLoggedIn ? identity.displayName : displayNameOverride || "Guest User";

  return (
    <header className={`app-header app-header--${variant}`}>
      <Link href={homeHref} aria-label="Kembali ke beranda" className="app-header__logo-link">
        <Image src="/logo.png" alt="GenSiaga" width={120} height={36} priority className="app-header__logo" />
      </Link>

      <div className="app-header__right">
        {actions}
        <div className="app-header__user">
          <User size={14} color="#4ade80" strokeWidth={2.5} />
          <span className="app-header__user-label">{displayName}</span>
          {identity.isLoggedIn ? (
            <form action={signOut}>
              <button type="submit" className="app-header__avatar" title="Keluar dari akun">
                <LogOut size={14} strokeWidth={2.5} />
              </button>
            </form>
          ) : (
            <div className="app-header__avatar">
              <ArrowUpRight size={14} strokeWidth={2.5} />
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
