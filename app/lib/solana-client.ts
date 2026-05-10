import { createEmptyClient } from "@solana/kit";
import { rpc, rpcAirdrop } from "@solana/kit-plugin-rpc";

export type ClusterMoniker = "devnet" | "testnet" | "mainnet" | "localnet";

export const CLUSTERS: ClusterMoniker[] = [
  "devnet",
  "testnet",
  "mainnet",
  "localnet",
];

// ---------------------------------------------------------------------------
// Helius endpoints — used when NEXT_PUBLIC_HELIUS_API_KEY is set.
// Helius provides dedicated, low-latency RPC nodes that eliminate the
// stale-blockhash errors caused by the free public endpoints.
// ---------------------------------------------------------------------------
const HELIUS_KEY =
  typeof process !== "undefined"
    ? process.env.NEXT_PUBLIC_HELIUS_API_KEY
    : undefined;

function heliusHttp(network: "devnet" | "mainnet"): string {
  return `https://${network}.helius-rpc.com/?api-key=${HELIUS_KEY}`;
}
function heliusWs(network: "devnet" | "mainnet"): string {
  return `wss://${network}.helius-rpc.com/?api-key=${HELIUS_KEY}`;
}

// ---------------------------------------------------------------------------
// Cluster URL tables
// ---------------------------------------------------------------------------
const PUBLIC_HTTP: Record<ClusterMoniker, string> = {
  devnet: "https://api.devnet.solana.com",
  testnet: "https://api.testnet.solana.com",
  mainnet: "https://api.mainnet-beta.solana.com",
  localnet: "http://localhost:8899",
};

const PUBLIC_WS: Record<ClusterMoniker, string> = {
  devnet: "wss://api.devnet.solana.com",
  testnet: "wss://api.testnet.solana.com",
  mainnet: "wss://api.mainnet-beta.solana.com",
  localnet: "ws://localhost:8900",
};

// Prefer Helius for devnet & mainnet when the key is available.
const CLUSTER_URLS: Record<ClusterMoniker, string> = {
  devnet: HELIUS_KEY ? heliusHttp("devnet") : PUBLIC_HTTP.devnet,
  testnet: PUBLIC_HTTP.testnet,
  mainnet: HELIUS_KEY ? heliusHttp("mainnet") : PUBLIC_HTTP.mainnet,
  localnet: PUBLIC_HTTP.localnet,
};

const WS_URLS: Record<ClusterMoniker, string> = {
  devnet: HELIUS_KEY ? heliusWs("devnet") : PUBLIC_WS.devnet,
  testnet: PUBLIC_WS.testnet,
  mainnet: HELIUS_KEY ? heliusWs("mainnet") : PUBLIC_WS.mainnet,
  localnet: PUBLIC_WS.localnet,
};

// ---------------------------------------------------------------------------
// Exports
// ---------------------------------------------------------------------------
export function getClusterUrl(cluster: ClusterMoniker): string {
  return CLUSTER_URLS[cluster];
}

/** Returns the WebSocket URL for the given cluster. */
export function getClusterWsUrl(cluster: ClusterMoniker): string {
  return WS_URLS[cluster];
}

/** @deprecated Use getClusterWsUrl and pass { url } explicitly. */
export function getClusterWsConfig(cluster: ClusterMoniker) {
  return cluster === "localnet" ? { url: WS_URLS[cluster] } : undefined;
}

export function createSolanaClient(cluster: ClusterMoniker) {
  const url = CLUSTER_URLS[cluster];
  const wsUrl = WS_URLS[cluster];
  return createEmptyClient()
    .use(rpc(url, { url: wsUrl }))
    .use(rpcAirdrop());
}

export type SolanaClient = ReturnType<typeof createSolanaClient>;
