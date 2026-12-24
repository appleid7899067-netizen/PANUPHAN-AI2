#!/usr/bin/env python3
"""Check that a built APK can actually start: signed, arm64 code, JS bundle, Python runtime.

Run after assembleRelease; exits non-zero with the first thing that would crash on a phone.
Usage: verify-apk.py app/build/outputs/apk/release/app-release.apk
"""

import subprocess
import sys
import zipfile

EXPECTED_PACKAGE = "ai.panuphan.app"
REQUIRED_LIBS = [
    "libpython3.13.so",
    "libchaquopy_java.so",
    "libreactnative.so",
    "libhermesvm.so",
    "libappmodules.so",
]
HERMES_MAGIC = bytes.fromhex("c61fbc03")


def apk_tool(name: str) -> str:
    sdk = subprocess.run(
        ["bash", "-lc", "echo ${ANDROID_HOME:-${ANDROID_SDK_ROOT:-$ANDROID_HOME}}"],
        capture_output=True, text=True,
    ).stdout.strip()
    build_tools = subprocess.run(
        ["bash", "-lc", f"ls -d {sdk}/build-tools/* 2>/dev/null | sort -V | tail -1"],
        capture_output=True, text=True,
    ).stdout.strip()
    if not build_tools:
        return ""
    return f"{build_tools}/{name}"


def main(path: str) -> int:
    problems = []
    with zipfile.ZipFile(path) as apk:
        names = set(apk.namelist())

        if "assets/index.android.bundle" not in names:
            problems.append(
                "assets/index.android.bundle is missing — this is a debug-style build, "
                "the app starts without JS and dies on launch"
            )
        else:
            head = apk.read("assets/index.android.bundle")[:4]
            if head != HERMES_MAGIC:
                problems.append(f"JS bundle is not Hermes bytecode (starts with {head.hex()})")

        if "assets/cow-kernel/app.py" not in names:
            problems.append("assets/cow-kernel/app.py is missing — the Python kernel would not start")

        abis = {n.split("/")[1] for n in names if n.startswith("lib/")}
        if abis != {"arm64-v8a"}:
            problems.append(f"expected only arm64-v8a code, found {sorted(abis)}")

        for lib in REQUIRED_LIBS:
            if f"lib/arm64-v8a/{lib}" not in names:
                problems.append(f"lib/arm64-v8a/{lib} is missing")

        skills = sum(1 for n in names if n.startswith("assets/cow-kernel/skills/"))
        if skills < 100:
            problems.append(f"only {skills} skill files bundled — the kernel assets look incomplete")

    badging = subprocess.run(
        [apk_tool("aapt2"), "dump", "badging", path], capture_output=True, text=True
    ).stdout
    if f"package: name='{EXPECTED_PACKAGE}'" not in badging:
        problems.append(f"package name is not {EXPECTED_PACKAGE}")
    if "launchable-activity" not in badging:
        problems.append("no launchable activity declared")

    signer = subprocess.run(
        [apk_tool("apksigner"), "verify", "--print-certs", path], capture_output=True, text=True
    )
    if signer.returncode != 0:
        problems.append(f"signature check failed: {signer.stderr.strip()[:200]}")

    if problems:
        print("FAILED:")
        for p in problems:
            print(f"  - {p}")
        return 1
    print(f"OK: {path} is signed, arm64-only, and carries the JS bundle, kernel and {skills} skill files")
    return 0


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    sys.exit(main(sys.argv[1]))
