#!/usr/bin/env bash
# One-time setup for an Ubuntu VM (tested target: Oracle Cloud Ampere A1, ARM64).
# Usage (on the VM):
#   curl -fsSL https://raw.githubusercontent.com/Yazh-7z7/ALPINE/main/deploy/setup-vm.sh | bash
set -euo pipefail

REPO_URL="${REPO_URL:-https://github.com/Yazh-7z7/ALPINE.git}"
APP_DIR="${APP_DIR:-$HOME/ALPINE}"

echo "==> Installing Docker"
if ! command -v docker >/dev/null; then
  curl -fsSL https://get.docker.com | sudo sh
  sudo usermod -aG docker "$USER"
fi

echo "==> Opening ports 80/443 in the VM firewall"
# Oracle's Ubuntu images ship iptables rules that reject everything except SSH.
if sudo iptables -L INPUT -n | grep -q "REJECT"; then
  for port in 80 443; do
    sudo iptables -C INPUT -p tcp --dport "$port" -j ACCEPT 2>/dev/null \
      || sudo iptables -I INPUT 5 -p tcp --dport "$port" -j ACCEPT
  done
  sudo DEBIAN_FRONTEND=noninteractive apt-get install -y iptables-persistent >/dev/null
  sudo netfilter-persistent save
fi

echo "==> Adding 4 GB swap (headroom while models load)"
if ! swapon --show | grep -q /swapfile; then
  sudo fallocate -l 4G /swapfile
  sudo chmod 600 /swapfile
  sudo mkswap /swapfile >/dev/null
  sudo swapon /swapfile
  echo "/swapfile none swap sw 0 0" | sudo tee -a /etc/fstab >/dev/null
fi

echo "==> Fetching the code"
if [ -d "$APP_DIR/.git" ]; then
  git -C "$APP_DIR" pull --ff-only
else
  git clone "$REPO_URL" "$APP_DIR"
fi

cd "$APP_DIR/deploy"
if [ ! -f .env ]; then
  cp .env.example .env
  PUBLIC_IP="$(curl -fsS https://ifconfig.me || true)"
  if [ -n "$PUBLIC_IP" ]; then
    sed -i "s|^API_DOMAIN=.*|API_DOMAIN=api.${PUBLIC_IP//./-}.sslip.io|" .env
  fi
  echo
  echo "Created deploy/.env. Edit it now (MONGODB_URI and CORS_ORIGINS are required):"
  echo "  nano $APP_DIR/deploy/.env"
  echo "Then start everything with:"
  echo "  cd $APP_DIR/deploy && sudo docker compose up -d --build"
else
  echo "==> Starting the stack"
  sudo docker compose up -d --build
fi
