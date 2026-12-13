"""Check the Git index without printing matching values."""
import os
from pathlib import Path
import re
import subprocess

ROOT = Path(__file__).resolve().parents[1]


def test_no_deployment_values_in_git():
    patterns = [
        rb"dev[0-9]+[.]service-now[.]com",
        rb"@[a-z]*gmail[.]com",
        rb"https?://[a-z0-9-]+[.]onrender[.]com",
        rb"\bINC[0-9]{7}\b",
    ]
    for name in ("SN_PASSWORD", "POC_USER_EMAIL", "POC_DEVELOPER_EMAIL", "GH_TOKEN"):
        if os.getenv(name):
            patterns.append(re.escape(os.fsencode(os.environ[name])))
    check = re.compile(b"|".join(patterns), re.I)
    tracked = subprocess.check_output(["git", "ls-files", "-z"], cwd=ROOT)
    found = []
    for path in tracked.split(b"\0"):
        if path and check.search(subprocess.check_output(["git", "show", ":"+os.fsdecode(path)], cwd=ROOT)):
            found.append(os.fsdecode(path))
    assert not found, "Review environment-specific values in tracked files"
