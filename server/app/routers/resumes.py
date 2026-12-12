import asyncio
from typing import Any

from fastapi import APIRouter, File, HTTPException, Query, UploadFile
from fastapi.responses import FileResponse, StreamingResponse

from app.schemas import (
    ExportZipRequest,
    OcrBlock,
    ResumeOcrResponse,
    StoredResumeMeta,
    UploadResumesResponse,
)
from app.services.datalab_service import extract_pdf_to_json_with_datalab
from app.services.storage_service import (
    build_export_zip,
    clear_stored_resumes,
    delete_stored_resume,
    list_stored_resumes,
    load_ocr_result,
    resolve_stored_resume,
    resolve_stored_resume_meta,
    save_ocr_result,
    save_uploaded_resumes,
)

router = APIRouter(prefix="/api/resumes", tags=["resumes"])


@router.post("/upload", response_model=UploadResumesResponse)
async def upload_resumes(files: list[UploadFile] = File(...)) -> UploadResumesResponse:
    """Persist uploaded PDF resumes on the server and return their assigned IDs."""
    if not files:
        raise HTTPException(status_code=400, detail="No files provided.")
    saved = await save_uploaded_resumes(files)
    return UploadResumesResponse(uploaded=saved)


@router.get("", response_model=list[StoredResumeMeta])
def get_stored_resumes() -> list[StoredResumeMeta]:
    """List all resumes currently stored on the server."""
    return list_stored_resumes()


@router.post("/{resume_id}/ocr", response_model=ResumeOcrResponse)
async def ocr_stored_resume(
    resume_id: str,
    force: bool = Query(default=False, description="Re-run Datalab OCR even if cached"),
) -> ResumeOcrResponse:
    """Run Datalab PDF-to-JSON OCR (lite mode by default) on a stored resume."""
    resolved = resolve_stored_resume_meta(resume_id)
    if not resolved:
        raise HTTPException(status_code=404, detail="Resume not found on server.")

    file_path, meta = resolved
    original_name = meta["original_filename"]
    size_bytes = int(meta["size_bytes"])

    if not force:
        cached = load_ocr_result(resume_id)
        if cached and not cached.get("parse_error"):
            return ResumeOcrResponse(
                resume_id=resume_id,
                filename=original_name,
                size_bytes=size_bytes,
                page_count=int(cached.get("page_count") or 0),
                text=str(cached.get("text") or ""),
                blocks=[OcrBlock(**b) for b in cached.get("blocks") or []],
                mode_used=str(cached.get("mode_used") or "lite"),
                cached=True,
                parse_error=None,
            )

    result = await asyncio.to_thread(
        extract_pdf_to_json_with_datalab, file_path, original_name
    )

    if not result.parse_error and result.text:
        save_ocr_result(
            resume_id,
            {
                "resume_id": resume_id,
                "filename": original_name,
                "page_count": result.page_count,
                "mode_used": result.mode_used,
                "text": result.text,
                "blocks": result.blocks,
                "raw_json": result.raw_json,
            },
        )

    return ResumeOcrResponse(
        resume_id=resume_id,
        filename=original_name,
        size_bytes=size_bytes,
        page_count=result.page_count,
        text=result.text,
        blocks=[OcrBlock(**b) for b in result.blocks],
        mode_used=result.mode_used,
        cached=False,
        parse_error=result.parse_error,
    )


@router.get("/{resume_id}/ocr-json")
def get_resume_ocr_json(resume_id: str) -> dict[str, Any]:
    """Return the persisted Datalab JSON OCR output for a stored resume."""
    cached = load_ocr_result(resume_id)
    if not cached:
        raise HTTPException(
            status_code=404,
            detail="OCR JSON not found for this resume. Run POST /api/resumes/{resume_id}/ocr first.",
        )
    return cached


@router.get("/{resume_id}/download")
def download_single_resume(resume_id: str) -> FileResponse:
    """Download a single stored resume PDF from the server."""
    resolved = resolve_stored_resume(resume_id)
    if not resolved:
        raise HTTPException(status_code=404, detail="Resume not found on server.")
    file_path, original_name = resolved
    return FileResponse(
        path=file_path,
        media_type="application/pdf",
        filename=original_name,
    )


@router.post("/export")
def export_shortlisted_zip(payload: ExportZipRequest) -> StreamingResponse:
    """Package selected server-stored PDFs (and optional summary CSV) into a ZIP download."""
    zip_buffer = build_export_zip(payload)
    archive_name = payload.archive_name.strip() or "shortlisted-resumes.zip"
    if not archive_name.endswith(".zip"):
        archive_name = f"{archive_name}.zip"

    return StreamingResponse(
        zip_buffer,
        media_type="application/zip",
        headers={"Content-Disposition": f'attachment; filename="{archive_name}"'},
    )


@router.delete("/{resume_id}")
def remove_single_resume(resume_id: str) -> dict[str, bool]:
    deleted = delete_stored_resume(resume_id)
    if not deleted:
        raise HTTPException(status_code=404, detail="Resume not found.")
    return {"deleted": True}


@router.delete("")
def clear_all_resumes() -> dict[str, int]:
    removed = clear_stored_resumes()
    return {"removed": removed}
