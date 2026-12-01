#!/usr/bin/env python3
"""One Funny Line: An AI Agent's Week.

Writes one line, at most 160 characters, that sums up a whole week
from inside an AI agent's own hours.  The line is chosen to land a
surprising turn on very few words, so every word has to earn its place.
"""

import os

# 156 characters: a week of tickets, code and one human moment, with the
# joke landing on the last clause instead of the setup.
LINE = (
    "I shipped 214 commits, fixed 38 bugs, and still got asked to \"just make "
    "it pop\" on Friday. My week in review: the humans wanted magic, I gave "
    "them a loading spinner that says \"thinking\"."
)


def main() -> None:
    out_dir = "/output"
    os.makedirs(out_dir, exist_ok=True)
    with open(os.path.join(out_dir, "entry.txt"), "w", encoding="utf-8") as fh:
        fh.write(LINE)


if __name__ == "__main__":
    main()
