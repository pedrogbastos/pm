import pytest

from backend.main import frontend_dir


@pytest.mark.skipif(
    not (frontend_dir / "index.html").is_file(),
    reason="Build the frontend static export to run this integration test.",
)
def test_root_serves_static_html(client):
    response = client.get("/")

    assert response.status_code == 200
    assert response.headers["content-type"].startswith("text/html")
    assert "Kanban Studio</h1>" in response.text
    assert "Checking your session" in response.text
    assert "Align roadmap themes" not in response.text


def test_health_returns_json(client):
    response = client.get("/api/health")

    assert response.status_code == 200
    assert response.json() == {"status": "ok"}
