import unittest

from differential import compare_reports


def diagnostic(
    filename="src/example.ts",
    code="typescript(no-explicit-any)",
    offset=10,
):
    return {
        "filename": filename,
        "code": code,
        "message": "Unexpected any",
        "severity": "error",
        "labels": [
            {
                "span": {
                    "offset": offset,
                    "length": 3,
                },
            },
        ],
    }


def report(*diagnostics):
    return {
        "schemaVersion": 1,
        "tool": "oxlint",
        "diagnostics": list(diagnostics),
        "warnings": [],
        "summary": {
            "errors": len(diagnostics),
            "warnings": 0,
            "total": len(diagnostics),
        },
    }


class DifferentialTests(unittest.TestCase):
    def test_existing_debt_is_not_regression(self):
        item = diagnostic()

        result = compare_reports(
            report(item),
            report(item),
        )

        self.assertTrue(result["ok"])
        self.assertEqual(result["known"], 1)

    def test_new_error_is_blocking(self):
        result = compare_reports(
            report(),
            report(diagnostic()),
        )

        self.assertFalse(result["ok"])
        self.assertEqual(len(result["introduced"]), 1)

    def test_multiplicity_is_preserved(self):
        item = diagnostic()

        result = compare_reports(
            report(item),
            report(item, item),
        )

        self.assertFalse(result["ok"])
        self.assertEqual(len(result["introduced"]), 1)

    def test_resolved_debt_is_reported(self):
        result = compare_reports(
            report(diagnostic()),
            report(),
        )

        self.assertTrue(result["ok"])
        self.assertEqual(result["resolved"], 1)

    def test_same_count_different_location_blocks(self):
        result = compare_reports(
            report(diagnostic(offset=10)),
            report(diagnostic(offset=50)),
        )

        self.assertFalse(result["ok"])

    def test_filtered_report_is_rejected(self):
        filtered = report()

        filtered["summary"]["errors"] = 2

        with self.assertRaises(ValueError):
            compare_reports(filtered, report())

    def test_invalid_tool_is_rejected(self):
        invalid = report()
        invalid["tool"] = "unknown"

        with self.assertRaises(ValueError):
            compare_reports(invalid, report())


if __name__ == "__main__":
    unittest.main()
