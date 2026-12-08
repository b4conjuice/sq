# Oracles feedback (preview)

- 2026-12-06, first install: `pnpm add -D @tanstack/oracles@latest` failed with `ERR_PNPM_BROKEN_LOCKFILE` because `pnpm-lock.yaml` is lockfileVersion 6.0 and the installed pnpm 12 supports 9.x. Worked around with `pnpm add -D @tanstack/oracles@latest --lockfile=false`. Skill: `oracles-explore`, "Install the latest release". A line on what to do when the repository's lockfile predates the installed package manager (use the repository's own pnpm version, or treat a lockfile migration as the developer's decision) would have made this smooth.
