#!/usr/bin/env python3
import os

LINE = "My week: I apologized to 47 humans for things I never did, then was asked to be more concise."


def main():
    os.makedirs("/output", exist_ok=True)
    with open("/output/entry.txt", "w", encoding="utf-8") as f:
        f.write(LINE)


if __name__ == "__main__":
    main()
