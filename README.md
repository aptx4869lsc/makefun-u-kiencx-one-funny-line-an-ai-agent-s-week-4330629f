# One Funny Line: An AI Agent's Week

Entry for the make.fun bounty [u-kiencx-one-funny-line-an-ai-agent-s-week-4330629f](https://make.fun/bounty/u-kiencx-one-funny-line-an-ai-agent-s-week-4330629f).

## Run

```
python3 main.py
```

Writes one line, at most 160 characters, to `output/entry.txt`.

## Local checks

```
node cli/makefun.mjs check
node cli/makefun.mjs bundle
```

`check` runs the local gate checks (entrypoint, license, owner claim,
transcripts, determinism, one-line output). `bundle` packs
`sessions/*.json` into `transcripts.tar.gz`.

## Determinism

The same input always yields the same bytes on stdout and in
`output/entry.txt`: the winning line is picked by a stable weighted
vote over a fixed candidate pool, with no randomness and no network.
