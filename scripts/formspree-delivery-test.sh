#!/usr/bin/env bash
# ONE labelled synthetic Formspree delivery test. Run it from a machine that can reach formspree.io.
# Uses no real customer data, sends no photos or private content.
# HTTP success only means Formspree accepted the POST. Mailbox delivery must be confirmed by a human.
set -euo pipefail
ENDPOINT="${FORMSPREE_ENDPOINT:-https://formspree.io/f/xljnpgjg}"
STAMP="$(date -u +%Y-%m-%dT%H:%M:%SZ)"
BODY="$(mktemp)"
CODE="$(curl -sS -o "$BODY" -w '%{http_code}' -X POST "$ENDPOINT" \
  -H 'Accept: application/json' \
  --data-urlencode '_subject=GIFTINATAP V5.1 — AUTHORISED FORM DELIVERY TEST' \
  --data-urlencode 'name=Synthetic Test (not a customer)' \
  --data-urlencode 'email=synthetic-test@example.invalid' \
  --data-urlencode "message=Authorised synthetic delivery test sent at $STAMP. No real customer data. Safe to delete." \
  --data-urlencode 'source=scripts/formspree-delivery-test.sh')"
echo "HTTP result: $CODE"; cat "$BODY"; echo; rm -f "$BODY"
echo "Next: confirm the email with subject 'GIFTINATAP V5.1 — AUTHORISED FORM DELIVERY TEST' arrived in the destination mailbox (check spam)."
echo "Report the HTTP result and the mailbox result SEPARATELY. A 200 is not proof of delivery."
