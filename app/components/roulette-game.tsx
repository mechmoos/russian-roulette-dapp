"use client";

import { lamports } from "@solana/kit";
import { useRoulette, type GamePhase } from "../lib/hooks/use-roulette";
import { useWallet } from "../lib/wallet/context";
import { lamportsToSolString } from "../lib/lamports";

// ---- Cylinder SVG -------------------------------------------------------

const CHAMBER_POSITIONS = [
  { cx: 100, cy: 48 }, // 0 — top        (270°)
  { cx: 145, cy: 74 }, // 1 — top-right  (330°)
  { cx: 145, cy: 126 }, // 2 — bot-right  ( 30°)
  { cx: 100, cy: 152 }, // 3 — bottom     ( 90°)
  { cx: 55, cy: 126 }, // 4 — bot-left   (150°)
  { cx: 55, cy: 74 }, // 5 — top-left   (210°)
] as const;

type ChamberVariant = "empty" | "bullet" | "win" | "fatal";

const CHAMBER_COLORS: Record<
  ChamberVariant,
  { outer: string; inner: string; glow?: string }
> = {
  empty: { outer: "#0f0f0f", inner: "#1c1c1c" },
  bullet: { outer: "#dc2626", inner: "#7f1d1d", glow: "#dc2626" },
  win: { outer: "#15803d", inner: "#14532d", glow: "#16a34a" },
  fatal: { outer: "#dc2626", inner: "#450a0a", glow: "#dc2626" },
};

function getChamberVariants(phase: GamePhase): ChamberVariant[] {
  switch (phase) {
    case "won":
      return ["win", "win", "win", "win", "win", "win"];
    case "lost":
      return ["fatal", "empty", "empty", "empty", "empty", "empty"];
    default:
      // idle, depositing, ready, spinning — bullet always visible at top
      return ["bullet", "empty", "empty", "empty", "empty", "empty"];
  }
}

interface CylinderSVGProps {
  phase: GamePhase;
}

function CylinderSVG({ phase }: CylinderSVGProps) {
  const spinning = phase === "spinning" || phase === "depositing";
  const shaking = phase === "lost";
  const variants = getChamberVariants(phase);

  return (
    <div className="relative flex items-center justify-center">
      {/* Ambient glow */}
      <div
        className="pointer-events-none absolute rounded-full blur-2xl transition-all duration-700"
        style={{
          width: 180,
          height: 180,
          backgroundColor:
            phase === "won"
              ? "rgba(22,163,74,0.25)"
              : phase === "lost"
                ? "rgba(220,38,38,0.35)"
                : phase === "spinning"
                  ? "rgba(220,38,38,0.2)"
                  : "rgba(220,38,38,0.12)",
        }}
      />

      <svg
        viewBox="0 0 200 200"
        width={200}
        height={200}
        xmlns="http://www.w3.org/2000/svg"
        style={{
          animation: spinning
            ? "spin-cylinder 0.25s linear infinite"
            : shaking
              ? "shake 0.5s ease-in-out"
              : undefined,
          filter:
            phase === "spinning"
              ? "drop-shadow(0 0 12px rgba(220,38,38,0.6))"
              : undefined,
        }}
      >
        <defs>
          <radialGradient id="bodyGrad" cx="38%" cy="32%" r="70%">
            <stop offset="0%" stopColor="#2a2a2a" />
            <stop offset="60%" stopColor="#141414" />
            <stop offset="100%" stopColor="#060606" />
          </radialGradient>
          <radialGradient id="rimGrad" cx="35%" cy="30%" r="65%">
            <stop offset="0%" stopColor="#4b5563" stopOpacity="0.8" />
            <stop offset="100%" stopColor="#1f2937" stopOpacity="0" />
          </radialGradient>
          {variants.map((v, i) => {
            const color = CHAMBER_COLORS[v];
            if (!color.glow) return null;
            return (
              <radialGradient
                key={i}
                id={`chamberGlow${i}`}
                cx="50%"
                cy="50%"
                r="50%"
              >
                <stop offset="0%" stopColor={color.glow} stopOpacity="0.6" />
                <stop offset="100%" stopColor={color.glow} stopOpacity="0" />
              </radialGradient>
            );
          })}
        </defs>

        {/* ── Outer body ── */}
        <circle
          cx="100"
          cy="100"
          r="92"
          fill="url(#bodyGrad)"
          stroke="#374151"
          strokeWidth="3"
        />
        {/* Rim highlight */}
        <circle cx="100" cy="100" r="89" fill="url(#rimGrad)" />
        {/* Subtle tick marks */}
        {[0, 60, 120, 180, 240, 300].map((deg) => {
          const rad = (deg * Math.PI) / 180;
          const x1 = 100 + 82 * Math.cos(rad);
          const y1 = 100 + 82 * Math.sin(rad);
          const x2 = 100 + 88 * Math.cos(rad);
          const y2 = 100 + 88 * Math.sin(rad);
          return (
            <line
              key={deg}
              x1={x1}
              y1={y1}
              x2={x2}
              y2={y2}
              stroke="#4b5563"
              strokeWidth="1.5"
              strokeLinecap="round"
            />
          );
        })}

        {/* ── Chambers ── */}
        {CHAMBER_POSITIONS.map(({ cx, cy }, i) => {
          const v = variants[i]!;
          const c = CHAMBER_COLORS[v];
          return (
            <g key={i}>
              {/* Glow halo for active chambers */}
              {c.glow && (
                <circle cx={cx} cy={cy} r={26} fill={`url(#chamberGlow${i})`} />
              )}
              {/* Outer rim */}
              <circle
                cx={cx}
                cy={cy}
                r={20}
                fill={c.outer}
                stroke={v === "empty" ? "#2a2a2a" : (c.glow ?? "#374151")}
                strokeWidth={v === "empty" ? "1.5" : "2"}
              />
              {/* Inner depth circle */}
              <circle cx={cx} cy={cy} r={13} fill={c.inner} />
              {/* Deepest point — barrel hole illusion */}
              <circle
                cx={cx}
                cy={cy}
                r={6}
                fill={v === "empty" ? "#050505" : c.inner}
                fillOpacity="0.9"
              />
              {/* Tiny center dot */}
              <circle
                cx={cx}
                cy={cy}
                r={2}
                fill={v === "empty" ? "#111" : c.outer}
                fillOpacity="0.7"
              />
            </g>
          );
        })}

        {/* ── Center hub ── */}
        <circle
          cx="100"
          cy="100"
          r="16"
          fill="#1a1a1a"
          stroke="#374151"
          strokeWidth="2"
        />
        <circle
          cx="100"
          cy="100"
          r="10"
          fill="#111"
          stroke="#262626"
          strokeWidth="1"
        />
        <circle cx="100" cy="100" r="5" fill="#374151" />
        <circle cx="100" cy="100" r="2" fill="#6b7280" />
      </svg>
    </div>
  );
}

// ---- Quick-pick amounts -------------------------------------------------

const QUICK_PICKS = [0.1, 0.5, 1, 2, 5];

// ---- Main component -----------------------------------------------------

export function RouletteGame() {
  const { status } = useWallet();
  const {
    phase,
    betAmount,
    lockedAmount,
    error,
    setBetAmount,
    deposit,
    play,
    reset,
  } = useRoulette();

  const isConnected = status === "connected";
  const isProcessing =
    phase === "checking" || phase === "depositing" || phase === "spinning";

  const lockedSol =
    lockedAmount !== null ? lamportsToSolString(lamports(lockedAmount)) : null;

  return (
    <div className="w-full max-w-lg mx-auto">
      <div
        className="relative overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-950 shadow-[0_30px_100px_-30px_rgba(220,38,38,0.25)]"
        style={{
          background:
            "linear-gradient(160deg,#111 0%,#0a0a0a 50%,#0d0505 100%)",
        }}
      >
        {/* Subtle red top-edge accent */}
        <div className="absolute inset-x-0 top-0 h-px bg-linear-to-r from-transparent via-red-600/60 to-transparent" />

        <div className="px-6 py-8 space-y-6">
          {/* ── Cylinder ── */}
          <div className="flex justify-center">
            <CylinderSVG phase={phase} />
          </div>

          {/* ── Phase content ── */}

          {/* CHECKING — briefly visible on wallet connect */}
          {phase === "checking" && (
            <div className="space-y-4 text-center py-4">
              <h2 className="text-xl font-black uppercase tracking-widest text-white">
                Checking chamber…
              </h2>
              <p className="text-zinc-500 text-sm animate-pulse">
                Looking for an existing bet on-chain
              </p>
            </div>
          )}

          {/* IDLE */}
          {phase === "idle" && (
            <div className="space-y-5">
              <div className="text-center space-y-1.5">
                <h2 className="text-xl font-black tracking-widest uppercase text-white">
                  How much in the chamber?
                </h2>
                <p className="text-sm text-zinc-500">
                  5 in 6 chambers are empty.&nbsp;
                  <span className="text-red-500 font-semibold">
                    1 is loaded.
                  </span>
                </p>
              </div>

              {/* Amount input */}
              <div className="relative">
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  placeholder={isConnected ? "0.00" : "Connect wallet first"}
                  value={betAmount}
                  onChange={(e) => setBetAmount(e.target.value)}
                  disabled={!isConnected}
                  className="w-full rounded-xl border border-zinc-800 bg-zinc-900 px-5 py-4 text-center text-3xl font-bold text-white outline-none placeholder:text-zinc-700 focus:border-red-600/60 focus:ring-2 focus:ring-red-600/20 disabled:cursor-not-allowed disabled:opacity-40 transition-all"
                />
                <span className="pointer-events-none absolute right-5 top-1/2 -translate-y-1/2 text-lg font-semibold text-zinc-500">
                  SOL
                </span>
              </div>

              {/* Quick-pick */}
              {isConnected && (
                <div className="flex gap-2 justify-center flex-wrap">
                  {QUICK_PICKS.map((val) => (
                    <button
                      key={val}
                      onClick={() => setBetAmount(String(val))}
                      className="cursor-pointer rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-sm font-semibold text-zinc-300 transition hover:border-red-600/50 hover:bg-zinc-800 hover:text-white active:scale-95"
                    >
                      {val} SOL
                    </button>
                  ))}
                </div>
              )}

              {/* CTA */}
              {isConnected ? (
                <button
                  onClick={deposit}
                  disabled={!betAmount || parseFloat(betAmount) <= 0}
                  className="w-full cursor-pointer rounded-xl bg-red-600 px-6 py-4 text-base font-black uppercase tracking-widest text-white shadow-lg shadow-red-900/40 transition hover:bg-red-500 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40"
                >
                  🔫 Load the Chamber
                </button>
              ) : (
                <div className="w-full rounded-xl border border-zinc-800 bg-zinc-900/50 px-6 py-4 text-center text-sm font-medium text-zinc-600">
                  Connect your wallet to play
                </div>
              )}

              <p className="text-center text-xs text-zinc-700">
                Powered by Solana &bull; Smart-contract enforced odds
              </p>
            </div>
          )}

          {/* DEPOSITING */}
          {phase === "depositing" && (
            <div className="space-y-4 text-center py-4">
              <h2 className="text-xl font-black uppercase tracking-widest text-white">
                Loading your bet…
              </h2>
              <p className="text-zinc-500 text-sm">
                Locking{" "}
                <span className="text-white font-bold">{betAmount} SOL</span>{" "}
                into the chamber
              </p>
              <p className="text-xs text-zinc-700 animate-pulse">
                Waiting for transaction confirmation…
              </p>
            </div>
          )}

          {/* READY */}
          {phase === "ready" && (
            <div className="space-y-5">
              <div className="text-center space-y-1.5">
                <p className="text-sm uppercase tracking-widest text-zinc-600 font-semibold">
                  In the chamber
                </p>
                <h2 className="text-4xl font-black text-white tabular-nums">
                  {lockedSol}{" "}
                  <span className="text-2xl font-semibold text-zinc-400">
                    SOL
                  </span>
                </h2>
                <p className="text-sm text-zinc-600">
                  Backed by smart contract &bull;{" "}
                  <span className="text-green-600 font-semibold">
                    5/6 survive
                  </span>
                </p>
              </div>

              <button
                onClick={play}
                className="w-full cursor-pointer rounded-xl bg-red-600 px-6 py-5 text-lg font-black uppercase tracking-widest text-white shadow-lg shadow-red-900/50 transition hover:bg-red-500 active:scale-[0.98]"
              >
                Pull the Trigger 🎯
              </button>

              <p className="text-center text-xs text-zinc-700">
                1-in-6 chance you lose it all. Are you sure?
              </p>
            </div>
          )}

          {/* SPINNING */}
          {phase === "spinning" && (
            <div className="space-y-3 text-center py-4">
              <h2
                className="text-2xl font-black uppercase tracking-widest"
                style={{
                  color: "#dc2626",
                  animation: "flash-red 0.8s ease-in-out infinite",
                }}
              >
                Fate is being decided…
              </h2>
              <p className="text-zinc-600 text-sm">The cylinder is spinning</p>
              <p className="text-xs text-zinc-700 animate-pulse">
                Do not close this window
              </p>
            </div>
          )}

          {/* WON */}
          {phase === "won" && (
            <div className="space-y-5">
              <div className="text-center space-y-2">
                <div className="text-5xl mb-1">🎉</div>
                <h2 className="text-3xl font-black uppercase tracking-widest text-green-400">
                  You Survived
                </h2>
                <p className="text-lg font-bold text-white">
                  Your <span className="text-green-400">{lockedSol} SOL</span>{" "}
                  has been returned
                </p>
                <p className="text-sm text-zinc-600">
                  The bullet wasn&apos;t for you today
                </p>
              </div>

              <div className="rounded-xl border border-green-900/50 bg-green-950/30 px-4 py-3 text-center">
                <p className="text-xs text-green-600 uppercase tracking-widest font-semibold">
                  The loaded chamber didn&apos;t land on you
                </p>
              </div>

              <button
                onClick={reset}
                className="w-full cursor-pointer rounded-xl border border-zinc-700 bg-zinc-900 px-6 py-4 text-base font-black uppercase tracking-widest text-white transition hover:bg-zinc-800 active:scale-[0.98]"
              >
                Play Again
              </button>
            </div>
          )}

          {/* LOST */}
          {phase === "lost" && (
            <div className="space-y-5">
              <div
                className="text-center space-y-2"
                style={{ animation: "shake 0.5s ease-in-out" }}
              >
                <div className="text-5xl mb-1">💀</div>
                <h2 className="text-5xl font-black tracking-widest text-red-600">
                  BANG.
                </h2>
                <p className="text-lg font-bold text-white">
                  Your <span className="text-red-500">{lockedSol} SOL</span> has
                  been taken
                </p>
                <p className="text-sm text-zinc-600">
                  Better luck next time… if there is one.
                </p>
              </div>

              <div className="rounded-xl border border-red-900/50 bg-red-950/20 px-4 py-3 text-center">
                <p className="text-xs text-red-700 uppercase tracking-widest font-semibold">
                  You found the loaded chamber
                </p>
              </div>

              <button
                onClick={reset}
                className="w-full cursor-pointer rounded-xl border border-zinc-700 bg-zinc-900 px-6 py-4 text-base font-black uppercase tracking-widest text-white transition hover:bg-zinc-800 active:scale-[0.98]"
              >
                Play Again
              </button>
            </div>
          )}

          {/* ── Error banner ── */}
          {error && !isProcessing && (
            <div className="rounded-xl border border-red-800/60 bg-red-950/30 px-4 py-3">
              <p className="text-sm text-red-400 leading-relaxed">{error}</p>
            </div>
          )}
        </div>

        {/* Subtle bottom-edge accent */}
        <div className="absolute inset-x-0 bottom-0 h-px bg-linear-to-r from-transparent via-zinc-800/60 to-transparent" />
      </div>
    </div>
  );
}
