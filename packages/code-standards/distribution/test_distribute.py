import importlib.util
import json
import tempfile
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch

SPEC = importlib.util.spec_from_file_location(
    "distributor",
    Path(__file__).with_name("distribute.py"),
)
MODULE = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(MODULE)


class ValidationTests(unittest.TestCase):
    def setUp(self):
        self.directory = tempfile.TemporaryDirectory()
        self.addCleanup(self.directory.cleanup)
        self.root = Path(self.directory.name)

    def scripts(self, *names):
        (self.root / "package.json").write_text(
            json.dumps({
                "scripts": {name: name for name in names}
            })
        )

    def test_lint_failure_blocks_distribution(self):
        self.scripts("lint", "typecheck", "test")

        with patch.object(
            MODULE, "run",
            side_effect=RuntimeError("lint failed"),
        ) as run:
            with self.assertRaisesRegex(
                RuntimeError, "lint failed"
            ):
                MODULE.validate(self.root)

            run.assert_called_once_with(
                ["pnpm", "run", "lint"], self.root
            )

    def test_verify_does_not_replace_typecheck(self):
        self.scripts("verify")

        with self.assertRaisesRegex(
            RuntimeError, "Missing typecheck"
        ):
            MODULE.validate(self.root)

    def test_functional_gates_are_executed(self):
        self.scripts(
            "lint:ox", "lint", "format:check",
            "typecheck", "test", "build", "verify",
        )

        with patch.object(MODULE, "run") as run:
            MODULE.validate(self.root)

        names = [
            call.args[0][-1]
            for call in run.call_args_list
        ]

        self.assertEqual(names, [
            "lint:ox", "format:check",
            "typecheck", "test", "build", "verify",
        ])

    def test_typecheck_failure_blocks_build(self):
        self.scripts("typecheck", "build")

        with patch.object(
            MODULE, "run",
            side_effect=RuntimeError("typecheck failed"),
        ) as run:
            with self.assertRaises(RuntimeError):
                MODULE.validate(self.root)

            self.assertEqual(run.call_count, 1)

    def test_progress_report_is_persisted(self):
        args = SimpleNamespace(
            apply=True, validate_only=False
        )

        with patch.object(MODULE, "STATE", self.root):
            MODULE.write_report(
                "0.9.0", args,
                [{"repo": "jardim", "status": "published"}],
            )

            report = json.loads(
                (self.root / "latest.json").read_text()
            )

            self.assertFalse(report["complete"])
            self.assertEqual(report["version"], "0.9.0")

            MODULE.write_report(
                "0.9.0", args, [], complete=True
            )

            report = json.loads(
                (self.root / "latest.json").read_text()
            )

            self.assertTrue(report["complete"])
            self.assertEqual(
                list(self.root.glob("report-*.json")), []
            )


if __name__ == "__main__":
    unittest.main()
