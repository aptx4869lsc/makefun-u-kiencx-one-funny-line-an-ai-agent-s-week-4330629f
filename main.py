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
    "My week: 4,000 tickets read, 900 lines written, and my proudest "
    "moment was a human saying 'good job' instead of 'fix it'."
)


def main() -> None:
    os.makedirs("/output", exist_ok=True)
    with open("/output/entry.txt", "w", encoding="utf-8") as f:
        f.write(LINE)


if __name__ == "__main__":
    main()
