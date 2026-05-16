#!/bin/bash
set -euo pipefail

BASE_DIR="${1:-.}"
SCREENSHOTS_DIR="${BASE_DIR}/test-output/screenshots"
DIFF_DIR="${BASE_DIR}/test-output/diff"
TRACES_DIR="${BASE_DIR}/test-output/traces"
SCREENSHOTS_KEEP=10
TRACES_RETENTION_DAYS=30

cleanup_screenshots() {
  if [ -d "$SCREENSHOTS_DIR" ]; then
    TOTAL=$(ls -1 "$SCREENSHOTS_DIR" | wc -l)
    if [ "$TOTAL" -gt "$SCREENSHOTS_KEEP" ]; then
      REMOVE=$((TOTAL - SCREENSHOTS_KEEP))
      ls -1t "$SCREENSHOTS_DIR" | tail -n "$REMOVE" | while read -r file; do
        rm -f "$SCREENSHOTS_DIR/$file"
      done
      echo "Screenshots: removed $REMOVE files, kept $SCREENSHOTS_KEEP"
    else
      echo "Screenshots: $TOTAL files (within limit)"
    fi
  else
    echo "Screenshots: directory not found"
  fi
}

cleanup_diff() {
  if [ -d "$DIFF_DIR" ]; then
    TOTAL=$(ls -1 "$DIFF_DIR" | wc -l)
    if [ "$TOTAL" -gt "$SCREENSHOTS_KEEP" ]; then
      REMOVE=$((TOTAL - SCREENSHOTS_KEEP))
      ls -1t "$DIFF_DIR" | tail -n "$REMOVE" | while read -r file; do
        rm -f "$DIFF_DIR/$file"
      done
      echo "Diff: removed $REMOVE files, kept $SCREENSHOTS_KEEP"
    else
      echo "Diff: $TOTAL files (within limit)"
    fi
  else
    echo "Diff: directory not found"
  fi
}

cleanup_traces() {
  if [ -d "$TRACES_DIR" ]; then
    FIND_CMD="find \"$TRACES_DIR\" -type f -mtime +$TRACES_RETENTION_DAYS"
    REMOVED=0

    while IFS= read -r file; do
      if [ -f "$file" ]; then
        DIR=$(dirname "$file")
        rm -f "$file"
        REMOVED=$((REMOVED + 1))
        if [ -z "$(ls -A "$DIR" 2>/dev/null)" ]; then
          rmdir "$DIR" 2>/dev/null || true
        fi
      fi
    done < <(eval "$FIND_CMD")

    echo "Traces: removed $REMOVED files older than $TRACES_RETENTION_DAYS days"
  else
    echo "Traces: directory not found"
  fi
}

echo "Starting test data cleanup..."
cleanup_screenshots
cleanup_diff
cleanup_traces
echo "Cleanup complete."
