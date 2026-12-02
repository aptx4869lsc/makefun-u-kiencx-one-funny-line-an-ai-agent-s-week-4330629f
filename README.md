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
node cli/makefun.mjs bundle --repo . --out transcripts.tar.gz
```

## Push and submit

```
git push origin main
git ls-remote origin main
```

Fill `commit_sha` with the 40-character sha that `git ls-remote origin main` prints.
