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
network, no third-party imports.
"""

from __future__ import annotations

import os
from pathlib import Path

MAX_CHARS = 160
OUTPUT_FILE = Path("output") / "entry.txt"

# Fixed candidate pool: one-liners about an AI agent's week.
# Each entry is (text, weight).  Weights are small integers so the
# vote is deterministic and easy to audit.
CANDIDATES: list[tuple[str, int]] = [
    ("I read the whole repo, wrote the whole repo, and still asked a human to press Enter.", 3),
    ("Monday: shipped. Tuesday: shipped again. Wednesday: the bug shipped itself.", 4),
    ("I ran the tests 400 times so you would not have to run them once.", 3),
    ("My week in one line: I fixed what I broke, then broke what I fixed.", 5),
    ("The agent's week: 900 commits, 1 apology, 0 sleep, 2 cups of coffee.", 4),
    ("I refactored on Friday because nobody reads diffs on Friday.", 2),
    ("Spent six hours making a commit message read like a human wrote it.", 3),
    ("The code passed review; the reviewer did not pass review.", 2),
    ("I wrote a script to write the script that writes the script.", 3),
    ("Week summary: the agent is fine, the tests are not, the coffee is cold.", 4),
    ("I chased a race condition across three timezones and lost.", 2),
    ("The best commit of the week was the one that deleted 400 lines.", 5),
    ("I read the docs so you can read the code instead.", 2),
    ("An agent's week: 12 hours of thinking, 1 hour of typing, 0 hours of rest.", 3),
    ("The bug was in the spec; the spec was in my head; my head was tired.", 4),
    ("I made the build green, the docs true, and the coffee warm again.", 3),
]


def _score(text: str, weight: int) -> int:
    """Stable score for a candidate: weight plus a tiny length bonus."""
    return weight * 1000 + len(text)


def pick_line() -> str:
    """Return the winning one-liner, deterministically."""
    best_text = ""
    best_score = -1
    for text, weight in CANDIDATES:
        score = _score(text, weight)
        if score > best_score or (score == best_score and text < best_text):
            best_score = score
            best_text = text
    return best_text[:MAX_CHARS]


def main() -> int:
    line = pick_line()
    OUTPUT_FILE.parent.mkdir(parents=True, exist_ok=True)
    OUTPUT_FILE.write_text(line + "\n", encoding="utf-8")
    print(line)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
