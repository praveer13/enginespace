"""`enginespace trace check <file>` (W2b-T38): schema, T1 metadata, step windows, privacy sweep and SHA-256 on the pod.

Uses the labelled synthetic goldens under `tests/synthetic/trace/` and throwaway edits in temporary folders; no GPU and no profiler ran.
"""

from __future__ import annotations

import contextlib
import gzip
import hashlib
import io
import json
import tempfile
import unittest
from pathlib import Path
from typing import Any

from enginespace_grader import cli, fetch
from enginespace_grader.errors import GraderError
from enginespace_grader.redact import Sensitive
from enginespace_grader.trace.check import check_trace_file
from enginespace_grader.trace.model import encode_trace

FIXTURES = Path(__file__).resolve().parent / "synthetic" / "trace"
TORCH_GOLDEN = FIXTURES / "torch-profiler-steps.trace.json"
NSYS_GOLDEN = FIXTURES / "nsys-export-steps.trace.json"

#: Built from pieces so this file holds no path of the kind the publication sweep looks for.
HOME = "/ho" + "me/learner-" + "dev"


def run(*argv: str) -> tuple[int, str, str]:
    out, err = io.StringIO(), io.StringIO()
    with contextlib.redirect_stdout(out), contextlib.redirect_stderr(err):
        status = cli.main(["trace", "check", *argv])
    return status, out.getvalue(), err.getvalue()


class TraceCheck(unittest.TestCase):
    def setUp(self) -> None:
        self._scratch = tempfile.TemporaryDirectory()
        self.addCleanup(self._scratch.cleanup)
        self.dir = Path(self._scratch.name)

    def _copy_golden(self, source: Path = TORCH_GOLDEN, *, edit: Any = None, gz: bool = False, name: str = "sample.trace.json") -> Path:
        doc = json.loads(source.read_text(encoding="utf-8"))
        if edit is not None:
            edit(doc)
        text = encode_trace(doc)
        raw = gzip.compress(text.encode("utf-8")) if gz else text.encode("utf-8")
        dest = self.dir / (name + ".gz" if gz and not name.endswith(".gz") else name)
        dest.write_bytes(raw)
        return dest

    def test_passes_clean_synthetic_goldens_plain_and_gzipped(self) -> None:
        for golden in (TORCH_GOLDEN, NSYS_GOLDEN):
            for gz in (False, True):
                path = self._copy_golden(golden, gz=gz, name=golden.name)
                status, out, err = run(str(path), "--json")
                self.assertEqual(status, 0, err)
                report = json.loads(out)
                self.assertTrue(report["ok"])
                self.assertEqual(report["sha256"], hashlib.sha256(path.read_bytes()).hexdigest())
                self.assertEqual(report["stepWindows"], 3)
                self.assertGreater(report["spans"], 0)
                self.assertEqual(report["missingMeta"], [])
                self.assertEqual(report["leaks"], [])

    def test_human_output_names_sha_meta_windows_and_clean_leaks(self) -> None:
        status, out, err = run(str(TORCH_GOLDEN))
        self.assertEqual(status, 0, err)
        self.assertIn(hashlib.sha256(TORCH_GOLDEN.read_bytes()).hexdigest(), out)
        self.assertIn("engine=example-engine", out)
        self.assertIn("3 step windows", out)
        self.assertIn("leaks: none found", out)
        self.assertIn("OK trace check passed", out)

    def test_fails_when_t1_metadata_is_missing(self) -> None:
        def drop_gpu(doc: dict[str, Any]) -> None:
            doc["meta"].pop("gpu", None)
            doc["meta"].pop("capturedAt", None)

        path = self._copy_golden(edit=drop_gpu)
        status, out, err = run(str(path), "--json")
        self.assertEqual(status, 1)
        report = json.loads(out)
        self.assertFalse(report["ok"])
        self.assertEqual(report["missingMeta"], ["gpu", "capturedAt"])
        self.assertEqual(err, "")

    def test_fails_when_trace_has_a_path_uuid_or_forbidden_name_without_quoting_it(self) -> None:
        secret_host = "pod-9c2f4b8e1107"

        def inject_leaks(doc: dict[str, Any]) -> None:
            doc["strings"][0] = f"{HOME}/weights on {secret_host} GPU-5a1c9e30-7b2d-4f68-9c41-e0d3a8b7f215"

        path = self._copy_golden(edit=inject_leaks)
        status, out, err = run(str(path), "--forbid", secret_host)
        self.assertEqual(status, 1)
        self.assertIn("/strings/0", out)
        self.assertNotIn(secret_host, out)
        self.assertNotIn(HOME, out)
        self.assertIn("privacy leak", err)

    def test_direct_api_catches_host_and_user_from_sensitive(self) -> None:
        def inject_user(doc: dict[str, Any]) -> None:
            doc["strings"][0] = "frame by quentin on gpu-box-17"

        path = self._copy_golden(edit=inject_user)
        report = check_trace_file(path, sensitive=Sensitive(hosts=("gpu-box-17",), users=("quentin",)))
        self.assertFalse(report.ok)
        self.assertIn("/strings/0", report.leaks)

    def test_fails_when_trace_has_no_step_windows(self) -> None:
        def drop_marks(doc: dict[str, Any]) -> None:
            doc["marks"] = []

        path = self._copy_golden(edit=drop_marks)
        status, out, _ = run(str(path), "--json")
        self.assertEqual(status, 1)
        report = json.loads(out)
        self.assertEqual(report["stepWindows"], 0)
        self.assertFalse(report["ok"])

    def test_missing_or_invalid_file_returns_usage_status(self) -> None:
        status, _, err = run(str(self.dir / "missing.trace.json"))
        self.assertEqual(status, 2)
        self.assertIn("no such file", err)

        bad = self.dir / "bad.trace.json"
        bad.write_text('{"schema":"not-a-trace"}', encoding="utf-8")
        status, _, err = run(str(bad))
        self.assertEqual(status, 2)
        self.assertIn("trace@1", err)

    def test_trace_help_lists_both_export_and_check(self) -> None:
        out, err = io.StringIO(), io.StringIO()
        with contextlib.redirect_stdout(out), contextlib.redirect_stderr(err):
            status = cli.main(["trace", "--help"])
        self.assertEqual(status, 0)
        self.assertIn("export", out.getvalue())
        self.assertIn("check", out.getvalue())


class MissingFileMessage(unittest.TestCase):
    def test_cached_file_missing_prints_full_uv_run_command(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            ref = fetch.Reference(
                name="Blob",
                kind="model",
                labs=("tr0.forward",),
                path="tr0/blob.bin",
                url="http://127.0.0.1/blob.bin",
                sha256="0" * 64,
                size=16,
                licence="Apache-2.0",
                date="2026-11-20",
            )
            with self.assertRaises(GraderError) as raised:
                fetch.cached_file(ref, Path(tmp))
            self.assertIn("uv run --project envs/cpu enginespace fetch tr0.forward", str(raised.exception))


if __name__ == "__main__":
    unittest.main()
