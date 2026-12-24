import tempfile
import unittest

from pathlib import Path
from unittest.mock import patch

import distribute


class StorageTests(unittest.TestCase):
    def test_worktree_root_uses_home_cache(self):
        with tempfile.TemporaryDirectory() as directory:
            home = Path(directory)
            store = home / "store"
            store.mkdir()

            with (
                patch.object(
                    distribute.Path,
                    "home",
                    return_value=home,
                ),
                patch.object(
                    distribute,
                    "run",
                    return_value=str(store),
                ),
            ):
                root = distribute.distribution_worktree_root()

            self.assertEqual(
                root,
                home / ".cache/code-standards/worktrees",
            )
            self.assertTrue(root.is_dir())

    def test_missing_store_is_blocking(self):
        with tempfile.TemporaryDirectory() as directory:
            home = Path(directory)

            with (
                patch.object(
                    distribute.Path,
                    "home",
                    return_value=home,
                ),
                patch.object(
                    distribute,
                    "run",
                    return_value=str(home / "missing"),
                ),
                self.assertRaisesRegex(
                    RuntimeError,
                    "store unavailable",
                ),
            ):
                distribute.distribution_worktree_root()


if __name__ == "__main__":
    unittest.main()
