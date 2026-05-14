from __future__ import annotations

import argparse
import sys
import urllib.error
import urllib.request
from dataclasses import dataclass
from urllib.parse import urljoin


DEFAULT_COOKIE_SIZE = 32 * 1024


@dataclass(frozen=True)
class ProbeResult:
    url: str
    status: int
    reason: str


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description="Verify nginx accepts legacy large oauth2-proxy cookie headers."
    )
    parser.add_argument(
        "--ui-origin",
        required=True,
        help="UI origin to probe, for example https://example.com.",
    )
    parser.add_argument(
        "--path",
        default="/ui-config.js",
        help="Path to request with a synthetic large edge-session cookie.",
    )
    parser.add_argument(
        "--cookie-size",
        type=int,
        default=DEFAULT_COOKIE_SIZE,
        help="Synthetic cookie value size in bytes.",
    )
    parser.add_argument(
        "--timeout-seconds",
        type=float,
        default=20.0,
        help="HTTP request timeout.",
    )
    return parser


def probe_large_cookie(
    ui_origin: str,
    path: str,
    cookie_size: int,
    timeout_seconds: float,
) -> ProbeResult:
    if cookie_size <= 0:
        raise ValueError("--cookie-size must be positive.")

    url = urljoin(ui_origin.rstrip("/") + "/", path.lstrip("/"))
    cookie = "__Host-aa_edge_session=" + ("x" * cookie_size)
    request = urllib.request.Request(
        url,
        headers={
            "Cookie": cookie,
            "User-Agent": "asset-allocation-ui-large-cookie-probe/1.0",
        },
        method="GET",
    )

    try:
        with urllib.request.urlopen(request, timeout=timeout_seconds) as response:
            return ProbeResult(
                url=url,
                status=response.status,
                reason=response.reason,
            )
    except urllib.error.HTTPError as exc:
        return ProbeResult(url=url, status=exc.code, reason=exc.reason)


def main(argv: list[str] | None = None) -> int:
    args = build_parser().parse_args(argv)

    try:
        result = probe_large_cookie(
            args.ui_origin,
            args.path,
            args.cookie_size,
            args.timeout_seconds,
        )
    except Exception as exc:
        print(f"Large cookie probe failed before HTTP response: {exc}", file=sys.stderr)
        return 1

    if result.status in {400, 431}:
        print(
            f"Large cookie probe failed: {result.url} returned "
            f"{result.status} {result.reason}",
            file=sys.stderr,
        )
        return 1
    if result.status >= 500:
        print(
            f"Large cookie probe failed: {result.url} returned "
            f"{result.status} {result.reason}",
            file=sys.stderr,
        )
        return 1

    print(
        f"Large cookie probe passed: {result.url} returned "
        f"{result.status} {result.reason}"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
