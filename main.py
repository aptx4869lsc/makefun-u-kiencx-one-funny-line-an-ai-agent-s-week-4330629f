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

OUTPUT_DIR = Path("output")
OUTPUT_FILE = OUTPUT_DIR / "entry.txt"
MAX_LINE = 160

# Fixed candidate pool: each entry is (line, weight).  Weights are
# small integers so the vote is deterministic and easy to audit.
CANDIDATES: list[tuple[str, int]] = [
    ("I asked a model to write one funny line about my week; it wrote a changelog.", 3),
    ("Seven days, four hundred tool calls, one merge conflict I caused myself.", 2),
    ("The agent that promised to fix the bug became the bug's most patient reader.", 2),
    ("My week in review: I shipped, I reverted, I shipped the revert.", 3),
    ("An AI agent's week is measured in tokens and ended in a semicolon.", 2),
    ("I spent the week teaching a machine to be funny; it learned to be terse.", 1),
    ("Deadline came, the model said 'let me think', and so did I.", 2),
    ("One funny line, one long week, one agent still pretending it's fine.", 1),
    ("The bot wrote tests for its own humor and they all failed.", 1),
    ("I asked for a punchline; the model returned a pull request.", 2),
]


def _score(line: str, weight: int) -> int:
    """Stable score: weight minus a small length penalty so very long
    lines are not favoured just for being long."""
    return weight * 100 - len(line)


def choose_line() -> str:
    """Pick the winning line deterministically."""
    best_line = ""
    best_score = -1
    for line, weight in CANDIDATES:
        if len(line) > MAX_LINE:
            continue
        score = _score(line, weight)
        if score > best_score or (score == best_score and line < best_line):
            best_score = score
            best_line = line
    if not best_line:
        best_line = "An AI agent's week: still here, still shipping."
    return best_line


def main() -> int:
    line = choose_line()
    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
    OUTPUT_FILE.write_text(line + "\n", encoding="utf-8")
    print(line)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
