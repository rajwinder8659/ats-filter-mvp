import html
import json
import re
import time
from dataclasses import dataclass
from html.parser import HTMLParser
from pathlib import Path
from typing import Any, Optional

import requests

from app.config import settings

SUPPORTED_DATALAB_MODES = {"lite", "fast", "balanced", "accurate"}
BLOCK_BREAK_TAGS = {
    "p",
    "div",
    "br",
    "li",
    "tr",
    "h1",
    "h2",
    "h3",
    "h4",
    "h5",
    "h6",
    "section",
    "article",
    "header",
    "footer",
}
CELL_SEPARATOR_TAGS = {"td", "th"}


class _HtmlTextExtractor(HTMLParser):
    """Converts Datalab JSON block HTML snippets into clean readable text."""

    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self._parts: list[str] = []

    def handle_starttag(self, tag: str, attrs: list[tuple[str, Optional[str]]]) -> None:
        lower = tag.lower()
        if lower == "br":
            self._parts.append("\n")
        elif lower == "li":
            self._parts.append("\n- ")

    def handle_endtag(self, tag: str) -> None:
        lower = tag.lower()
        if lower in CELL_SEPARATOR_TAGS:
            self._parts.append(" | ")
        elif lower in BLOCK_BREAK_TAGS:
            self._parts.append("\n")

    def handle_data(self, data: str) -> None:
        if data:
            self._parts.append(data)

    def get_text(self) -> str:
        raw = "".join(self._parts)
        raw = html.unescape(raw).replace("\xa0", " ")
        lines = [re.sub(r"[ \t]+", " ", line).strip(" |") for line in raw.splitlines()]
        cleaned = "\n".join(line for line in lines if line)
        return re.sub(r"\n{3,}", "\n\n", cleaned).strip()


def html_to_plain_text(snippet: str) -> str:
    if not snippet or not snippet.strip():
        return ""
    parser = _HtmlTextExtractor()
    parser.feed(snippet)
    parser.close()
    return parser.get_text()


def _extract_blocks_from_node(
    node: Any,
    blocks: list[dict[str, Any]],
    current_page: int,
    page_counter: list[int],
) -> None:
    if isinstance(node, list):
        for item in node:
            _extract_blocks_from_node(item, blocks, current_page, page_counter)
        return

    if not isinstance(node, dict):
        return

    block_type = str(node.get("block_type") or "")
    if block_type == "Page":
        page_counter[0] += 1
        current_page = page_counter[0]

    children = node.get("children")
    has_children = isinstance(children, list) and len(children) > 0

    if has_children:
        for child in children:
            _extract_blocks_from_node(child, blocks, current_page, page_counter)
        return

    text = ""
    if isinstance(node.get("html"), str) and node["html"].strip():
        text = html_to_plain_text(node["html"])
    elif isinstance(node.get("text"), str) and node["text"].strip():
        text = node["text"].strip()
    elif isinstance(node.get("markdown"), str) and node["markdown"].strip():
        text = node["markdown"].strip()

    if text:
        blocks.append(
            {
                "block_type": block_type or "Text",
                "page": current_page or 1,
                "text": text,
            }
        )


def parse_datalab_json_document(
    document_json: Any,
    reported_page_count: Optional[int] = None,
) -> tuple[str, list[dict[str, Any]], int]:
    """
    Walk Datalab's hierarchical JSON block tree and return:
    (plain_text, structured_blocks, page_count)
    """
    if isinstance(document_json, str):
        try:
            document_json = json.loads(document_json)
        except json.JSONDecodeError:
            text = html_to_plain_text(document_json)
            return text, [], reported_page_count or (1 if text else 0)

    blocks: list[dict[str, Any]] = []
    page_counter = [0]
    _extract_blocks_from_node(document_json, blocks, current_page=0, page_counter=page_counter)

    full_text = "\n\n".join(block["text"] for block in blocks if block.get("text")).strip()
    page_count = reported_page_count or page_counter[0] or (1 if full_text else 0)
    return full_text, blocks, page_count


@dataclass
class DatalabOcrResult:
    text: str
    page_count: int
    blocks: list[dict[str, Any]]
    raw_json: Any
    mode_used: str
    parse_error: Optional[str] = None


def _resolve_datalab_mode() -> str:
    mode = (settings.datalab_mode or "lite").strip().lower()
    return mode if mode in SUPPORTED_DATALAB_MODES else "lite"


def extract_pdf_to_json_with_datalab(file_path: Path, filename: str) -> DatalabOcrResult:
    """
    Submit a PDF to Datalab's /api/v1/convert endpoint using the cheapest `lite` mode
    by default with `output_format=json`, poll until complete, and parse the JSON tree.
    """
    mode = _resolve_datalab_mode()

    if not settings.is_datalab_configured:
        return DatalabOcrResult(
            text="",
            page_count=0,
            blocks=[],
            raw_json=None,
            mode_used=mode,
            parse_error="DATALAB_API_KEY is not configured on the server.",
        )

    headers = {"X-API-Key": settings.datalab_api_key.strip()}
    api_url = settings.datalab_api_url.strip() or "https://www.datalab.to/api/v1/convert"

    try:
        with file_path.open("rb") as pdf_file:
            submit_response = requests.post(
                api_url,
                headers=headers,
                files={"file": (filename, pdf_file, "application/pdf")},
                data={
                    "output_format": "json",
                    "mode": mode,
                },
                timeout=60,
            )
        submit_response.raise_for_status()
        submit_payload = submit_response.json()
    except requests.RequestException as exc:
        detail = ""
        if getattr(exc, "response", None) is not None:
            detail = f" ({exc.response.status_code}: {exc.response.text[:240]})"
        return DatalabOcrResult(
            text="",
            page_count=0,
            blocks=[],
            raw_json=None,
            mode_used=mode,
            parse_error=f"Datalab submit failed: {exc}{detail}",
        )
    except ValueError as exc:
        return DatalabOcrResult(
            text="",
            page_count=0,
            blocks=[],
            raw_json=None,
            mode_used=mode,
            parse_error=f"Invalid JSON returned by Datalab submit endpoint: {exc}",
        )

    if submit_payload.get("success") is False:
        return DatalabOcrResult(
            text="",
            page_count=0,
            blocks=[],
            raw_json=None,
            mode_used=mode,
            parse_error=str(submit_payload.get("error") or "Datalab rejected the PDF."),
        )

    check_url = submit_payload.get("request_check_url")
    if not check_url:
        # Handle synchronous response if a self-hosted/proxied Datalab endpoint returns JSON directly
        raw_json = submit_payload.get("json")
        if raw_json is not None:
            text, blocks, page_count = parse_datalab_json_document(
                raw_json, submit_payload.get("page_count")
            )
            return DatalabOcrResult(
                text=text,
                page_count=page_count,
                blocks=blocks,
                raw_json=raw_json,
                mode_used=mode,
                parse_error=None if len(text) >= 15 else "Datalab OCR returned very little text.",
            )
        return DatalabOcrResult(
            text="",
            page_count=0,
            blocks=[],
            raw_json=None,
            mode_used=mode,
            parse_error="Datalab response missing request_check_url.",
        )

    deadline = time.monotonic() + max(10.0, settings.datalab_timeout_seconds)
    poll_interval = max(0.5, settings.datalab_poll_interval_seconds)

    while time.monotonic() < deadline:
        time.sleep(poll_interval)
        try:
            poll_response = requests.get(check_url, headers=headers, timeout=30)
            poll_response.raise_for_status()
            poll_payload = poll_response.json()
        except requests.RequestException as exc:
            return DatalabOcrResult(
                text="",
                page_count=0,
                blocks=[],
                raw_json=None,
                mode_used=mode,
                parse_error=f"Datalab polling failed: {exc}",
            )
        except ValueError as exc:
            return DatalabOcrResult(
                text="",
                page_count=0,
                blocks=[],
                raw_json=None,
                mode_used=mode,
                parse_error=f"Invalid JSON during Datalab polling: {exc}",
            )

        status = str(poll_payload.get("status") or "").lower()
        if status == "complete":
            raw_json = poll_payload.get("json")
            reported_pages = poll_payload.get("page_count")
            text, blocks, page_count = parse_datalab_json_document(raw_json, reported_pages)

            # Fallback if Datalab returned markdown/text alongside empty json
            if not text and isinstance(poll_payload.get("markdown"), str):
                text = poll_payload["markdown"].strip()

            parse_error = (
                "Datalab OCR returned very little text." if len(text) < 15 else None
            )
            return DatalabOcrResult(
                text=text,
                page_count=page_count,
                blocks=blocks,
                raw_json=raw_json,
                mode_used=mode,
                parse_error=parse_error,
            )

        if status == "failed" or poll_payload.get("success") is False:
            return DatalabOcrResult(
                text="",
                page_count=0,
                blocks=[],
                raw_json=None,
                mode_used=mode,
                parse_error=str(poll_payload.get("error") or "Datalab OCR processing failed."),
            )

    return DatalabOcrResult(
        text="",
        page_count=0,
        blocks=[],
        raw_json=None,
        mode_used=mode,
        parse_error=f"Datalab OCR timed out after {int(settings.datalab_timeout_seconds)}s.",
    )
