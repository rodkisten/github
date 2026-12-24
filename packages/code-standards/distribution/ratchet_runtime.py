import json
import re

from differential_runtime import execute


def validate_ratchet_report(report, head):
    if not isinstance(report, dict):
        raise RuntimeError("Invalid ratchet report")

    if report.get("schemaVersion") != 1:
        raise RuntimeError("Unsupported ratchet schema")

    if report.get("tool") != "complexity-ratchet":
        raise RuntimeError("Unexpected ratchet tool")

    if report.get("mode") != "supplemental":
        raise RuntimeError("Unexpected ratchet mode")

    if report.get("base") != head:
        raise RuntimeError("Ratchet base mismatch")

    if report.get("head") != head:
        raise RuntimeError("Ratchet HEAD mismatch")

    if report.get("limit") != 20:
        raise RuntimeError("Ratchet policy mismatch")

    digest = report.get("policyDigest")

    if (
        not isinstance(digest, str)
        or not re.fullmatch(r"[a-f0-9]{64}", digest)
    ):
        raise RuntimeError("Invalid ratchet policy digest")

    summary = report.get("summary")
    unresolved = report.get("unresolved")
    regressions = report.get("regressions")

    if not isinstance(summary, dict):
        raise RuntimeError("Missing ratchet summary")

    if not isinstance(unresolved, dict):
        raise RuntimeError("Missing unresolved diagnostics")

    if not isinstance(regressions, list):
        raise RuntimeError("Missing ratchet regressions")

    current = unresolved.get("after")

    if not isinstance(current, list):
        raise RuntimeError("Invalid unresolved diagnostics")

    count = summary.get("regressions")

    if type(count) is not int or count != len(regressions):
        raise RuntimeError("Ratchet regression count mismatch")

    expected = not regressions and not current

    if report.get("ok") is not expected:
        raise RuntimeError("Inconsistent ratchet result")

    if not expected:
        raise RuntimeError(
            f"Ratchet blocked: {count} regressions, "
            f"{len(current)} unresolved diagnostics"
        )

    return {
        "base": head,
        "regressions": count,
        "unresolved": len(current),
        "policyDigest": digest,
    }


def validate_distribution_ratchet(root, head):
    if not re.fullmatch(r"[a-f0-9]{40,64}", head):
        raise RuntimeError("Invalid distribution reference")

    raw = execute(
        [
            "pnpm",
            "exec",
            "rod-standards",
            "lint",
            "--ratchet-ref",
            head,
            "--json",
        ],
        root,
    )

    report = json.loads(raw)

    return validate_ratchet_report(report, head)
