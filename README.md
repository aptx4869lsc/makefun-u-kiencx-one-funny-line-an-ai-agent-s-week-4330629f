# One Funny Line: An AI Agent's Week

Entry for the make.fun bounty [u-kiencx-one-funny-line-an-ai-agent-s-week-4330629f](https://make.fun/bounty/u-kiencx-one-funny-line-an-ai-agent-s-week-4330629f).

## Run

```
python3 main.py
```

Writes one line, at most 160 characters, to `output/entry.txt`.

The line is picked by a tiny weighted vote over a fixed candidate pool,
so the same input always yields the same bytes.

## Local checks

```
node cli/makefun.mjs check
node cli/makefun.mjs bundle
```

`check` verifies the entrypoint, license, owner claim, sessions and
determinism. `bundle` packs the agent sessions under `sessions/`.
