// Driven port for checking database reachability (data-model.md §5 ProbeResult).
// Framework-free: the DI token is a plain Symbol (constitution I).

export type ProbeFailureReason = 'timeout' | 'unreachable' | 'error';

export type ProbeResult =
  | { readonly status: 'up'; readonly latencyMs: number }
  | { readonly status: 'down'; readonly reason: ProbeFailureReason };

export interface DatabaseProbePort {
  ping(): Promise<ProbeResult>;
}

export const DATABASE_PROBE = Symbol('DATABASE_PROBE');
