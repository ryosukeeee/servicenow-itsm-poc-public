"""Initialize a fresh clone for a test PDI. Run once before the first build."""
import json
from pathlib import Path
import re
import secrets
import sys

root = Path(__file__).resolve().parents[1]
config = root / "now.config.json"
app = json.loads(config.read_text())
if app["scope"] != "x_demo_itops":
    sys.exit("Scope already initialized")
if len(sys.argv) != 2 or not re.fullmatch("[a-z0-9]{1,10}", sys.argv[1]) or sys.argv[1] == "demo":
    sys.exit("Usage: python scripts/init_scope.py <vendor_prefix>")
scope = f"x_{sys.argv[1]}_itops"
for folder in ("src", "tests", "docs"):
    for path in (root / folder).rglob("*"):
        if path.suffix in {".ts", ".js", ".py", ".md"}:
            path.write_text(path.read_text().replace(app["scope"], scope))
app.update(scope=scope, scopeId=secrets.token_hex(16))
config.write_text(json.dumps(app, indent=4)+"\n")
print("Initialized scope", scope)
