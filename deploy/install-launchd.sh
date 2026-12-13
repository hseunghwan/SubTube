#!/bin/zsh
# Fill in the LaunchAgent template with this machine's paths and (re)load it.
#   ./deploy/install-launchd.sh
set -euo pipefail
cd "$(dirname "$0")/.."
APP_DIR="$PWD"
NODE_BIN="$(dirname "$(command -v node)")"
DEST="$HOME/Library/LaunchAgents/com.cycle.subtube.plist"
sed -e "s|__APP_DIR__|$APP_DIR|g" -e "s|__NODE_BIN__|$NODE_BIN|g" -e "s|__HOME__|$HOME|g" \
  deploy/com.cycle.subtube.plist > "$DEST"
plutil -lint "$DEST"
launchctl bootout "gui/$(id -u)/com.cycle.subtube" 2>/dev/null || true
launchctl bootstrap "gui/$(id -u)" "$DEST"
echo "loaded $DEST"
