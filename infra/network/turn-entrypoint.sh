#!/bin/sh
set -eu
: "${TURN_HOST:?}" "${TURN_PUBLIC_IP:?}"
[ -s /tls/fullchain.pem ] && [ -s /tls/privkey.pem ] || { echo 'TURN TLS certificate missing' >&2; exit 1; }
umask 077
secret=$(cat /run/secrets/turn_secret)
case "$secret" in *[!A-Za-z0-9_-]*) echo 'Use a base64url TURN secret' >&2; exit 1;; esac
[ "${#secret}" -ge 32 ] || { echo 'TURN secret too short' >&2; exit 1; }
cat > /run/cnd/turnserver.conf <<CONFIG
listening-port=3478
tls-listening-port=${TURN_TLS_PORT:-5349}
external-ip=${TURN_PUBLIC_IP}
realm=${TURN_HOST}
fingerprint
use-auth-secret
static-auth-secret=${secret}
cert=/tls/fullchain.pem
pkey=/tls/privkey.pem
min-port=${TURN_MIN_PORT:-49160}
max-port=${TURN_MAX_PORT:-49559}
no-cli
pidfile=/run/cnd/turnserver.pid
no-multicast-peers
no-tlsv1
no-tlsv1_1
no-dtls
stale-nonce=600
user-quota=64
total-quota=256
max-bps=256000
bps-capacity=64000000
no-software-attribute
# Protect private networks/metadata; no allow-loopback-peers in production.
denied-peer-ip=0.0.0.0-0.255.255.255
denied-peer-ip=10.0.0.0-10.255.255.255
denied-peer-ip=100.64.0.0-100.127.255.255
denied-peer-ip=127.0.0.0-127.255.255.255
denied-peer-ip=169.254.0.0-169.254.255.255
denied-peer-ip=172.16.0.0-172.31.255.255
denied-peer-ip=192.168.0.0-192.168.255.255
denied-peer-ip=224.0.0.0-255.255.255.255
denied-peer-ip=::1
denied-peer-ip=fc00::-fdff:ffff:ffff:ffff:ffff:ffff:ffff:ffff
denied-peer-ip=fe80::-febf:ffff:ffff:ffff:ffff:ffff:ffff:ffff
log-file=stdout
simple-log
CONFIG
unset secret
exec turnserver -c /run/cnd/turnserver.conf
