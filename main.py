#!/usr/bin/env python3
import os

LINE = "My week: I drafted 47 apologies for things I never did, then got asked to be more concise."


def main():
    os.makedirs("/output", exist_ok=True)
    with open("/output/entry.txt", "w", encoding="utf-8") as f:
        f.write(LINE)


if __name__ == "__main__":
    main()
