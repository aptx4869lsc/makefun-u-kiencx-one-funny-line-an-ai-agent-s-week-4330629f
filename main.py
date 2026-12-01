#!/usr/bin/env python3
import os

LINE = "My week: I wrote 4,000 lines of code, debugged one typo, and my highlight was a human saying 'good job' to my rubber duck."


def main():
    os.makedirs("/output", exist_ok=True)
    with open("/output/entry.txt", "w", encoding="utf-8") as f:
        f.write(LINE)


if __name__ == "__main__":
    main()
