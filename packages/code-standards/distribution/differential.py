"""Compare full lint reports without modifying project baselines."""

from collections import Counter
from pathlib import PurePosixPath


def diagnostic_key(diagnostic):
    filename = diagnostic.get("filename")
    code = diagnostic.get("code")
    message = diagnostic.get("message")
    severity = diagnostic.get("severity")

    if not all(
        isinstance(value, str) and value
        for value in (filename, code, message)
    ):
        raise ValueError("Invalid diagnostic identity")

    if severity not in ("error", "warning"):
        raise ValueError("Invalid diagnostic severity")

    path = PurePosixPath(filename.replace("\\", "/"))

    if path.is_absolute() or ".." in path.parts:
        raise ValueError("Expected repository-relative diagnostic path")

    labels = diagnostic.get("labels")

    if not isinstance(labels, list) or not labels:
        raise ValueError("Missing diagnostic source location")

    locations = []

    for label in labels:
        span = label.get("span", {})
        offset = span.get("offset")
        length = span.get("length")

        if not isinstance(offset, int) or not isinstance(length, int):
            raise ValueError("Invalid diagnostic source location")

        locations.append((offset, length))

    return (
        str(path),
        code,
        message,
        tuple(locations),
    )


def validate_report(report):
    if report.get("schemaVersion") != 1:
        raise ValueError("Unsupported lint report schema")

    if report.get("tool") != "oxlint":
        raise ValueError("Unsupported lint tool")

    diagnostics = report.get("diagnostics")
    warnings = report.get("warnings")
    summary = report.get("summary")

    if not isinstance(diagnostics, list):
        raise ValueError("Missing diagnostics")

    if not isinstance(warnings, list):
        raise ValueError("Missing warnings")

    if not isinstance(summary, dict):
        raise ValueError("Missing summary")

    if summary.get("errors") != len(diagnostics):
        raise ValueError("Expected full report, not baseline-filtered report")

    if summary.get("warnings") != len(warnings):
        raise ValueError("Incomplete warnings")

    if summary.get("total") != len(diagnostics) + len(warnings):
        raise ValueError("Incomplete report")

    for diagnostic in diagnostics:
        if diagnostic.get("severity") != "error":
            raise ValueError("Invalid error diagnostic")

        diagnostic_key(diagnostic)

    return diagnostics


def compare_reports(before, after):
    old = validate_report(before)
    new = validate_report(after)

    remaining = Counter(
        diagnostic_key(item)
        for item in old
    )

    introduced = []
    known = []

    for diagnostic in new:
        key = diagnostic_key(diagnostic)

        if remaining[key]:
            remaining[key] -= 1
            known.append(diagnostic)
        else:
            introduced.append(diagnostic)

    return {
        "ok": not introduced,
        "before": len(old),
        "after": len(new),
        "known": len(known),
        "resolved": sum(remaining.values()),
        "introduced": introduced,
    }
