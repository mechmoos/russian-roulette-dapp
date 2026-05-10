"use client";

import { useState, useCallback, useEffect } from "react";
import { type Address } from "@solana/kit";
import { useWallet } from "../wallet/context";
import { useSendTransaction } from "./use-send-transaction";
import { useBalance } from "./use-balance";
import { useSolanaClient } from "../solana-client-context";
import { lamportsFromSol } from "../lamports";
import { parseTransactionError } from "../errors";
import {
  findGamePda,
  getDepositInstructionAsync,
  getPlayInstructionAsync,
  fetchMaybeGame,
} from "../../generated/russian_roulette";

// The house wallet address is validated on-chain by the program;
// we pass it here only so the client can construct the instruction.
export const HOUSE_WALLET_ADDRESS =
  "9ycrqFgZ7HJK7faHHbDA7qCr4qD1MDnLibqQjjrYreqr" as Address;

// ---- Types -------------------------------------------------------------

export type GamePhase =
  | "idle"
  | "checking" // briefly shown while checking for an existing PDA on connect
  | "depositing"
  | "ready"
  | "spinning"
  | "won"
  | "lost";

type RouletteState = {
  phase: GamePhase;
  betAmount: string;
  lockedAmount: bigint | null;
  gamePda: Address | null;
  error: string | null;
};

const INITIAL_STATE: RouletteState = {
  phase: "idle",
  betAmount: "",
  lockedAmount: null,
  gamePda: null,
  error: null,
};

// ---- Hook --------------------------------------------------------------

export function useRoulette() {
  const { signer, wallet } = useWallet();
  const { send } = useSendTransaction();
  const client = useSolanaClient();

  const walletAddress = wallet?.account.address;
  const { mutate: mutateBalance } = useBalance(walletAddress);

  const [state, setState] = useState<RouletteState>(INITIAL_STATE);

  // ---- Recover state after page refresh --------------------------------
  // When a wallet connects, check whether an active game PDA already
  // exists on-chain. If it does, skip straight to the "ready" phase so
  // the player can still pull the trigger instead of being stuck.
  useEffect(() => {
    if (!signer) {
      // Wallet disconnected — reset everything.
      setState(INITIAL_STATE);
      return;
    }

    let cancelled = false;

    async function recoverGame() {
      if (!signer) return;

      setState((prev) => ({ ...prev, phase: "checking" }));

      try {
        const [gamePda] = await findGamePda({ player: signer.address });
        const maybeGame = await fetchMaybeGame(client.rpc, gamePda);

        if (cancelled) return;

        if (maybeGame.exists && maybeGame.data.player === signer.address) {
          // Active escrow found — restore the ready state.
          setState({
            phase: "ready",
            betAmount: "",
            lockedAmount: maybeGame.data.amount,
            gamePda,
            error: null,
          });
        } else {
          setState((prev) => ({ ...prev, phase: "idle" }));
        }
      } catch {
        if (!cancelled) setState((prev) => ({ ...prev, phase: "idle" }));
      }
    }

    void recoverGame();

    return () => {
      cancelled = true;
    };
  }, [signer, client]);

  // ---- Actions ---------------------------------------------------------

  const setBetAmount = useCallback((amount: string) => {
    setState((prev) => ({ ...prev, betAmount: amount, error: null }));
  }, []);

  const deposit = useCallback(async () => {
    if (!signer) return;

    const parsed = parseFloat(state.betAmount);
    if (isNaN(parsed) || parsed <= 0) return;

    setState((prev) => ({ ...prev, phase: "depositing", error: null }));

    try {
      const amount = lamportsFromSol(parsed);

      // Build the deposit instruction (also auto-derives the game PDA)
      const ix = await getDepositInstructionAsync({
        player: signer,
        amount: BigInt(amount),
      });

      // Derive the PDA address to store in state for the play step
      const [gamePda] = await findGamePda({ player: signer.address });

      await send({ instructions: [ix] });

      setState((prev) => ({
        ...prev,
        phase: "ready",
        lockedAmount: BigInt(amount),
        gamePda,
      }));
    } catch (err) {
      console.error("Deposit failed:", err);
      setState((prev) => ({
        ...prev,
        phase: "idle",
        error: parseTransactionError(err),
      }));
    }
  }, [signer, state.betAmount, send]);

  const play = useCallback(async () => {
    if (!signer || !state.gamePda || !walletAddress) return;

    setState((prev) => ({ ...prev, phase: "spinning", error: null }));

    try {
      // Snapshot balance before play (post-deposit baseline).
      const { value: balanceBefore } = await client.rpc
        .getBalance(walletAddress as Address, { commitment: "confirmed" })
        .send();

      // Build and send the play instruction.
      const ix = await getPlayInstructionAsync({
        player: signer,
        house: HOUSE_WALLET_ADDRESS,
      });

      await send({ instructions: [ix] });

      // Fetch the confirmed post-play balance. The send() above already
      // awaited confirmation, but we request "confirmed" commitment
      // explicitly to guarantee we don't read a stale cached value.
      const { value: balanceAfter } = await client.rpc
        .getBalance(walletAddress as Address, { commitment: "confirmed" })
        .send();

      // Refresh the SWR balance cache in the background.
      void mutateBalance();

      // Win-detection via balance delta:
      //   Win:  program returned the locked bet → delta ≈ +lockedAmount
      //   Loss: program sent bet to house       → delta ≈ -fees (~5 000 lamports)
      // Using lockedAmount/2 as the threshold cleanly separates the two outcomes
      // for any bet over ~0.000_01 SOL.
      const lockedBigInt = state.lockedAmount ?? 1_000_000n;
      const threshold = lockedBigInt / 2n;

      // Lamports is a branded bigint, so arithmetic works directly.
      const bBefore = balanceBefore as unknown as bigint;
      const bAfter = balanceAfter as unknown as bigint;
      const won = bAfter > bBefore + threshold;

      setState((prev) => ({
        ...prev,
        phase: won ? "won" : "lost",
      }));
    } catch (err) {
      console.error("Play failed:", err);
      setState((prev) => ({
        ...prev,
        phase: "ready",
        error: parseTransactionError(err),
      }));
    }
  }, [
    signer,
    state.gamePda,
    state.lockedAmount,
    walletAddress,
    client,
    send,
    mutateBalance,
  ]);

  const reset = useCallback(() => {
    setState(INITIAL_STATE);
  }, []);

  return {
    phase: state.phase,
    betAmount: state.betAmount,
    lockedAmount: state.lockedAmount,
    gamePda: state.gamePda,
    error: state.error,
    setBetAmount,
    deposit,
    play,
    reset,
  };
}
