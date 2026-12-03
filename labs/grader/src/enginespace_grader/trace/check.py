"""`enginespace trace check <file>` (W2b-T38): check a `trace@1` file on the pod before bringing it home.

    enginespace trace check rank0.trace.json [--forbid WORD]... [--json]

Reads one `.trace.json` (or `.trace.json.gz`), validates it against `trace@1`, reports the meta fields rule T1 requires (engine, version, GPU, capture time),
counts the step windows found, sweeps the document for anything personal (host name, user name, path, UUID, IP or MAC address, plus any `--forbid` names),
and prints the file's SHA-256. Nothing is modified and nothing leaves the machine.

Exit status: 0 valid trace with T1 metadata, step windows and no leak; 1 a check failed (missing meta, no spans/windows, or a leak); 2 usage error or unreadable file.
"""

from __future__ import annotations

import argparse
import gzip
import hashlib
import json
import sys
from collections.abc import Sequence
from dataclasses import dataclass
from pathlib import Path
from typing import Any

from ..redact import Sensitive, find_leaks
from .model import STEP_MARK, TraceFormatError, decode_trace

__all__ = ["T1_META_FIELDS", "CheckReport", "check_trace_file", "main"]

#: Meta fields required by rule T1 (packages/verify/trace.ts).
T1_META_FIELDS = ("engine", "version", "gpu", "capturedAt")

EXIT_OK, EXIT_FAILED, EXIT_USAGE = 0, 1, 2


@dataclass(frozen=True)
class CheckReport:
    """What `enginespace trace check` found for one file."""

    sha256: str
    bytes_size: int
    source: str
    synthetic: bool
    meta: dict[str, Any]
    missing_meta: tuple[str, ...]
    tracks: int
    spans: int
    flows: int
    step_marks: int
    step_windows: int
    window_min_ns: int | None
    window_max_ns: int | None
    leaks: tuple[str, ...]
    problems: tuple[str, ...]

    @property
    def ok(self) -> bool:
        return not self.missing_meta and self.spans > 0 and self.step_windows > 0 and not self.leaks and not self.problems

    def as_object(self) -> dict[str, Any]:
        return {
            "ok": self.ok,
            "sha256": self.sha256,
            "bytes": self.bytes_size,
            "source": self.source,
            "synthetic": self.synthetic,
            "meta": self.meta,
            "missingMeta": list(self.missing_meta),
            "tracks": self.tracks,
            "spans": self.spans,
            "flows": self.flows,
            "stepMarks": self.step_marks,
            "stepWindows": self.step_windows,
            "windowMinNs": self.window_min_ns,
            "windowMaxNs": self.window_max_ns,
            "leaks": list(self.leaks),
            "problems": list(self.problems),
        }


def _read_trace_bytes(path: Path) -> tuple[bytes, str]:
    raw = path.read_bytes()
    payload = gzip.decompress(raw) if raw[:2] == b"\x1f\x8b" else raw
    return raw, payload.decode("utf-8")


def _step_windows(document: dict[str, Any]) -> tuple[int, list[int]]:
    strings: list[str] = document["strings"]
    times = sorted(mark["tNs"] for mark in document["marks"] if strings[mark["name"]] == STEP_MARK)
    durations = [times[i + 1] - times[i] for i in range(len(times) - 1) if times[i + 1] > times[i]]
    return len(times), durations


def check_trace_file(path: Path, *, forbid: Sequence[str] = (), sensitive: Sensitive | None = None) -> CheckReport:
    """Checks `path` and returns a `CheckReport`. Raises `OSError`, `gzip.BadGzipFile`, `UnicodeDecodeError`, or `TraceFormatError` if unreadable/invalid."""
    raw, text = _read_trace_bytes(path)
    document = decode_trace(text)
    meta = document["meta"]
    missing = tuple(field for field in T1_META_FIELDS if not meta.get(field))
    step_marks, durations = _step_windows(document)
    known = Sensitive.from_machine(extra=forbid) if sensitive is None else sensitive
    leaks = tuple(find_leaks(document, known, ips=True, skip=("schema", "kind", "source", "version")))
    spans = len(document["spans"]["track"])
    problems: list[str] = []
    if spans == 0:
        problems.append("the trace has no spans")
    if len(durations) == 0:
        problems.append("the trace has no step window (needs at least two marks named step with increasing times)")
    if missing:
        problems.append(f"rule T1 metadata missing: {', '.join(missing)}")
    if leaks:
        problems.append(f"{len(leaks)} privacy leak(s) found (pointers listed; text withheld)")
    return CheckReport(
        sha256=hashlib.sha256(raw).hexdigest(),
        bytes_size=len(raw),
        source=str(meta.get("source", "")),
        synthetic=bool(meta.get("synthetic", False)),
        meta={field: meta.get(field) for field in (*T1_META_FIELDS, "sha256") if field in meta},
        missing_meta=missing,
        tracks=len(document["tracks"]),
        spans=spans,
        flows=len(document["flows"]),
        step_marks=step_marks,
        step_windows=len(durations),
        window_min_ns=min(durations) if durations else None,
        window_max_ns=max(durations) if durations else None,
        leaks=leaks,
        problems=tuple(problems),
    )


def _parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        prog="enginespace trace check",
        description="Check an exported trace@1 file before bringing it home: schema, rule T1 metadata, step windows, privacy sweep and SHA-256. "
        "Exit status: 0 passed, 1 a check failed, 2 usage error or unreadable file.",
    )
    parser.add_argument("file", metavar="FILE", help="a trace@1 file (.trace.json or .trace.json.gz)")
    parser.add_argument("--forbid", action="append", default=[], metavar="WORD", help="extra name (such as a pod hostname or user) to refuse if found in the trace")
    parser.add_argument("--json", action="store_true", help="print the report as JSON")
    return parser


def main(argv: Sequence[str]) -> int:
    args = _parser().parse_args(list(argv))
    path = Path(args.file)
    if not path.is_file():
        sys.stderr.write(f"enginespace trace check: {path.name}: no such file\n")
        return EXIT_USAGE
    try:
        report = check_trace_file(path, forbid=args.forbid)
    except (OSError, gzip.BadGzipFile, UnicodeDecodeError, TraceFormatError) as error:
        sys.stderr.write(f"enginespace trace check: {path.name}: {error}\n")
        return EXIT_USAGE

    if args.json:
        sys.stdout.write(json.dumps(report.as_object(), indent=2) + "\n")
        return EXIT_OK if report.ok else EXIT_FAILED

    from ..fetch import shown

    sys.stdout.write(f"trace {shown(path)} ({report.bytes_size:,} bytes)\n")
    sys.stdout.write(f"  sha256 {report.sha256}\n")
    sys.stdout.write(
        f"  meta: engine={report.meta.get('engine') or '<missing>'} "
        f"version={report.meta.get('version') or '<missing>'} "
        f"gpu={report.meta.get('gpu') or '<missing>'} "
        f"capturedAt={report.meta.get('capturedAt') or '<missing>'} "
        f"source={report.source}{' (synthetic)' if report.synthetic else ''}\n"
    )
    window_span = "" if report.window_min_ns is None else f" ({report.window_min_ns:,} to {report.window_max_ns:,} ns)"
    sys.stdout.write(
        f"  shape: {report.spans:,} spans on {report.tracks} tracks, {report.flows:,} flows, "
        f"{report.step_marks} step marks ({report.step_windows} step windows{window_span})\n"
    )
    if report.leaks:
        sys.stdout.write(f"  leaks: {len(report.leaks)} finding(s) (values withheld):\n")
        for pointer in report.leaks[:10]:
            sys.stdout.write(f"    {pointer}\n")
        if len(report.leaks) > 10:
            sys.stdout.write(f"    and {len(report.leaks) - 10} more\n")
    else:
        sys.stdout.write("  leaks: none found\n")
    if report.ok:
        sys.stdout.write("OK trace check passed\n")
        return EXIT_OK
    for problem in report.problems:
        sys.stderr.write(f"FAIL {problem}\n")
    return EXIT_FAILED
