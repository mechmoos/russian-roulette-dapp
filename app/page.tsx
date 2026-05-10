"use client";

import { ThemeToggle } from "./components/theme-toggle";
import { ClusterSelect } from "./components/cluster-select";
import { WalletButton } from "./components/wallet-button";
import { RouletteGame } from "./components/roulette-game";

export default function Home() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      {/* Header */}
      <header className="mx-auto flex max-w-5xl items-center justify-between px-6 py-4">
        <div className="flex items-center gap-2">
          <span className="font-black tracking-[0.2em] text-sm uppercase text-white/80">
            Russian Roulette
          </span>
          <span className="rounded-full bg-red-600/15 px-2 py-0.5 text-[10px] font-bold uppercase tracking-widest text-red-500 border border-red-600/20">
            Solana
          </span>
        </div>

        <div className="flex items-center gap-3">
          <ThemeToggle />
          <ClusterSelect />
          <WalletButton />
        </div>
      </header>

      {/* Main content */}
      <main className="mx-auto max-w-5xl px-6 pb-16 pt-6">
        {/* Sub-heading */}
        <div className="mb-8 text-center">
          <p className="text-sm text-zinc-600">
            5/6 chambers are empty. 1 is loaded.{" "}
            <span className="text-red-600 font-semibold">
              Do you feel lucky?
            </span>
          </p>
        </div>

        {/* Game card */}
        <RouletteGame />

        {/* Footer note */}
        <p className="mt-8 text-center text-xs text-zinc-800">
          Smart-contract enforced &bull; Verifiable on-chain randomness via
          SlotHashes
        </p>
      </main>
    </div>
  );
}
