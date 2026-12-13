import os
import uuid
from concurrent.futures import ThreadPoolExecutor
from time import monotonic, sleep
import pytest

pytestmark = pytest.mark.skipif(os.getenv("RUN_PDI") != "1", reason="requires test PDI")


def wait_for(read):
    deadline = monotonic()+180
    while monotonic()<deadline:
        rows = read()
        if rows:
            assert len(rows)==1
            return rows[0]
        sleep(3)
    pytest.fail("Timed out waiting for "+str(read))


@pytest.mark.parametrize("case,expected", [
    ("ok","正常"), ("down","異常"), ("bad","判定不能"), ("unknown","判定不能"),
    ("slow","判定不能"), ("error","判定不能")
] if os.getenv("LIVE_MOCK")=="1" else [("unknown","判定不能")])
def test_alarm(case, expected):
    from scripts.prepare import session, base, table, guard
    guard()
    event = case+"-"+uuid.uuid4().hex
    url = base+"x_demo_itops/alarms/v1/events"
    payload = dict(source="test", event_id=event, summary="synthetic alert")
    def send(_):
        return session.post(url, json=payload, timeout=30)
    with ThreadPoolExecutor(2) as pool:
        responses = list(pool.map(send, range(2)))
    assert sorted(r.status_code for r in responses)==[200,202]
    assert send(0).status_code==200
    ids = [r.json()["result"]["id"] for r in responses]
    assert ids[0]==ids[1]
    row=wait_for(lambda: table("x_demo_itops_alarm","event_id="+event+"^phase=done","incident,verdict,reason"))
    assert row["verdict"]==expected
    if os.getenv("LIVE_MOCK") == "1":
        reasons = {"ok":"ok", "down":"down", "bad":"invalid response",
                   "unknown":"invalid response", "error":"HTTP 503", "slow":"connection"}
        assert row["reason"] == reasons[case]
    assert table("incident","short_description=[ITOPS TEST] "+ids[0],"sys_id")==[{"sys_id":row["incident"]}]
    notes=table("sys_journal_field","element_id="+row["incident"]+"^element=work_notes^valueSTARTSWITH[ITOPS]","value")
    assert len(notes)==1 and expected in notes[0]["value"]
    ticket = table("incident","sys_id="+row["incident"],"number")[0]["number"]
    mail = wait_for(lambda: table("sys_email","instance="+ids[0],"recipients,subject,body_text,copied,blind_copied"))
    developer = expected == "判定不能"
    role = "developer" if developer else "user"
    target = table("sys_user","user_name=itops.poc."+role,"email")[0]["email"]
    assert mail["recipients"] == os.getenv("POC_"+role.upper()+"_EMAIL",target)
    assert not mail["copied"] and not mail["blind_copied"]
    titles = {"正常":"サービスは正常に動作しています","異常":"サービスが正常に動作していません",
              "判定不能":"サービス稼働状況の詳細調査依頼"}
    assert mail["subject"] == f"【PoCテスト】{titles[expected]}（{ticket}）"
    body = mail["body_text"]
    assert ticket in body
    if developer:
        assert event in body and row["reason"] in body and "Work notes" in body
    else:
        assert event not in body and "判定理由" not in body
        assert ("そのままご利用" if expected=="正常" else "二重登録") in body


def test_rejected():
    import requests
    from scripts.prepare import session, base, table, guard
    guard()
    url = base+"x_demo_itops/alarms/v1/events"
    event = "bad-"+uuid.uuid4().hex
    data = dict(source="test", event_id=event, summary="synthetic")
    assert requests.post(url, json=data, timeout=20).status_code in (401,403)
    data["summary"] = ""
    assert session.post(url, json=data, timeout=20).status_code == 400
    assert not table("x_demo_itops_alarm","event_id="+event,"sys_id")
