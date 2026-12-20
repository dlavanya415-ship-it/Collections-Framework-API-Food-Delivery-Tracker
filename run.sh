#!/usr/bin/env bash
set -euo pipefail

PROJECT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$PROJECT_DIR"

require_cmd() {
  if ! command -v "$1" >/dev/null 2>&1; then
    echo "ERROR: Required tool '$1' was not found on PATH." >&2
    exit 1
  fi
}

require_cmd java
require_cmd mvn

JAVA_MAJOR="$(java -version 2>&1 | awk -F'[".]' '/version/ {if ($2 == "1") print $3; else print $2; exit}')"
if [[ -z "$JAVA_MAJOR" || "$JAVA_MAJOR" -lt 21 ]]; then
  echo "ERROR: Java 21 or newer is required (detected: ${JAVA_MAJOR:-unknown})." >&2
  exit 1
fi

echo "==> [1/3] Building project and running JUnit 5 tests (Maven)"
mvn -B --no-transfer-progress clean test package

JAR_PATH="target/food-delivery-tracker-1.0.0.jar"
if [[ ! -f "$JAR_PATH" ]]; then
  echo "ERROR: Expected packaged artifact not found at $JAR_PATH" >&2
  exit 1
fi

echo "==> [2/3] Running packaged application (default: --demo --benchmark)"
if [[ $# -gt 0 ]]; then
  java -jar "$JAR_PATH" "$@"
else
  java -jar "$JAR_PATH" --demo --benchmark
fi

echo "==> [3/3] Completed successfully."
