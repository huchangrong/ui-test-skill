#!/bin/bash
set -euo pipefail

SUITE="smoke"

while [[ $# -gt 0 ]]; do
  case $1 in
    --suite)
      SUITE="$2"
      shift 2
      ;;
    *)
      echo "Usage: $0 [--suite smoke|full]"
      exit 1
      ;;
  esac
done

if [ "$SUITE" != "smoke" ] && [ "$SUITE" != "full" ]; then
  echo "Error: Invalid suite '$SUITE'. Must be 'smoke' or 'full'."
  echo "Usage: $0 [--suite smoke|full]"
  exit 1
fi

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_DIR="$(dirname "$SCRIPT_DIR")"

cd "$PROJECT_DIR"

echo "Running self-test suite: $SUITE"

EXIT_CODE=0

if [ "$SUITE" = "full" ]; then
  npm run self-test -- --testPathPattern=self-test --verbose || EXIT_CODE=$?
else
  npm run self-test -- --testPathPattern=self-test --verbose --testNamePattern="^(?!.*concurrency)" || EXIT_CODE=$?
fi

if [ $EXIT_CODE -eq 0 ]; then
  echo "Self-test suite '$SUITE' passed."
else
  echo "Self-test suite '$SUITE' failed with exit code $EXIT_CODE."
fi

exit $EXIT_CODE
