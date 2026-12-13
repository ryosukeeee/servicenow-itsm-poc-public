import pytest
from fastapi.testclient import TestClient
from mock.main import app


@pytest.mark.parametrize("case", ["ok", "down", "unknown", "bad", "error", "slow"])
def test_health(case):
    response = TestClient(app).get("/health/" + case)
    assert response.status_code == (503 if case == "error" else 200)
    if case == "bad":
        with pytest.raises(ValueError):
            response.json()
    elif case != "error":
        assert response.json()["status"] == ("ok" if case == "slow" else case)
