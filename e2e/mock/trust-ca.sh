#!/usr/bin/env bash
# מוסיף את תעודת הבדיקה למאגר התעודות של מערכת האמולטור (אנדרואיד 14: המאגר יושב ב-APEX של conscrypt).
# כך האפליקציה נבדקת בלי שום הקלה באבטחת הרשת שלה. לא שורד אתחול של האמולטור.
set -euo pipefail
DIR="$(cd "$(dirname "$0")" && pwd)/state"
NAME="$(cat "$DIR/hashname")"
adb root > /dev/null 2>&1 || true
adb wait-for-device
adb push "$DIR/cert.pem" "/data/local/tmp/$NAME" > /dev/null
adb shell "
set -e
rm -rf /data/local/tmp/e2e-ca && mkdir -p -m 700 /data/local/tmp/e2e-ca
cp /apex/com.android.conscrypt/cacerts/* /data/local/tmp/e2e-ca/
mount -t tmpfs tmpfs /system/etc/security/cacerts
mv /data/local/tmp/e2e-ca/* /system/etc/security/cacerts/
cp /data/local/tmp/$NAME /system/etc/security/cacerts/$NAME
chown root:root /system/etc/security/cacerts/*
chmod 644 /system/etc/security/cacerts/*
chcon u:object_r:system_file:s0 /system/etc/security/cacerts/*
for Z in \$(pidof zygote zygote64); do
  nsenter --mount=/proc/\$Z/ns/mnt -- /bin/mount --bind /system/etc/security/cacerts /apex/com.android.conscrypt/cacerts
done
for P in \$(ls /proc | grep -E '^[0-9]+\$'); do
  nsenter --mount=/proc/\$P/ns/mnt -- /bin/mount --bind /system/etc/security/cacerts /apex/com.android.conscrypt/cacerts 2> /dev/null || true
done
ls /apex/com.android.conscrypt/cacerts | grep -c . | xargs echo 'system CA count:'
ls /apex/com.android.conscrypt/cacerts/$NAME
"
