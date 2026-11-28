// Vulnerability gate (constitution V; data-model.md §2 Audit Exception Record; research.md R13).
// 1. Validates security/audit-exceptions.json and fails on malformed, duplicate or expired
//    entries.
// 2. Mirrors the active GHSA ids into pnpm-workspace.yaml `auditConfig.ignoreGhsas`, the setting
//    pnpm 12 reads (and the one `pnpm audit --ignore` writes to).
// 3. Runs `pnpm audit --audit-level high` unless --skip-audit is given.
// Run with Node's native type stripping: node scripts/check-audit-exceptions.ts
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { isMap, parseDocument } from 'yaml';
import { z } from 'zod';

const MAX_EXCEPTION_DAYS = 90;
const DAY_MS = 86_400_000;

const isoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, { error: 'must be an ISO date (YYYY-MM-DD)' })
  .refine((value) => toUtcMs(value) !== undefined, {
    error: 'must be a real calendar date',
  });

const exceptionSchema = z.strictObject({
  id: z.string().regex(/^GHSA-[a-z0-9]{4}-[a-z0-9]{4}-[a-z0-9]{4}$/, {
    error: 'must be a GHSA id (GHSA-xxxx-xxxx-xxxx)',
  }),
  package: z.string().min(1, { error: 'must name the affected package' }),
  severity: z.enum(['high', 'critical'], {
    error: 'must be high or critical',
  }),
  reason: z
    .string()
    .min(20, { error: 'must explain the exception (>= 20 chars)' }),
  owner: z.string().regex(/^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$/, {
    error: 'must be a GitHub handle',
  }),
  createdAt: isoDate,
  expiresAt: isoDate,
  issue: z.url({ error: 'must be a URL' }).optional(),
});

const fileSchema = z.strictObject({
  version: z.literal(1, { error: 'must be 1' }),
  exceptions: z.array(exceptionSchema),
});

type AuditException = z.infer<typeof exceptionSchema>;

function toUtcMs(date: string): number | undefined {
  const [year, month, day] = date.split('-').map(Number);
  if (year === undefined || month === undefined || day === undefined) {
    return undefined;
  }
  const ms = Date.UTC(year, month - 1, day);
  const roundTrip = new Date(ms).toISOString().slice(0, 10);
  return roundTrip === date ? ms : undefined;
}

function lifecycleErrors(
  exceptions: readonly AuditException[],
  today: string,
): string[] {
  const errors: string[] = [];
  const seen = new Set<string>();
  const todayMs = toUtcMs(today) ?? Number.NaN;
  for (const [index, exception] of exceptions.entries()) {
    const where = `exceptions.${String(index)} (${exception.id})`;
    if (seen.has(exception.id)) {
      errors.push(`${where}.id is a duplicate`);
    }
    seen.add(exception.id);
    const created = toUtcMs(exception.createdAt) ?? Number.NaN;
    const expires = toUtcMs(exception.expiresAt) ?? Number.NaN;
    if (!(expires > created)) {
      errors.push(`${where}.expiresAt must be after createdAt`);
    } else if (expires - created > MAX_EXCEPTION_DAYS * DAY_MS) {
      errors.push(
        `${where}.expiresAt must be within ${String(MAX_EXCEPTION_DAYS)} days of createdAt`,
      );
    }
    if (expires < todayMs) {
      errors.push(`${where} expired on ${exception.expiresAt}`);
    }
  }
  return errors;
}

function syncIgnoreList(workspaceFile: string, ids: readonly string[]): void {
  const document = parseDocument(readFileSync(workspaceFile, 'utf8'));
  if (ids.length > 0) {
    document.setIn(['auditConfig', 'ignoreGhsas'], [...ids]);
  } else if (document.hasIn(['auditConfig', 'ignoreGhsas'])) {
    document.deleteIn(['auditConfig', 'ignoreGhsas']);
    const auditConfig = document.get('auditConfig');
    if (isMap(auditConfig) && auditConfig.items.length === 0) {
      document.delete('auditConfig');
    }
  }
  writeFileSync(workspaceFile, document.toString());
}

function main(): number {
  const { values } = parseArgs({
    options: {
      file: { type: 'string', default: 'security/audit-exceptions.json' },
      workspace: { type: 'string', default: 'pnpm-workspace.yaml' },
      today: {
        type: 'string',
        default: new Date().toISOString().slice(0, 10),
      },
      'skip-audit': { type: 'boolean', default: false },
    },
  });

  const parsed = fileSchema.safeParse(
    JSON.parse(readFileSync(values.file, 'utf8')) as unknown,
  );
  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      console.error(
        `audit exceptions: ${issue.path.join('.')} ${issue.message}`,
      );
    }
    return 1;
  }

  const errors = lifecycleErrors(parsed.data.exceptions, values.today);
  if (errors.length > 0) {
    for (const error of errors) {
      console.error(`audit exceptions: ${error}`);
    }
    return 1;
  }

  syncIgnoreList(
    values.workspace,
    parsed.data.exceptions.map((exception) => exception.id),
  );
  if (values['skip-audit']) {
    return 0;
  }
  const audit = spawnSync('pnpm', ['audit', '--audit-level', 'high'], {
    stdio: 'inherit',
  });
  return audit.status ?? 1;
}

process.exitCode = main();
