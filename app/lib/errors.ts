import {
  isSolanaError,
  SOLANA_ERROR__INSTRUCTION_ERROR__CUSTOM,
} from "@solana/kit";
import {
  getRussianRouletteErrorMessage,
  RUSSIAN_ROULETTE_ERROR__INVALID_AMOUNT,
  RUSSIAN_ROULETTE_ERROR__UNAUTHORIZED,
  RUSSIAN_ROULETTE_ERROR__INVALID_HOUSE_WALLET,
  RUSSIAN_ROULETTE_ERROR__INSUFFICIENT_FUNDS,
  RUSSIAN_ROULETTE_ERROR__SLOT_HASHES_UNAVAILABLE,
  type RussianRouletteError,
} from "../generated/russian_roulette";

const ROULETTE_ERROR_CODES: ReadonlySet<number> = new Set([
  RUSSIAN_ROULETTE_ERROR__INVALID_AMOUNT,
  RUSSIAN_ROULETTE_ERROR__UNAUTHORIZED,
  RUSSIAN_ROULETTE_ERROR__INVALID_HOUSE_WALLET,
  RUSSIAN_ROULETTE_ERROR__INSUFFICIENT_FUNDS,
  RUSSIAN_ROULETTE_ERROR__SLOT_HASHES_UNAVAILABLE,
]);

export function parseTransactionError(err: unknown): string {
  // Wallet rejection
  if (err instanceof Error && err.message.includes("User rejected")) {
    return "Transaction was rejected by the wallet.";
  }

  // Anchor custom program errors — use the Codama-generated roulette messages
  if (
    isSolanaError(err, SOLANA_ERROR__INSTRUCTION_ERROR__CUSTOM) &&
    typeof err.context?.code === "number"
  ) {
    const code = err.context.code;
    if (ROULETTE_ERROR_CODES.has(code)) {
      return getRussianRouletteErrorMessage(code as RussianRouletteError);
    }
  }

  // For all other errors, kit's SolanaError already has readable messages.
  // Walk the cause chain to find the deepest message.
  const message = getDeepestMessage(err);
  return message.length > 200 ? `${message.slice(0, 200)}...` : message;
}

function getDeepestMessage(err: unknown): string {
  let deepest = err instanceof Error ? err.message : String(err);
  let current: unknown = err;

  while (current instanceof Error && current.cause) {
    current = current.cause;
    if (current instanceof Error) {
      deepest = current.message;
    }
  }

  return deepest;
}
