import json

import httpx2
import pytest

from backend.ai import AIError, chat

question = [{"role": "user", "content": "What is 2+2?"}]


def reply(content: str):
    return httpx2.Response(200, json={"choices": [{"message": {"role": "assistant", "content": content}}]})


def recording(requests: list[httpx2.Request]):
    def handle(request: httpx2.Request):
        requests.append(request)
        return reply("4")

    return httpx2.MockTransport(handle)


def failing(error: Exception):
    def handle(request: httpx2.Request):
        raise error

    return httpx2.MockTransport(handle)


@pytest.fixture(autouse=True)
def provider_environment(monkeypatch):
    for name in ("AI_PROVIDER", "OLLAMA_BASE_URL", "OPENROUTER_API_KEY"):
        monkeypatch.delenv(name, raising=False)


def test_ollama_is_the_default_provider():
    requests = []

    assert chat(question, transport=recording(requests)) == "4"

    [request] = requests
    assert str(request.url) == "http://localhost:11434/v1/chat/completions"
    assert "authorization" not in request.headers
    assert json.loads(request.content) == {
        "model": "qwen3:14b",
        "messages": question,
        "reasoning_effort": "none",
    }


def test_response_format_is_sent_when_given():
    requests = []
    response_format = {"type": "json_schema", "json_schema": {"name": "answer", "strict": True, "schema": {}}}

    chat(question, response_format, transport=recording(requests))

    assert json.loads(requests[0].content)["response_format"] == response_format


def test_ollama_base_url_comes_from_the_environment(monkeypatch):
    monkeypatch.setenv("OLLAMA_BASE_URL", "http://host.docker.internal:11434/v1")
    requests = []

    chat(question, transport=recording(requests))

    assert str(requests[0].url) == "http://host.docker.internal:11434/v1/chat/completions"


def test_openrouter_sends_the_key_and_requires_parameter_support(monkeypatch):
    monkeypatch.setenv("AI_PROVIDER", "openrouter")
    monkeypatch.setenv("OPENROUTER_API_KEY", "test-key")
    requests = []

    assert chat(question, transport=recording(requests)) == "4"

    [request] = requests
    assert str(request.url) == "https://openrouter.ai/api/v1/chat/completions"
    assert request.headers["authorization"] == "Bearer test-key"
    assert json.loads(request.content) == {
        "model": "openai/gpt-oss-120b",
        "messages": question,
        "provider": {"require_parameters": True},
    }


def test_openrouter_without_a_key_fails_before_any_request(monkeypatch):
    monkeypatch.setenv("AI_PROVIDER", "openrouter")
    requests = []

    with pytest.raises(AIError, match="OPENROUTER_API_KEY is not set"):
        chat(question, transport=recording(requests))
    assert requests == []


def test_unknown_provider_is_rejected(monkeypatch):
    monkeypatch.setenv("AI_PROVIDER", "other")

    with pytest.raises(AIError, match="Unknown AI_PROVIDER: other"):
        chat(question, transport=recording([]))


def test_timeout_is_reported():
    with pytest.raises(AIError, match="Ollama did not respond within 120 seconds"):
        chat(question, transport=failing(httpx2.ReadTimeout("timed out")))


def test_unreachable_provider_is_reported():
    with pytest.raises(AIError, match="Could not reach Ollama at http://localhost:11434/v1"):
        chat(question, transport=failing(httpx2.ConnectError("refused")))


def test_missing_model_reports_the_provider_error():
    body = {"error": {"message": "model 'qwen3:14b' not found", "type": "not_found_error"}}
    transport = httpx2.MockTransport(lambda request: httpx2.Response(404, json=body))

    with pytest.raises(AIError, match="Ollama returned HTTP 404: .*model 'qwen3:14b' not found"):
        chat(question, transport=transport)


def test_long_provider_errors_are_truncated():
    transport = httpx2.MockTransport(lambda request: httpx2.Response(502, text="<html>" + "x" * 5000))

    with pytest.raises(AIError) as error:
        chat(question, transport=transport)
    assert str(error.value) == "Ollama returned HTTP 502: <html>" + "x" * 194


@pytest.mark.parametrize(
    "response",
    [
        httpx2.Response(200, json={"error": {"message": "Provider returned error"}}),
        httpx2.Response(200, json={"choices": []}),
        httpx2.Response(200, text="<html>Bad gateway</html>"),
    ],
)
def test_unexpected_response_body_is_reported(response):
    with pytest.raises(AIError, match="Ollama returned an unexpected response"):
        chat(question, transport=httpx2.MockTransport(lambda request: response))


def test_provider_errors_do_not_include_the_key(monkeypatch):
    monkeypatch.setenv("AI_PROVIDER", "openrouter")
    monkeypatch.setenv("OPENROUTER_API_KEY", "test-key")
    transport = httpx2.MockTransport(lambda request: httpx2.Response(401, json={"error": {"message": "No auth"}}))

    with pytest.raises(AIError) as error:
        chat(question, transport=transport)
    assert "test-key" not in str(error.value)
