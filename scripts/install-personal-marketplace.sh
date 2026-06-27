#!/usr/bin/env bash
set -euo pipefail

PLUGIN_NAME="firebase-console"
PLUGIN_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
PERSONAL_PLUGIN_DIR="${HOME}/plugins/${PLUGIN_NAME}"
MARKETPLACE_DIR="${HOME}/.agents/plugins"
MARKETPLACE_FILE="${MARKETPLACE_DIR}/marketplace.json"

mkdir -p "${MARKETPLACE_DIR}"
mkdir -p "${HOME}/plugins"

if [[ "${PLUGIN_DIR}" != "${PERSONAL_PLUGIN_DIR}" ]]; then
  if [[ -e "${PERSONAL_PLUGIN_DIR}" && ! -L "${PERSONAL_PLUGIN_DIR}" ]]; then
    echo "Refusing to replace existing ${PERSONAL_PLUGIN_DIR}" >&2
    echo "Move it aside or clone this repo directly to ${PERSONAL_PLUGIN_DIR}." >&2
    exit 1
  fi
  ln -sfn "${PLUGIN_DIR}" "${PERSONAL_PLUGIN_DIR}"
fi

python3 - "${MARKETPLACE_FILE}" "${PLUGIN_NAME}" <<'PY'
import json
import sys
from pathlib import Path

marketplace_path = Path(sys.argv[1])
plugin_name = sys.argv[2]

if marketplace_path.exists():
    data = json.loads(marketplace_path.read_text())
else:
    data = {
        "name": "personal",
        "interface": {"displayName": "Personal"},
        "plugins": [],
    }

data.setdefault("name", "personal")
data.setdefault("interface", {"displayName": "Personal"})
plugins = data.setdefault("plugins", [])

entry = {
    "name": plugin_name,
    "source": {
        "source": "local",
        "path": f"./plugins/{plugin_name}",
    },
    "policy": {
        "installation": "AVAILABLE",
        "authentication": "ON_INSTALL",
    },
    "category": "Productivity",
}

for index, existing in enumerate(plugins):
    if existing.get("name") == plugin_name:
        plugins[index] = entry
        break
else:
    plugins.append(entry)

marketplace_path.write_text(json.dumps(data, indent=2) + "\n")
print(f"Updated {marketplace_path}")
print(f"Next: codex plugin add {plugin_name}@{data['name']}")
PY
