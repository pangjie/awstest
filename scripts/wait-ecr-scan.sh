#!/usr/bin/env bash
set -euo pipefail

deadline=$((SECONDS + 900))
while (( SECONDS < deadline )); do
  if result=$(aws ecr describe-image-scan-findings \
    --repository-name "${ECR_REPOSITORY:?}" --image-id "imageTag=${GITHUB_SHA:?}" \
    --query '{Status:imageScanStatus.status,Severity:imageScanFindings.findingSeverityCounts}' \
    --output json 2>&1); then
    status=$(jq -er '.Status' <<< "$result")
    case "$status" in
      COMPLETE) echo "$result"; exit 0 ;;
      PENDING|IN_PROGRESS) ;;
      *) echo "::error::ECR scan returned $status"; exit 1 ;;
    esac
  else
    case "$result" in
      *'(ScanNotFoundException)'*) status='awaiting scan registration' ;;
      *) echo "$result" >&2; exit 1 ;;
    esac
  fi
  echo "ECR: $status"
  sleep 10
done
echo "::error::ECR scan did not complete within 15 minutes. Check registry scanning rules and scan-on-push coverage for this repository and image."
exit 1
