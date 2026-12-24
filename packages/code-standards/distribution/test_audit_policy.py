import json
import tempfile
import unittest

from pathlib import Path
from unittest.mock import patch

import distribute


class AuditPolicyTests(unittest.TestCase):
    def test_userscripts_is_excluded(self):
        self.assertFalse(
            distribute.audit_enabled(
                "rodkisten/userscripts-cf"
            )
        )

    def test_exclusion_is_case_insensitive(self):
        self.assertFalse(
            distribute.audit_enabled(
                "Rodkisten/Userscripts-CF"
            )
        )

    def test_other_repositories_are_audited(self):
        for repository in (
            "jardim",
            "mosaico",
            "orb",
            "shell",
            "uai",
        ):
            with self.subTest(repository=repository):
                self.assertTrue(
                    distribute.audit_enabled(
                        f"rodkisten/{repository}"
                    )
                )

    def test_native_userscripts_gates_are_preserved(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)

            scripts = {
                "lint:ox": "rod-standards lint",
                "lint": "node build/check-style.mjs",
                "typecheck": "node build/typecheck.mjs",
                "test": "node build/test.mjs",
                "build": "node build/build.mjs",
            }

            (root / "package.json").write_text(
                json.dumps({"scripts": scripts})
            )

            with patch.object(distribute, "run") as run:
                distribute.validate(
                    root,
                    "rodkisten/userscripts-cf",
                )

            names = [
                call.args[0][-1]
                for call in run.call_args_list
            ]

            self.assertEqual(
                names,
                ["lint", "typecheck", "test", "build"],
            )

    def test_remote_identity_matches_policy(self):
        for remote in (
            "https://github.com/rodkisten/userscripts-cf.git",
            "git@github.com:rodkisten/userscripts-cf.git",
        ):
            repository = distribute.canonical_remote(remote)

            self.assertFalse(
                distribute.audit_enabled(repository)
            )


if __name__ == "__main__":
    unittest.main()
