// Rejects installs not run by pnpm (spec FR-002). npm is already stopped by `devEngines`;
// this covers yarn and any manager that ignores `devEngines`. It runs without network access
// because `npx` itself is npm and would be rejected by `devEngines` inside this project.
const userAgent = process.env.npm_config_user_agent ?? '';

if (!userAgent.startsWith('pnpm/')) {
  console.error(
    'This project uses pnpm. Install it and run "pnpm install" (see README).',
  );
  process.exit(1);
}
