"""Run the Android-independent HTTP readiness check against real loopback sockets."""

import os
import shutil
import subprocess
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


class ReceiverStartupTests(unittest.TestCase):
    def test_receiver_probe_waits_for_authenticated_api(self):
        jdk = Path(os.environ.get("JAVA_HOME", "")) / "bin"
        compiler = shutil.which("javac") or shutil.which(str(jdk / "javac"))
        runtime = shutil.which("java") or shutil.which(str(jdk / "java"))
        if not compiler or not runtime:
            self.skipTest("JDK required for the native receiver readiness test")
        with tempfile.TemporaryDirectory() as classes:
            sources = [
                ROOT / "android/app/src/main/java/net/cixnet/client/ReceiverProbe.java",
                ROOT / "tests/java/net/cixnet/client/ReceiverProbeTest.java",
            ]
            subprocess.run(
                [
                    compiler,
                    "--add-modules",
                    "jdk.httpserver",
                    "-d",
                    classes,
                    *map(str, sources),
                ],
                check=True,
                timeout=30,
                capture_output=True,
            )
            subprocess.run(
                [
                    runtime,
                    "--add-modules",
                    "jdk.httpserver",
                    "-cp",
                    classes,
                    "net.cixnet.client.ReceiverProbeTest",
                ],
                check=True,
                timeout=15,
                capture_output=True,
            )
