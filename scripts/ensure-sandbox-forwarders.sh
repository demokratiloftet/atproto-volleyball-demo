#!/usr/bin/env bash
# Ensures the sandbox PDS, PLC and group host are reachable from inside the dev
# container.
#
# The dev container's loopback has nothing on :2583/:2582/:2600 — the atproto-sandbox
# runs on the host. This script starts (or restarts) `socat` forwarders that
# bridge loopback → host.docker.internal. Idempotent: skip if already working.
#
# Run automatically by `pnpm dev` and `pnpm seed` via `pre*` lifecycle hooks.

set -eu

ensure() {
  local port="$1"
  local label="$2"

  # If something already answers on loopback, nothing to do.
  if nc -z -w 1 127.0.0.1 "$port" 2>/dev/null; then
    return
  fi

  # Kill any stale forwarder (process may exist but be dead-for-writes).
  pkill -f "socat.*:${port}," 2>/dev/null || true

  echo "Starting socat forwarder :${port} -> host.docker.internal:${port}" >&2
  nohup bash -c "while true; do socat TCP-LISTEN:${port},bind=127.0.0.1,fork,reuseaddr TCP:host.docker.internal:${port} >>/tmp/socat-${label}.log 2>&1; sleep 1; done" \
    >/dev/null 2>&1 &
  disown || true

  # Wait briefly for the forwarder to come up.
  for _ in 1 2 3 4 5 6 7 8 9 10; do
    sleep 0.2
    (exec 3<>"/dev/tcp/127.0.0.1/$port") 2>/dev/null && return
  done
  echo "Warning: forwarder for :${port} did not become ready; sandbox may be down" >&2
}

ensure 2583 pds
ensure 2582 plc
ensure 2600 groups
