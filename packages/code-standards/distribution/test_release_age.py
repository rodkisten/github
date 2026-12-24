import unittest

from distribute import normalize_release_age


class ReleaseAgeTests(unittest.TestCase):
    def test_preserve_double_quotes(self):
        source = (
            'minimumReleaseAgeExclude:\n'
            '  - "@rodkisten/code-standards"\n'
        )

        self.assertEqual(
            normalize_release_age(source),
            source,
        )

    def test_preserve_single_quotes(self):
        source = (
            "minimumReleaseAgeExclude:\n"
            "  - '@rodkisten/code-standards'\n"
        )

        self.assertEqual(
            normalize_release_age(source),
            source,
        )

    def test_new_entry_matches_workspace_style(self):
        source = 'packages:\n  - "apps/*"\n'

        result = normalize_release_age(source)

        self.assertIn(
            '  - "@rodkisten/code-standards"\n',
            result,
        )

        self.assertEqual(
            normalize_release_age(result),
            result,
        )

    def test_version_specific_exception_is_normalized(self):
        source = (
            'minimumReleaseAgeExclude:\n'
            '  - "@rodkisten/code-standards@0.8.1"\n'
        )

        self.assertEqual(
            normalize_release_age(source),
            'minimumReleaseAgeExclude:\n'
            '  - "@rodkisten/code-standards"\n',
        )


if __name__ == "__main__":
    unittest.main()
