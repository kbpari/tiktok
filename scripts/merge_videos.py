import json
import os
import subprocess
import tempfile
from datetime import datetime, timezone
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

BASE = os.environ["SUPABASE_URL"].rstrip("/")
KEY = os.environ["SUPABASE_SERVICE_ROLE_KEY"]
JOB_ID = os.environ["JOB_ID"]
HEADERS = {"apikey": KEY, "Authorization": f"Bearer {KEY}"}

def request(url, method="GET", data=None, extra=None):
    headers = dict(HEADERS)
    if extra:
        headers.update(extra)
    body = None if data is None else json.dumps(data).encode()
    req = urllib.request.Request(url, data=body, headers=headers, method=method)
    try:
        with urllib.request.urlopen(req, timeout=180) as response:
            return response.read()
    except urllib.error.HTTPError as exc:
        detail = exc.read().decode("utf-8", errors="replace")[:1200]
        raise RuntimeError(f"Supabase HTTP {exc.code}: {detail}") from exc

def update_job(values):
    request(f"{BASE}/rest/v1/merge_video_jobs?id=eq.{JOB_ID}", "PATCH", values,
            {"Content-Type": "application/json", "Prefer": "return=minimal"})

def storage_url(path):
    encoded = urllib.parse.quote(path, safe="/")
    return f"{BASE}/storage/v1/object/tiktok-videos/{encoded}"

try:
    jobs = json.loads(request(
        f"{BASE}/rest/v1/merge_video_jobs?id=eq.{JOB_ID}&select=*"
    ))
    if not jobs:
        raise RuntimeError("Job tidak ditemukan di Supabase.")
    job = jobs[0]
    # Allow retrying a failed GitHub Actions job after its cause has been fixed.
    if job["status"] not in ("queued", "processing", "failed"):
        raise RuntimeError(f"Status job tidak dapat diproses: {job['status']}")
    update_job({"status": "processing", "error_message": None})

    with tempfile.TemporaryDirectory() as temp:
        root = Path(temp)
        concat_file = root / "concat.txt"
        local_files = []
        for index, path in enumerate(job["input_paths"], 1):
            target = root / f"clip_{index:04d}.mp4"
            req = urllib.request.Request(storage_url(path), headers=HEADERS)
            with urllib.request.urlopen(req, timeout=300) as response, open(target, "wb") as out:
                while True:
                    chunk = response.read(1024 * 1024)
                    if not chunk:
                        break
                    out.write(chunk)
            if target.stat().st_size == 0:
                raise RuntimeError(f"Bagian {index} kosong.")
            local_files.append(target)

        # Trim each Flow clip to its scene's share of the requested final duration.
        scene_seconds = float(job["duration_seconds"]) / len(local_files)
        normalized_files = []
        for index, source in enumerate(local_files, 1):
            normalized = root / f"normalized_{index:04d}.mp4"
            result = subprocess.run(
                ["ffmpeg", "-hide_banner", "-y", "-i", str(source), "-t", f"{scene_seconds:.3f}",
                 "-vf", "scale=1080:1920:force_original_aspect_ratio=decrease,pad=1080:1920:(ow-iw)/2:(oh-ih)/2,setsar=1",
                 "-r", "30", "-c:v", "libx264", "-preset", "veryfast", "-crf", "22",
                 "-c:a", "aac", "-b:a", "160k", "-ar", "44100", "-ac", "2",
                 "-movflags", "+faststart", str(normalized)],
                capture_output=True, text=True
            )
            if result.returncode != 0 or not normalized.exists() or normalized.stat().st_size == 0:
                raise RuntimeError(f"FFmpeg gagal menyiapkan adegan {index}: " + result.stderr[-1200:])
            normalized_files.append(normalized)

        concat_file.write_text("".join(f"file '{p.as_posix()}'\\n" for p in normalized_files), encoding="utf-8")
        output = root / "video-gabungan.mp4"
        result = subprocess.run(
            ["ffmpeg", "-hide_banner", "-y", "-f", "concat", "-safe", "0",
             "-i", str(concat_file), "-c", "copy", "-movflags", "+faststart", str(output)],
            capture_output=True, text=True
        )
        if result.returncode != 0:
            raise RuntimeError("FFmpeg gagal menggabungkan adegan: " + result.stderr[-1800:])

        output_path = f"{job['user_id']}/merged/{JOB_ID}-video-gabungan.mp4"
        upload_headers = dict(HEADERS)
        upload_headers.update({"Content-Type": "video/mp4", "x-upsert": "true"})
        req = urllib.request.Request(storage_url(output_path), data=open(output, "rb"),
                                     headers={**upload_headers, "Content-Length": str(output.stat().st_size)}, method="POST")
        with urllib.request.urlopen(req, timeout=600):
            pass

        script_payload = {
            "user_id": job["user_id"], "account_id": job.get("account_id"),
            "title": job["title"],
            "script_text": "NASKAH NARASI:\n" + job.get("voiceover", "") +
                           "\n\nSTORYBOARD:\n" + job.get("storyboard", "") +
                           "\n\nPROMPT GOOGLE FLOW:\n" + job.get("prompt", ""),
            "caption": job.get("caption", ""), "hashtags": job.get("hashtags", []),
            "language": "id", "status": "ready"
        }
        script_result = json.loads(request(
            f"{BASE}/rest/v1/video_scripts?select=id", "POST", script_payload,
            {"Content-Type": "application/json", "Prefer": "return=representation"}
        ))
        script_id = script_result[0]["id"]
        video_payload = {
            "user_id": job["user_id"], "account_id": job.get("account_id"),
            "script_id": script_id, "storage_path": output_path,
            "render_status": "ready", "duration_seconds": job["duration_seconds"],
            "width": None, "height": None, "format": "mp4"
        }
        video_result = json.loads(request(
            f"{BASE}/rest/v1/generated_videos?select=id", "POST", video_payload,
            {"Content-Type": "application/json", "Prefer": "return=representation"}
        ))
        update_job({
            "status": "succeeded", "output_path": output_path,
            "script_id": script_id, "generated_video_id": video_result[0]["id"],
            "error_message": None, "updated_at": datetime.now(timezone.utc).isoformat(), "completed_at": datetime.now(timezone.utc).isoformat()
        })
        print(f"MERGE_OK job={JOB_ID} output={output_path} bytes={output.stat().st_size}")
except Exception as exc:
    message = str(exc)[:1800]
    try:
        update_job({"status": "failed", "error_message": message})
    except Exception as update_exc:
        print(f"Could not update job status: {update_exc}")
    raise
