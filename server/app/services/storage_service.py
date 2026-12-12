import csv
import io
import json
import re
import uuid
import zipfile
from datetime import datetime, timezone
from pathlib import Path
from typing import Optional

from fastapi import UploadFile

from app.config import settings
from app.schemas import ExportZipRequest, StoredResumeMeta

MANIFEST_FILENAME = "manifest.json"
SAFE_NAME_PATTERN = re.compile(r"[^A-Za-z0-9._-]+")


def _manifest_path() -> Path:
    return settings.storage_path / MANIFEST_FILENAME


def _load_manifest() -> dict[str, dict]:
    path = _manifest_path()
    if not path.exists():
        return {}
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except (json.JSONDecodeError, OSError):
        return {}


def _save_manifest(data: dict[str, dict]) -> None:
    path = _manifest_path()
    path.write_text(json.dumps(data, indent=2), encoding="utf-8")


def _sanitize_filename(name: str) -> str:
    base = Path(name or "resume.pdf").name
    cleaned = SAFE_NAME_PATTERN.sub("_", base).strip("._")
    if not cleaned:
        cleaned = "resume.pdf"
    if not cleaned.lower().endswith(".pdf"):
        cleaned = f"{cleaned}.pdf"
    return cleaned


async def save_uploaded_resumes(files: list[UploadFile]) -> list[StoredResumeMeta]:
    manifest = _load_manifest()
    saved_items: list[StoredResumeMeta] = []

    for upload in files:
        content = await upload.read()
        if not content:
            continue

        resume_id = uuid.uuid4().hex[:12]
        safe_original = _sanitize_filename(upload.filename or "resume.pdf")
        stored_filename = f"{resume_id}__{safe_original}"
        target_path = settings.storage_path / stored_filename
        target_path.write_bytes(content)

        meta = {
            "resume_id": resume_id,
            "original_filename": safe_original,
            "stored_filename": stored_filename,
            "size_bytes": len(content),
            "uploaded_at": datetime.now(timezone.utc).isoformat(),
        }
        manifest[resume_id] = meta
        saved_items.append(
            StoredResumeMeta(
                resume_id=resume_id,
                original_filename=safe_original,
                size_bytes=len(content),
                uploaded_at=meta["uploaded_at"],
            )
        )

    _save_manifest(manifest)
    return saved_items


def list_stored_resumes() -> list[StoredResumeMeta]:
    manifest = _load_manifest()
    items: list[StoredResumeMeta] = []
    for meta in manifest.values():
        file_path = settings.storage_path / meta["stored_filename"]
        if file_path.exists():
            items.append(
                StoredResumeMeta(
                    resume_id=meta["resume_id"],
                    original_filename=meta["original_filename"],
                    size_bytes=meta["size_bytes"],
                    uploaded_at=meta["uploaded_at"],
                )
            )
    items.sort(key=lambda item: item.uploaded_at, reverse=True)
    return items


def resolve_stored_resume(resume_id: str) -> Optional[tuple[Path, str]]:
    manifest = _load_manifest()
    meta = manifest.get(resume_id)
    if not meta:
        return None
    file_path = settings.storage_path / meta["stored_filename"]
    if not file_path.exists():
        return None
    return file_path, meta["original_filename"]


def resolve_stored_resume_meta(resume_id: str) -> Optional[tuple[Path, dict]]:
    manifest = _load_manifest()
    meta = manifest.get(resume_id)
    if not meta:
        return None
    file_path = settings.storage_path / meta["stored_filename"]
    if not file_path.exists():
        return None
    return file_path, meta


def _ocr_json_path(resume_id: str) -> Path:
    return settings.storage_path / f"{resume_id}__ocr.json"


def save_ocr_result(resume_id: str, payload: dict) -> Path:
    path = _ocr_json_path(resume_id)
    path.write_text(json.dumps(payload, indent=2), encoding="utf-8")
    return path


def load_ocr_result(resume_id: str) -> Optional[dict]:
    path = _ocr_json_path(resume_id)
    if not path.exists():
        return None
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except (json.JSONDecodeError, OSError):
        return None


def delete_stored_resume(resume_id: str) -> bool:
    manifest = _load_manifest()
    meta = manifest.pop(resume_id, None)
    if not meta:
        return False
    file_path = settings.storage_path / meta["stored_filename"]
    if file_path.exists():
        file_path.unlink(missing_ok=True)
    ocr_path = _ocr_json_path(resume_id)
    if ocr_path.exists():
        ocr_path.unlink(missing_ok=True)
    _save_manifest(manifest)
    return True


def clear_stored_resumes() -> int:
    manifest = _load_manifest()
    removed = 0
    for resume_id, meta in manifest.items():
        file_path = settings.storage_path / meta["stored_filename"]
        if file_path.exists():
            file_path.unlink(missing_ok=True)
            removed += 1
        ocr_path = _ocr_json_path(resume_id)
        if ocr_path.exists():
            ocr_path.unlink(missing_ok=True)
    _save_manifest({})
    return removed


def build_export_zip(req: ExportZipRequest) -> io.BytesIO:
    """Create an in-memory ZIP of shortlisted PDFs kept on the server plus optional CSV."""
    buffer = io.BytesIO()
    used_names: set[str] = set()

    with zipfile.ZipFile(buffer, mode="w", compression=zipfile.ZIP_DEFLATED) as archive:
        for row in req.candidates:
            resolved = resolve_stored_resume(row.resume_id)
            if not resolved:
                continue
            file_path, original_name = resolved
            arcname = original_name
            counter = 2
            while arcname in used_names:
                stem = Path(original_name).stem
                suffix = Path(original_name).suffix
                arcname = f"{stem}_{counter}{suffix}"
                counter += 1
            used_names.add(arcname)
            archive.write(file_path, arcname=f"resumes/{arcname}")

        if req.include_csv:
            csv_buffer = io.StringIO()
            writer = csv.writer(csv_buffer)
            writer.writerow(
                [
                    "Filename",
                    "Match Score (%)",
                    "Fit Label",
                    "Matched Keywords",
                    "Missing Keywords",
                    "AI Summary",
                ]
            )
            for row in req.candidates:
                writer.writerow(
                    [
                        row.filename,
                        f"{row.match_score:.1f}",
                        row.fit_label,
                        "; ".join(row.matched_keywords),
                        "; ".join(row.missing_keywords),
                        row.summary,
                    ]
                )
            archive.writestr("shortlisted_summary.csv", csv_buffer.getvalue())

    buffer.seek(0)
    return buffer
