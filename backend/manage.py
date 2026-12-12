#!/usr/bin/env python
from argparse import ArgumentParser
import os
import sys

from django.core.management import execute_from_command_line


def main():
    if sys.argv[1:2] == ["test"]:
        test_settings = "config.settings.test"
        parser = ArgumentParser(add_help=False)
        parser.add_argument("--settings", action="append", default=[])
        parser.add_argument("--pythonpath")
        parser.add_argument("--testrunner")
        options, _ = parser.parse_known_args(sys.argv[2:])
        environment_settings = os.environ.get("DJANGO_SETTINGS_MODULE", test_settings)

        if environment_settings != test_settings or any(
            module != test_settings for module in options.settings
        ):
            raise SystemExit("Tests require config.settings.test (in-memory SQLite).")
        if options.testrunner is not None:
            raise SystemExit("Tests must use the configured in-memory SQLite runner.")

        os.environ.setdefault("DJANGO_SETTINGS_MODULE", test_settings)
    else:
        os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings.local")

    execute_from_command_line(sys.argv)


if __name__ == "__main__":
    main()
