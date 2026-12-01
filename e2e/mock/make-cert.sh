#!/usr/bin/env bash
# תעודת בדיקה חתומה-עצמית לשרת הדמה (האמולטור מגיע אליו דרך adb reverse על 127.0.0.1).
# התוקף קבוע (2020–2040) כדי שיתאים לשעון שהבדיקות מזיזות. נוצרת מחדש בכל ריצה; לא נשמרת בריפו.
set -euo pipefail
DIR="$(cd "$(dirname "$0")" && pwd)/state"
rm -rf "$DIR" && mkdir -p "$DIR/ca" && cd "$DIR"
: > ca/index.txt
echo 01 > ca/serial
cat > ca.cnf <<'CNF'
[ca]
default_ca = e2e
[e2e]
dir = ./ca
database = $dir/index.txt
new_certs_dir = $dir
serial = $dir/serial
default_md = sha256
policy = any
unique_subject = no
copy_extensions = none
[any]
commonName = supplied
[v3]
basicConstraints = critical,CA:TRUE
keyUsage = critical,digitalSignature,keyEncipherment,keyCertSign
extendedKeyUsage = serverAuth
subjectAltName = IP:10.0.2.2,IP:127.0.0.1,DNS:localhost
subjectKeyIdentifier = hash
CNF
openssl req -new -newkey rsa:2048 -nodes -keyout key.pem -out csr.pem -subj "/CN=mesiba e2e mock" 2> /dev/null
openssl ca -selfsign -keyfile key.pem -in csr.pem -out cert.pem -config ca.cnf -extensions v3 \
  -startdate 20200101000000Z -enddate 20400101000000Z -batch -notext 2> /dev/null
echo v1 > mode
: > requests.log
echo "$(openssl x509 -inform PEM -subject_hash_old -in cert.pem -noout).0" > hashname
openssl x509 -in cert.pem -noout -subject -dates
