"""Provision locked test identities on the test PDI."""
import os
import re
from urllib.parse import urlsplit
import requests

host = urlsplit(os.environ["SN_INSTANCE_URL"]).netloc
if not re.fullmatch(r"dev[0-9]+\.service-now\.com", host):
    raise ValueError("PDI host required")
base = f"https://{host}/api/"
session = requests.Session()
session.auth = os.environ["SN_USERNAME"], os.environ["SN_PASSWORD"]


def table(name, query, fields):
    res = session.get(base+"now/table/"+name, params={
        "sysparm_query": query, "sysparm_fields": fields,
        "sysparm_exclude_reference_link": "true"}, timeout=20)
    res.raise_for_status()
    return res.json()["result"]


def guard():
    if table("sys_properties", "name=glide.email.smtp.active", "value") != [{"value":"false"}]:
        raise RuntimeError("Outbound mail must be disabled")


def provision(name, address):
    rows = table("sys_user", "user_name="+name, "email")
    if not rows:
        res = session.post(base+"now/table/sys_user", json={
            "user_name":name, "last_name":name, "email":address,
            "active":True, "locked_out":True, "notification":"2"
        }, timeout=20)
        res.raise_for_status()
    if table("sys_user", "user_name="+name, "email") != [{"email": address}]:
        raise RuntimeError("Unexpected test recipient")
    print("Test recipient verified")


if __name__ == "__main__":
    guard()
    provision("itops.poc.test", "itops@example.invalid")
    for role in ("user", "developer"):
        provision("itops.poc."+role, os.environ["POC_"+role.upper()+"_EMAIL"])
