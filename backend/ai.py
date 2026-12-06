import sys
from dataclasses import dataclass, field
from os import environ

import httpx2

# Leaves room for a local model to load and answer a long board prompt.
timeout_seconds = 120
# Provider error bodies are shown in the chat sidebar, so only their start is kept.
error_body_limit = 200


class AIError(Exception):
    """A provider failure whose message is safe to show and log."""


@dataclass(frozen=True)
class Provider:
    name: str
    base_url: str
    model: str
    headers: dict[str, str] = field(default_factory=dict)
    options: dict[str, object] = field(default_factory=dict)


def configured_provider() -> Provider:
    name = environ.get("AI_PROVIDER", "ollama")
    if name == "ollama":
        # Qwen3 thinks by default. "none" turns it off so replies hold only the answer.
        return Provider(
            name="Ollama",
            base_url=environ.get("OLLAMA_BASE_URL", "http://localhost:11434/v1"),
            model="qwen3:14b",
            options={"reasoning_effort": "none"},
        )
    if name == "openrouter":
        api_key = environ.get("OPENROUTER_API_KEY")
        if not api_key:
            raise AIError("OPENROUTER_API_KEY is not set.")
        # Route only to providers that support every request parameter, such as response_format.
        return Provider(
            name="OpenRouter",
            base_url="https://openrouter.ai/api/v1",
            model="openai/gpt-oss-120b",
            headers={"Authorization": f"Bearer {api_key}"},
            options={"provider": {"require_parameters": True}},
        )
    raise AIError(f"Unknown AI_PROVIDER: {name}.")


def chat(
    messages: list[dict[str, str]],
    response_format: dict | None = None,
    *,
    transport: httpx2.BaseTransport | None = None,
) -> str:
    provider = configured_provider()
    body = {"model": provider.model, "messages": messages, **provider.options}
    if response_format:
        body["response_format"] = response_format
    try:
        with httpx2.Client(transport=transport, timeout=timeout_seconds) as client:
            response = client.post(f"{provider.base_url}/chat/completions", headers=provider.headers, json=body)
            response.raise_for_status()
    except httpx2.TimeoutException:
        raise AIError(f"{provider.name} did not respond within {timeout_seconds} seconds.") from None
    except httpx2.HTTPStatusError as error:
        raise AIError(f"{provider.name} returned HTTP {error.response.status_code}: {error.response.text[:error_body_limit]}") from None
    except httpx2.RequestError:
        raise AIError(f"Could not reach {provider.name} at {provider.base_url}.") from None
    try:
        return response.json()["choices"][0]["message"]["content"]
    except (ValueError, KeyError, IndexError, TypeError):
        raise AIError(f"{provider.name} returned an unexpected response.") from None


if __name__ == "__main__":
    print(chat([{"role": "user", "content": " ".join(sys.argv[1:])}]))
