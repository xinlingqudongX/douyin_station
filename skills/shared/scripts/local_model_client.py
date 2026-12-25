#!/usr/bin/env python3
"""调用本地 OpenAI 兼容模型的最小客户端（标准库实现，无第三方依赖）。

默认读取：
    LOCAL_LLM_BASE_URL  http://127.0.0.1:8081/v1
    LOCAL_LLM_API_KEY   12345
    LOCAL_LLM_MODEL     Ling-3.0-tiny-Q4_K_M
"""
from __future__ import annotations

import json
import os
import re
import time
import urllib.error
import urllib.request
from typing import Any

DEFAULT_BASE_URL = "http://127.0.0.1:8081/v1"
DEFAULT_API_KEY = "12345"
DEFAULT_MODEL = "Ling-3.0-tiny-Q4_K_M"


def _join_url(base_url: str, path: str) -> str:
    return base_url.rstrip("/") + "/" + path.lstrip("/")


def _headers(api_key: str) -> dict[str, str]:
    return {"Content-Type": "application/json", "Authorization": f"Bearer {api_key}"}


def list_models(base_url: str | None = None, api_key: str | None = None, timeout: float = 15) -> dict:
    base_url = base_url or os.environ.get("LOCAL_LLM_BASE_URL", DEFAULT_BASE_URL)
    api_key = api_key or os.environ.get("LOCAL_LLM_API_KEY", DEFAULT_API_KEY)
    req = urllib.request.Request(_join_url(base_url, "models"), headers=_headers(api_key), method="GET")
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            return json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as exc:
        body = exc.read().decode("utf-8", errors="replace")[:800]
        raise RuntimeError(f"GET /models 失败 HTTP {exc.code}: {body}") from exc
    except (urllib.error.URLError, TimeoutError, OSError) as exc:
        raise RuntimeError(f"连接本地模型失败（{base_url}）: {exc}") from exc


def _strip_thinking(text: str) -> str:
    # 服务端已通过 enable_thinking=False 关闭思考；这里再兜底清理可能残留的标签。
    return re.sub(r"<think>.*?</think>", "", text, flags=re.DOTALL).strip()


def chat_completion(
    messages: list[dict[str, Any]],
    *,
    max_tokens: int = 1200,
    temperature: float = 0.3,
    top_p: float = 0.9,
    top_k: int = 40,
    repeat_penalty: float = 1.05,
    response_format: dict | None = None,
    stop: list[str] | None = None,
    base_url: str | None = None,
    api_key: str | None = None,
    model: str | None = None,
    timeout: float = 240,
    extra: dict | None = None,
) -> dict[str, Any]:
    """调用 /chat/completions，返回 {content, meta}。异常直接抛出 RuntimeError。"""
    base_url = base_url or os.environ.get("LOCAL_LLM_BASE_URL", DEFAULT_BASE_URL)
    api_key = api_key or os.environ.get("LOCAL_LLM_API_KEY", DEFAULT_API_KEY)
    model = model or os.environ.get("LOCAL_LLM_MODEL", DEFAULT_MODEL)
    payload: dict[str, Any] = {
        "model": model,
        "messages": messages,
        "temperature": temperature,
        "top_p": top_p,
        "top_k": top_k,
        "repeat_penalty": repeat_penalty,
        "max_tokens": max_tokens,
        "chat_template_kwargs": {"enable_thinking": False},
    }
    if response_format is not None:
        payload["response_format"] = response_format
    if stop:
        payload["stop"] = stop
    if extra:
        payload.update(extra)

    req = urllib.request.Request(
        _join_url(base_url, "chat/completions"),
        data=json.dumps(payload, ensure_ascii=False).encode("utf-8"),
        headers=_headers(api_key),
        method="POST",
    )
    started = time.time()
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            data = json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as exc:
        body = exc.read().decode("utf-8", errors="replace")[:1000]
        raise RuntimeError(f"POST /chat/completions 失败 HTTP {exc.code}: {body}") from exc
    except (urllib.error.URLError, TimeoutError, OSError) as exc:
        raise RuntimeError(f"调用本地模型失败（{base_url}）: {exc}") from exc
    except json.JSONDecodeError as exc:
        raise RuntimeError(f"本地模型返回了非 JSON 响应: {exc}") from exc

    try:
        choice = data["choices"][0]
    except (KeyError, IndexError, TypeError) as exc:
        raise RuntimeError(f"本地模型响应缺少 choices: {str(data)[:500]}") from exc
    message = choice.get("message") or {}
    content = message.get("content") or ""
    if isinstance(content, list):  # 个别兼容实现返回 content parts
        content = "".join(part.get("text", "") if isinstance(part, dict) else str(part) for part in content)
    content = _strip_thinking(str(content))
    meta = {
        "elapsed_s": round(time.time() - started, 2),
        "finish_reason": choice.get("finish_reason"),
        "usage": data.get("usage", {}),
        "raw_len": len(content),
        "model": data.get("model") or model,
    }
    return {"content": content, "meta": meta}


if __name__ == "__main__":
    info = list_models()
    print(json.dumps({"models": [m.get("id") or m.get("name") for m in info.get("data", info.get("models", []))]}, ensure_ascii=False, indent=2))
