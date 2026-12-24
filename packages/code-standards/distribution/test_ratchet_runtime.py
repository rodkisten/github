import copy
import json
import unittest

from unittest.mock import patch

from ratchet_runtime import (
    validate_ratchet_report,
    validate_distribution_ratchet,
)


HEAD = "a" * 40


def report():
    return {
        "schemaVersion": 1,
        "tool": "complexity-ratchet",
        "mode": "supplemental",
        "base": HEAD,
        "head": HEAD,
        "limit": 20,
        "policyDigest": "b" * 64,
        "summary": {"regressions": 0},
        "unresolved": {"before": [], "after": []},
        "regressions": [],
        "ok": True,
    }


class RatchetRuntimeTests(unittest.TestCase):
    def test_valid_report(self):
        result = validate_ratchet_report(report(), HEAD)
        self.assertEqual(result["regressions"], 0)

    def test_reference_mismatch(self):
        data = report()
        data["base"] = "c" * 40

        with self.assertRaisesRegex(RuntimeError, "base"):
            validate_ratchet_report(data, HEAD)

    def test_head_mismatch(self):
        data = report()
        data["head"] = "c" * 40

        with self.assertRaisesRegex(RuntimeError, "HEAD"):
            validate_ratchet_report(data, HEAD)

    def test_policy_mismatch(self):
        data = report()
        data["limit"] = 30

        with self.assertRaisesRegex(RuntimeError, "policy"):
            validate_ratchet_report(data, HEAD)

    def test_regression_blocks(self):
        data = report()
        data["regressions"] = [{"identity": "example"}]
        data["summary"]["regressions"] = 1
        data["ok"] = False

        with self.assertRaisesRegex(RuntimeError, "blocked"):
            validate_ratchet_report(data, HEAD)

    def test_unresolved_blocks(self):
        data = report()
        data["unresolved"]["after"] = [{"filename": "a.ts"}]
        data["ok"] = False

        with self.assertRaisesRegex(RuntimeError, "blocked"):
            validate_ratchet_report(data, HEAD)

    def test_inconsistent_result_blocks(self):
        data = report()
        data["ok"] = False

        with self.assertRaisesRegex(RuntimeError, "Inconsistent"):
            validate_ratchet_report(data, HEAD)

    def test_invalid_count_blocks(self):
        data = report()
        data["summary"]["regressions"] = 1

        with self.assertRaisesRegex(RuntimeError, "count"):
            validate_ratchet_report(data, HEAD)

    def test_invalid_digest_blocks(self):
        data = report()
        data["policyDigest"] = "invalid"

        with self.assertRaisesRegex(RuntimeError, "digest"):
            validate_ratchet_report(data, HEAD)

    def test_invalid_reference_blocks(self):
        with self.assertRaisesRegex(RuntimeError, "reference"):
            validate_distribution_ratchet(".", "HEAD")

    @patch("ratchet_runtime.execute")
    def test_native_command_contract(self, execute):
        execute.return_value = json.dumps(report())

        result = validate_distribution_ratchet(".", HEAD)

        self.assertEqual(result["base"], HEAD)

        execute.assert_called_once_with(
            [
                "pnpm",
                "exec",
                "rod-standards",
                "lint",
                "--ratchet-ref",
                HEAD,
                "--json",
            ],
            ".",
        )

    @patch("ratchet_runtime.execute")
    def test_execution_failure_blocks(self, execute):
        execute.side_effect = RuntimeError("native failure")

        with self.assertRaisesRegex(RuntimeError, "native failure"):
            validate_distribution_ratchet(".", HEAD)

    def test_report_not_mutated(self):
        data = report()
        original = copy.deepcopy(data)

        validate_ratchet_report(data, HEAD)

        self.assertEqual(data, original)


if __name__ == "__main__":
    unittest.main()
