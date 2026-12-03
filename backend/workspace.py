import json
import re
from os import environ
from hashlib import sha256
from pathlib import Path
from tempfile import NamedTemporaryFile
from threading import Lock
from unicodedata import normalize
from uuid import uuid4

from fastapi import APIRouter, Depends, HTTPException, Request, UploadFile
from pydantic import BaseModel, Field
from fastapi.responses import FileResponse


EDITOR_ORIGINS = {"http://localhost:5180", "http://127.0.0.1:5180"}


def local_editor(request: Request, allow_media_referrer: bool = False):
    origin = request.headers.get("origin")
    if origin is None and allow_media_referrer:
        referrer = request.headers.get("referer", "")
        origin = next((value for value in EDITOR_ORIGINS if referrer.startswith(value + "/")), None)
    if (request.client is None or request.client.host not in {"127.0.0.1", "::1"}
            or origin not in EDITOR_ORIGINS):
        raise HTTPException(403, "Workspace is available only to the local editor.")


def require_local_editor(request: Request):
    local_editor(request)


router = APIRouter(prefix="/api/workspace", dependencies=[Depends(require_local_editor)])
asset_reader = APIRouter(prefix="/api/workspace")
FOLDERS = ("Projects", "Templates", "Assets", "Exports", "Backups", "Cache")
ASSET_EXTENSIONS = {".mp4", ".webm", ".png", ".jpg", ".jpeg", ".webp", ".gif"}
EXPORT_EXTENSIONS = {".html", ".zip", ".png", ".json"}
write_lock = Lock()


class OpenWorkspace(BaseModel):
    root: str
    projects: list[dict] = Field(default_factory=list)


class SaveProject(BaseModel):
    root: str
    project: dict
    draft: bool = False
    previous: dict | None = None
    create: bool = False


@router.get("/default")
def default_workspace():
    return {"root": environ.get("CTA_STUDIO_WORKSPACE") or str(Path.home() / "Documents" / "CTA_Studio_Workspace")}


def workspace_root(value: str):
    raw = Path(value)
    if not raw.is_absolute() or raw == Path(raw.anchor):
        raise HTTPException(400, "Choose an absolute Workspace folder, not a drive root.")
    root = raw.resolve()
    if (root / ".cta-workspace").is_symlink():
        raise HTTPException(400, "Invalid Workspace marker.")
    return root


def folder(root: Path, name: str):
    directory = root / name
    if directory.resolve() != directory:
        raise HTTPException(400, "Workspace subfolders cannot be redirected.")
    return directory


def project_id(project: dict):
    value = project.get("id")
    if not isinstance(value, str) or not re.fullmatch(r"[a-zA-Z0-9_-]{1,120}", value):
        raise HTTPException(400, "Invalid project ID.")
    return value


def project_name_key(project: dict):
    details = project.get("project")
    name = details.get("name") if isinstance(details, dict) else None
    if not isinstance(name, str) or not name.strip():
        raise HTTPException(400, "Enter a project name.")
    return normalize("NFKC", name.strip()).lower()


def read_record(path: Path):
    if path.is_symlink():
        raise HTTPException(400, "Workspace project files cannot be redirected.")
    return json.loads(path.read_text(encoding="utf-8")) if path.exists() else None


def write_record(path: Path, project: dict):
    temporary = None
    try:
        with NamedTemporaryFile(mode="w", encoding="utf-8", dir=path.parent, delete=False) as stream:
            temporary = Path(stream.name)
            json.dump(project, stream, ensure_ascii=False, indent=2)
        temporary.replace(path)
    finally:
        if temporary is not None:
            temporary.unlink(missing_ok=True)


def require_workspace(value: str):
    root = workspace_root(value)
    if not (root / ".cta-workspace").is_file():
        raise HTTPException(404, "Connect this Workspace before saving.")
    return root


def is_workspace_asset(path: Path):
    return path.suffix.lower() in ASSET_EXTENSIONS and not path.is_symlink() and path.is_file()


@router.get("/assets")
def list_assets(root: str):
    directory = folder(require_workspace(root), "Assets")
    return [path.name for path in sorted(directory.iterdir()) if is_workspace_asset(path)]


@router.post("/assets")
def upload_asset(root: str, file: UploadFile):
    temporary = None
    try:
        suffix = Path(file.filename or "").suffix.lower()
        if suffix not in ASSET_EXTENSIONS:
            raise HTTPException(415, "Choose an MP4, WebM, PNG, JPEG, WebP or GIF file.")
        directory = folder(require_workspace(root), "Assets")
        label = re.sub(r'[^\w .-]', '_', Path(file.filename or "").stem).strip(' .')[:90].rstrip(' .')
        name = f"{uuid4().hex}-{label}{suffix}" if label else uuid4().hex + suffix
        size = 0
        with NamedTemporaryFile(dir=directory, suffix=".tmp", delete=False) as stream:
            temporary = Path(stream.name)
            while chunk := file.file.read(1024 * 1024):
                size += len(chunk)
                if size > 512 * 1024 * 1024:
                    raise HTTPException(413, "Media must be 512 MB or smaller.")
                stream.write(chunk)
        if not size:
            raise HTTPException(400, "The media file is empty.")
        temporary.replace(directory / name)
        return {"filename": name, "url": f"Assets/{name}", "size": size}
    finally:
        file.file.close()
        if temporary is not None:
            temporary.unlink(missing_ok=True)


@asset_reader.api_route("/asset-file", methods=["GET", "HEAD"])
def asset_file(request: Request, root: str, name: str):
    local_editor(request, allow_media_referrer=True)
    if name in {".", ".."} or any(char in name for char in '/\\:\x00'):
        raise HTTPException(404, "Workspace media file not found.")
    path = folder(require_workspace(root), "Assets") / name
    if not is_workspace_asset(path):
        raise HTTPException(404, "Workspace media file not found.")
    return FileResponse(path, headers={"X-Content-Type-Options": "nosniff"})


@router.post("/open")
def open_workspace(body: OpenWorkspace):
    root = workspace_root(body.root)
    for project in body.projects:
        project_id(project)
        project_name_key(project)
    try:
        with write_lock:
            for name in FOLDERS:
                folder(root, name).mkdir(parents=True, exist_ok=True)
            for project in body.projects:
                key = project_id(project)
                path = folder(root, "Projects") / f"{key}.json"
                existing = read_record(path)
                if existing == project:
                    continue
                fingerprint = sha256(json.dumps(project, sort_keys=True).encode()).hexdigest()
                backup = folder(root, "Backups") / f"browser-{key}-{fingerprint}.json"
                if read_record(backup) is None:
                    write_record(backup, project)
                if existing is None:
                    write_record(path, project)
            projects = [read_record(p) for p in sorted(folder(root, "Projects").glob("*.json"))]
            drafts = [read_record(p) for p in folder(root, "Cache").glob("draft-*.json")]
            (root / ".cta-workspace").touch()
        return {"root": str(root), "projects": projects, "drafts": drafts}
    except (OSError, ValueError) as error:
        raise HTTPException(400, f"Unable to open Workspace: {error}") from error


@router.post("/project")
def save_project(body: SaveProject):
    root = require_workspace(body.root)
    key = project_id(body.project)
    name = project_name_key(body.project)
    if body.previous is not None and project_id(body.previous) != key:
        raise HTTPException(400, "Project ID mismatch.")
    path = folder(root, "Projects") / f"{key}.json"
    draft = folder(root, "Cache") / f"draft-{key}.json"
    try:
        with write_lock:
            previous = read_record(path)
            if body.create and previous is not None:
                raise HTTPException(409, "A project with this ID already exists.")
            if body.draft:
                if previous is None and body.previous is not None:
                    write_record(path, body.previous)
                write_record(draft, body.project)
                path = draft
            else:
                if previous is None or project_name_key(previous) != name:
                    for other in path.parent.glob("*.json"):
                        if other != path and project_name_key(read_record(other)) == name:
                            raise HTTPException(409, "A project with this name already exists.")
                if previous is not None and previous != body.project:
                    write_record(folder(root, "Backups") / f"{key}-{uuid4().hex}.json", previous)
                write_record(path, body.project)
                draft.unlink(missing_ok=True)
        return {"path": str(path), "name": path.name}
    except (OSError, ValueError) as error:
        raise HTTPException(400, f"Unable to save project: {error}") from error


@router.post("/export")
async def save_export(request: Request, root: str, name: str):
    workspace = require_workspace(root)
    if (not re.fullmatch(r'[^<>:"/\\|?*\x00-\x1f]{1,180}\.[a-z]+', name, re.IGNORECASE)
            or Path(name).suffix.lower() not in EXPORT_EXTENSIONS
            or name.startswith(".") or name.rsplit(".", 1)[0].strip() != name.rsplit(".", 1)[0]
            or name.rsplit(".", 1)[0].endswith(".")
            or re.match(r"^(CON|PRN|AUX|NUL|COM[1-9\u00b9\u00b2\u00b3]|LPT[1-9\u00b9\u00b2\u00b3]|CONIN\$|CONOUT\$)(\.|$)", name, re.IGNORECASE)):
        raise HTTPException(400, "Invalid export filename.")
    directory = folder(workspace, "Exports")
    temporary = None
    try:
        with NamedTemporaryFile(dir=directory, suffix=".tmp", delete=False) as stream:
            temporary = Path(stream.name)
            async for chunk in request.stream():
                stream.write(chunk)
        if not temporary.stat().st_size:
            raise HTTPException(400, "The export is empty.")
        with write_lock:
            destination = directory / name
            if destination.exists() or destination.is_symlink():
                raise HTTPException(409, "An export with this name already exists. Choose a different name.")
            temporary.replace(destination)
        return {"path": str(destination), "name": destination.name}
    except OSError as error:
        raise HTTPException(400, f"Unable to save export: {error}") from error
    finally:
        if temporary is not None:
            temporary.unlink(missing_ok=True)


class SaveTemplate(BaseModel):
    root: str
    template: dict
    previous: dict | None = None


@router.get("/templates")
def list_templates(root: str):
    directory = folder(require_workspace(root), "Templates")
    with write_lock:
        return [read_record(path) for path in sorted(directory.glob("*.json"))
                if path.is_file() and not path.is_symlink()]


@router.post("/templates")
def save_template(body: SaveTemplate):
    directory = folder(require_workspace(body.root), "Templates")
    design = body.template.get("design")
    if body.template.get("version") != 1 or not isinstance(design, dict):
        raise HTTPException(400, "Invalid template.")
    key = project_id(design)
    name = project_name_key(design)
    path = directory / f"{key}.json"
    with write_lock:
        existing = read_record(path)
        if existing != body.previous:
            raise HTTPException(409, "This template has changed. Reopen it or save a copy.")
        for other in directory.glob("*.json"):
            if other != path and other.is_file() and not other.is_symlink():
                saved = read_record(other)
                if isinstance(saved, dict) and isinstance(saved.get("design"), dict):
                    if project_name_key(saved["design"]) == name:
                        raise HTTPException(409, "A template with this name already exists.")
        write_record(path, body.template)
    return body.template


def available_exports(root: str):
    directory = folder(require_workspace(root), "Exports")
    return [p for p in sorted(directory.iterdir()) if p.is_file() and not p.is_symlink()
            and p.suffix.lower() in EXPORT_EXTENSIONS]


@router.get("/exports")
def list_exports(root: str):
    return [{"name": p.name, "path": str(p)} for p in available_exports(root)]


@router.get("/export-file")
def export_file(root: str, name: str):
    for path in available_exports(root):
        if path.name == name:
            return FileResponse(path, filename=name, media_type="application/octet-stream")
    raise HTTPException(404, "Export file not found.")
