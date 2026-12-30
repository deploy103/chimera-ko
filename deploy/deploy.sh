#!/bin/bash
# Puts dist/ (deploy/check.sh builds it) and the nginx site on the server; the first run installs
# nginx and makes a self-signed certificate. The server is in deploy/server.env (not in git):
#   IP=192.0.2.10 HOST=root@192.0.2.10   and, if ssh needs options, SSH="ssh -i …"
set -euo pipefail
cd "$(dirname "$0")/.."
[ ! -f deploy/server.env ] || . deploy/server.env
: "${IP:?deploy/server.env에 IP를 적으세요}" "${HOST:?deploy/server.env에 HOST를 적으세요}"
SSH="${SSH:-ssh}"
[ -f dist/index.html ] || { echo "dist/가 없습니다. 먼저 deploy/check.sh를 돌리세요."; exit 1; }
$SSH "$HOST" bash -s -- "$IP" <<'R'
set -euo pipefail
export DEBIAN_FRONTEND=noninteractive
command -v nginx rsync openssl >/dev/null && [ -d /etc/nginx/sites-available ] || { apt-get -qq update && apt-get -qqy install --no-install-recommends nginx rsync openssl unattended-upgrades >/dev/null; }
mkdir -p /srv/chimera-ko /etc/nginx/tls
[ -f /etc/nginx/tls/cert.pem ] || (umask 077; openssl req -x509 -newkey ec -pkeyopt ec_paramgen_curve:prime256v1 -nodes -days 3650 -subj "/CN=chimera-ko" -addext "subjectAltName=IP:$1,DNS:chimera-ko" -keyout /etc/nginx/tls/key.pem -out /etc/nginx/tls/cert.pem 2>/dev/null)
R
# files first, index.html last, old assets after it: a page being loaded always finds its files
rsync -rtz --chmod=D755,F644 --exclude '*.map' --exclude index.html -e "$SSH" dist/ "$HOST:/srv/chimera-ko/"
rsync -tz --chmod=F644 -e "$SSH" dist/index.html LICENSE "$HOST:/srv/chimera-ko/"
rsync -rtz --chmod=D755,F644 --delete-after --exclude '*.map' --exclude LICENSE -e "$SSH" dist/ "$HOST:/srv/chimera-ko/"
rsync -t --chmod=F644 -e "$SSH" deploy/nginx.conf "$HOST:/etc/nginx/sites-available/chimera-ko"
$SSH "$HOST" 'rm -f /etc/nginx/sites-enabled/default; ln -sf ../sites-available/chimera-ko /etc/nginx/sites-enabled/chimera-ko; nginx -t 2>&1 | tail -1 && systemctl enable -q nginx && systemctl reload-or-restart nginx && systemctl is-active nginx'
echo "https://$IP/"
