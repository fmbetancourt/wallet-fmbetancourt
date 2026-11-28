#!/usr/bin/env sh
# Runs Compose with whichever container engine is available (research.md R11):
# Docker Compose v2 first, then Podman's compose front end.
set -eu

if docker compose version >/dev/null 2>&1; then
  exec docker compose "$@"
fi
if podman compose version >/dev/null 2>&1; then
  exec podman compose "$@"
fi

echo "No Compose engine found. Install Docker Compose v2 or a Podman compose provider." >&2
exit 1
