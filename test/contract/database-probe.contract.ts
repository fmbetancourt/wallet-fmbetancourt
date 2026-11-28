import type {
  DatabaseProbePort,
  ProbeResult,
} from '../../src/contexts/platform/application/ports/database-probe.port';

// Shared contract for every DatabaseProbePort implementation (constitution III). Shapes come
// from data-model.md §5 ProbeResult: `up` carries only a non-negative integer latency, `down`
// carries only a reason from a closed enum and never raw error text.
const FAILURE_REASONS = ['timeout', 'unreachable', 'error'];

export interface ProbeScenario {
  readonly expectedStatus: ProbeResult['status'];
  readonly create: () => DatabaseProbePort;
  readonly dispose?: (probe: DatabaseProbePort) => Promise<void>;
}

export function describeDatabaseProbeContract(
  implementationName: string,
  scenarios: Readonly<Record<string, ProbeScenario>>,
  timeoutMs = 10_000,
): void {
  describe(`DatabaseProbePort contract: ${implementationName}`, () => {
    for (const [scenarioName, scenario] of Object.entries(scenarios)) {
      it(
        `${scenarioName} returns a well-formed "${scenario.expectedStatus}" result`,
        async () => {
          const probe = scenario.create();
          try {
            const result = await probe.ping();

            expect(result.status).toBe(scenario.expectedStatus);
            if (result.status === 'up') {
              expect(Object.keys(result).sort()).toEqual([
                'latencyMs',
                'status',
              ]);
              expect(Number.isInteger(result.latencyMs)).toBe(true);
              expect(result.latencyMs).toBeGreaterThanOrEqual(0);
            } else {
              expect(Object.keys(result).sort()).toEqual(['reason', 'status']);
              expect(FAILURE_REASONS).toContain(result.reason);
            }
          } finally {
            await scenario.dispose?.(probe);
          }
        },
        timeoutMs,
      );
    }
  });
}
