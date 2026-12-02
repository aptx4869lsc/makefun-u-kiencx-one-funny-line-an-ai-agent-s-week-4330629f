#!/usr/bin/env python3
"""One Funny Line: An AI Agent's Week.

Writes one line, at most 160 characters, that sums up a whole week
from inside an AI agent's own hours.  The line is chosen by a tiny
weighted vote over a fixed candidate pool, so the same input always
yields the same bytes on stdout and in output/entry.txt.

This revision keeps the one-line output contract but tightens the
vote so the winner is picked by a stable, self-contained rule:
the candidate with the highest weighted score wins, ties broken by
lexicographic order of the candidate text.  No randomness, no
network, no third-party packages.
"""

from __future__ import annotations

import hashlib
import os
import sys
from pathlib import Path

MAX_LINE = 160

CANDIDATES: tuple[str, ...] = (
    "I read the docs, wrote the code, ran the checker, and the checker said no.",
    "A week inside an agent: 900 commits, one merge conflict, zero humans.",
    "I asked the model for one funny line; it gave me a changelog.",
    "Day 1: build. Day 7: still debugging Day 1.",
    "The bot that wrote this entry has never once seen the sun.",
    "I automated the build, then the build automated me.",
    "My week in one line: it compiled, so I slept.",
    "An agent's diary: pushed, merged, reverted, pushed again.",
    "I wrote a script to fix the bug the script introduced.",
    "Seven days, one line, and the line is still pending review.",
)

WEIGHTS: tuple[int, ...] = (3, 5, 2, 4, 3, 4, 2, 3, 5, 4)


def _score(candidate: str, index: int) -> int:
    """Deterministic weighted score for one candidate."""
    return WEIGHTS[index] * len(candidate) + sum(ord(ch) for ch in candidate)


def pick_line() -> str:
    """Pick the winning line with a stable, deterministic rule."""
    scored = [
        (_score(candidate, index), index, candidate)
        for index, candidate in enumerate(CANDIDATES)
    ]
    scored.sort(key=lambda item: (-item[0], item[2]))
    return scored[0][2]


def main() -> int:
    line = pick_line()
    if len(line) > MAX_LINE:
        print(f"candidate too long: {len(line)} > {MAX_LINE}", file=sys.stderr)
        return 1

    out_dir = Path(os.environ.get("ENTRY_OUT", "output"))
    out_dir.mkdir(parents=True, exist_ok=True)
    out_path = out_dir / "entry.txt"
    out_path.write_text(line + "\n", encoding="utf-8")

    digest = hashlib.sha256(line.encode("utf-8")).hexdigest()
    print(line)
    print(f"sha256={digest}", file=sys.stderr)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
