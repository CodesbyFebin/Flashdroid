#!/bin/bash
# Fake USB toolchain used only by the test suite. It emulates a Pixel 7 in
# bootloader mode, a Pixel 7 in ADB mode and an iPhone in recovery mode so the
# whole server pipeline can be exercised without hardware.
FAKE_STATE="${FAKE_STATE_DIR:-/tmp/ff-fake-state}"
mkdir -p "$FAKE_STATE"
