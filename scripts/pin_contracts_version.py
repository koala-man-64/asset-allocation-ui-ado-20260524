from __future__ import annotations

import argparse
import json
from pathlib import Path


DEPENDENCY_NAME = "@asset-allocation/contracts"


def pin_contracts_version(package_json_path: Path, version: str) -> None:
    version = version.strip()
    if not version:
        raise SystemExit("contracts version is required")
    if not package_json_path.is_file():
        raise SystemExit(f"{package_json_path} does not exist")

    package_json = json.loads(package_json_path.read_text(encoding="utf-8"))
    dependencies = package_json.get("dependencies")
    if not isinstance(dependencies, dict):
        raise SystemExit(f"{package_json_path} must contain a dependencies object")
    if DEPENDENCY_NAME not in dependencies:
        raise SystemExit(f"{package_json_path} does not declare {DEPENDENCY_NAME}")

    dependencies[DEPENDENCY_NAME] = version
    package_json_path.write_text(
        json.dumps(package_json, indent=2) + "\n",
        encoding="utf-8",
    )


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Pin the UI package.json to a released contracts version."
    )
    parser.add_argument(
        "--package-json",
        type=Path,
        default=Path("package.json"),
        help="Path to the UI package.json file.",
    )
    parser.add_argument(
        "--version",
        required=True,
        help="Released @asset-allocation/contracts version.",
    )
    args = parser.parse_args()

    pin_contracts_version(args.package_json, args.version)


if __name__ == "__main__":
    main()
