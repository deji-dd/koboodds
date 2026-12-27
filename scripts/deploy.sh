#!/usr/bin/env bash
# Dispatch and watch the one production deployment workflow with GitHub CLI.
set -euo pipefail

REF="${1:-main}"
WORKFLOW="deploy.yml"

echo "Dispatching ${WORKFLOW} on ${REF}..."
gh workflow run "${WORKFLOW}" --ref "${REF}"

# Give GitHub a moment to register the new run, then watch the newest run for
# this branch. The workflow is serialized and dispatched once.
sleep 3
RUN_ID="$(gh run list --workflow "${WORKFLOW}" --branch "${REF}" --limit 1 --json databaseId --jq '.[0].databaseId')"
if [[ -z "${RUN_ID}" || "${RUN_ID}" == "null" ]]; then
	echo "error: could not find the dispatched workflow run" >&2
	exit 1
fi

echo "Watching run ${RUN_ID}..."
gh run watch "${RUN_ID}" --exit-status
