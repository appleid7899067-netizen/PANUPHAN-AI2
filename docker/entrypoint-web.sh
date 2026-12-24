#!/bin/sh
# Write config.json from the environment, then serve the console on $COW_WEB_PORT.
set -e

python - <<'PY'
import json
import os

with open("config-template.json", encoding="utf-8") as fh:
    config = json.load(fh)

config["channel_type"] = "web"
config["web_host"] = os.environ.get("COW_WEB_HOST", "0.0.0.0")
config["web_port"] = int(os.environ.get("COW_WEB_PORT", "8080"))
config["web_password"] = os.environ.get("COW_WEB_PASSWORD", "")

data_dir = os.environ.get("COW_DATA_DIR", "/data")
os.makedirs(data_dir, exist_ok=True)
with open("config.json", "w", encoding="utf-8") as fh:
    json.dump(config, fh, indent=2, ensure_ascii=False)
print(f"[entrypoint] console on {config['web_host']}:{config['web_port']} data={data_dir}")
PY

exec python app.py
