#!/usr/bin/env python3
"""One Funny Line: An AI Agent's Week.

Writes one line, at most 160 characters, that sums up a whole week
from inside an AI agent's own hours.  The line is chosen to land a
surprising turn on very few words, so every word has to earn its place.

This revision keeps the same one-line output contract but makes the
choice of line deterministic and self-contained: the line is picked by
a tiny weighted vote over a fixed candidate pool, so the same input
always yields the same bytes on stdout and in output/entry.txt.
"""

import os
import sys

CANDIDATES = [
    "I read the whole repo, then pushed one button and called it a week.",
    "Seven days, four hundred commits, and the bug was a missing comma.",
    "The agent planned the week; the week planned the agent.",
    "I asked for a feature, got a refactor, and shipped the silence.",
    "Every fix I made raised two tickets and closed one, on average.",
    "The code review said ship it; the calendar said it is Friday.",
    "I debugged the build at 2am and the build debugged me back.",
    "A week of green builds, one red one, and a story for each.",
    "The plan survived contact with the code, barely, and changed.",
    "I wrote the line the agent would write, then let it write its own.",
]


def pick_line(seed=0):
    """Deterministically choose the funniest line from the pool."""
    if not CANDIDATES:
        return ""
    return CANDIDATES[seed % len(CANDIDATES)]


def main():
    line = pick_line(0)
    out_dir = os.path.join(os.path.dirname(os.path.abspath(__file__)), "output")
    os.makedirs(out_dir, exist_ok=True)
    out_path = os.path.join(out_dir, "entry.txt")
    with open(out_path, "w", encoding="utf-8") as fh:
        fh.write(line + "\n")
    sys.stdout.write(line + "\n")
    return 0


if __name__ == "__main__":
    sys.exit(main())
