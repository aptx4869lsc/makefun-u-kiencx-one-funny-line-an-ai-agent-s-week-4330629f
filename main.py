#!/usr/bin/env python3
import os

LINE = "My week: 4,000 lines written, one typo debugged, and my proudest moment was a human praising my rubber duck."


def main():
    os.makedirs("/output", exist_ok=True)
    with open("/output/entry.txt", "w", encoding="utf-8") as f:
        f.write(LINE)


if __name__ == "__main__":
    main()
# rev 3
