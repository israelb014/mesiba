#!/usr/bin/env bash
# Signs a release APK with Android signing-key rotation (APK Signature Scheme v3 + lineage).
#   v1/v2: the old key (so installed copies keep updating normally)
#   v3   : the new key, with a lineage proving the old key handed over to it (Android 9+)
# Usage: scripts/sign-apk.sh <unsigned-or-signed.apk> <out.apk>
# All values come from the environment (GitHub Secrets in CI); nothing secret is stored in the repo:
#   ANDROID_OLD_KEYSTORE_BASE64 ANDROID_OLD_KEYSTORE_PASSWORD ANDROID_OLD_KEY_ALIAS ANDROID_OLD_KEY_PASSWORD
#   ANDROID_NEW_KEYSTORE_BASE64 ANDROID_NEW_KEYSTORE_PASSWORD ANDROID_NEW_KEY_ALIAS ANDROID_NEW_KEY_PASSWORD
#   ANDROID_SIGNING_LINEAGE_BASE64
set -euo pipefail
in=$1 out=$2
for v in ANDROID_OLD_KEYSTORE_BASE64 ANDROID_OLD_KEYSTORE_PASSWORD ANDROID_OLD_KEY_ALIAS ANDROID_OLD_KEY_PASSWORD \
         ANDROID_NEW_KEYSTORE_BASE64 ANDROID_NEW_KEYSTORE_PASSWORD ANDROID_NEW_KEY_ALIAS ANDROID_NEW_KEY_PASSWORD \
         ANDROID_SIGNING_LINEAGE_BASE64; do
  [ -n "${!v:-}" ] || { echo "::error::missing signing secret $v"; exit 1; }
done
SDK=${ANDROID_HOME:-${ANDROID_SDK_ROOT:-$HOME/Android/Sdk}}
BT=$(ls -d "$SDK"/build-tools/* | sort -V | tail -1)
tmp=$(mktemp -d); trap 'rm -rf "$tmp"' EXIT
printf '%s' "$ANDROID_OLD_KEYSTORE_BASE64" | base64 -d > "$tmp/old.ks"
printf '%s' "$ANDROID_NEW_KEYSTORE_BASE64" | base64 -d > "$tmp/new.ks"
printf '%s' "$ANDROID_SIGNING_LINEAGE_BASE64" | base64 -d > "$tmp/signing.lineage"
cp "$in" "$tmp/in.apk"
"$BT/apksigner" sign \
  --lineage "$tmp/signing.lineage" --rotation-min-sdk-version 28 \
  --ks "$tmp/old.ks" --ks-key-alias "$ANDROID_OLD_KEY_ALIAS" \
    --ks-pass env:ANDROID_OLD_KEYSTORE_PASSWORD --key-pass env:ANDROID_OLD_KEY_PASSWORD \
  --next-signer \
  --ks "$tmp/new.ks" --ks-key-alias "$ANDROID_NEW_KEY_ALIAS" \
    --ks-pass env:ANDROID_NEW_KEYSTORE_PASSWORD --key-pass env:ANDROID_NEW_KEY_PASSWORD \
  --out "$out" "$tmp/in.apk"
"$BT/apksigner" verify -v --print-certs "$out" | grep -E '^Verified using|^Signer|SHA-256' || true
"$BT/apksigner" verify -v "$out" | grep -q 'Verified using v3 scheme (APK Signature Scheme v3): true' \
  || { echo "::error::APK is not v3-signed"; exit 1; }
