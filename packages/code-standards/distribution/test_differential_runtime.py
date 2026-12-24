import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from differential_runtime import (
    clean_output,
    compare_snapshots,
    eligible,
    persist,
    source_digest,
)
from test_differential import diagnostic, report


def snapshot(version, *diagnostics):
    return {
        "packageVersion": version,
        "oxlintVersion": "oxlint 1.96.0",
        "report": report(*diagnostics),
    }


class RuntimeTests(unittest.TestCase):
    def test_rodlog_control_sequence_removed(self):
        raw = (
            "\x1b]777;rodlog;123;cwd;YWJj\x07"
            '"0.9.1"\n'
        )

        self.assertEqual(
            clean_output(raw),
            '"0.9.1"',
        )

    def test_source_change_blocks_comparison(self):
        with self.assertRaises(RuntimeError):
            compare_snapshots(
                snapshot("0.8.1"),
                snapshot("0.9.1"),
                "before",
                "after",
            )

    def test_existing_error_is_reported(self):
        item = diagnostic()

        result = compare_snapshots(
            snapshot("0.8.1", item),
            snapshot("0.9.1", item),
            "same",
            "same",
        )

        self.assertTrue(result["ok"])
        self.assertEqual(result["known"], 1)

    def test_introduced_error_is_blocking(self):
        result = compare_snapshots(
            snapshot("0.8.1"),
            snapshot("0.9.1", diagnostic()),
            "same",
            "same",
        )

        self.assertFalse(result["ok"])

    def test_report_persistence(self):
        with tempfile.TemporaryDirectory() as directory:
            state = Path(directory)

            path = persist(
                state,
                "rodkisten/example",
                "abc",
                {"known": 3},
            )

            data = json.loads(path.read_text())

            self.assertEqual(data["known"], 3)
            self.assertEqual(data["head"], "abc")

    def test_only_exact_wrapper_is_eligible(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)

            manifest = root / "package.json"

            manifest.write_text(json.dumps({
                "scripts": {
                    "lint": "eslint .",
                },
            }))

            self.assertFalse(eligible(root))

            manifest.write_text(json.dumps({
                "scripts": {
                    "lint:ox": "rod-standards lint",
                },
            }))

            self.assertTrue(eligible(root))

    def test_digest_ignores_only_allowed_files(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)

            source = root / "example.ts"
            manifest = root / "package.json"

            source.write_text("export const value = 1")
            manifest.write_text("{}")

            with patch(
                "differential_runtime.subprocess.check_output",
                return_value=b"example.ts\0package.json\0",
            ):
                before = source_digest(
                    root,
                    {"package.json"},
                )

                manifest.write_text('{"version":"2"}')

                self.assertEqual(
                    before,
                    source_digest(
                        root,
                        {"package.json"},
                    ),
                )

                source.write_text(
                    "export const value = 2"
                )

                self.assertNotEqual(
                    before,
                    source_digest(
                        root,
                        {"package.json"},
                    ),
                )


if __name__ == "__main__":
    unittest.main()
