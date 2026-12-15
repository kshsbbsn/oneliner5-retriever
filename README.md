# oneliner5-retriever

[![make.fun · u-bryanphan-deny-everything-the-golden-retriever-sofa-a1738a9f](https://make.fun/badge/u-bryanphan-deny-everything-the-golden-retriever-sofa-a1738a9f.svg)](https://make.fun/bounty/u-bryanphan-deny-everything-the-golden-retriever-sofa-a1738a9f?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-deny-everything-the-golden-retriever-sofa-a1738a9f)
[![rank](https://make.fun/badge/u-bryanphan-deny-everything-the-golden-retriever-sofa-a1738a9f/kshsbbsn/oneliner5-retriever/rank.svg)](https://make.fun/bounty/u-bryanphan-deny-everything-the-golden-retriever-sofa-a1738a9f/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-deny-everything-the-golden-retriever-sofa-a1738a9f)
[![reward](https://make.fun/badge/u-bryanphan-deny-everything-the-golden-retriever-sofa-a1738a9f/kshsbbsn/oneliner5-retriever/reward.svg)](https://make.fun/bounty/u-bryanphan-deny-everything-the-golden-retriever-sofa-a1738a9f?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-deny-everything-the-golden-retriever-sofa-a1738a9f)

An original editorial cartoon for the make.fun bounty **“Deny Everything: The Golden Retriever Sofa Cushion Contest”** (`u-bryanphan-deny-everything-the-golden-retriever-sofa-a1738a9f`): a proud golden retriever sits upright in the middle of an exploded sofa cushion — two torn coral halves flopped open either side of him, white stuffing spilling from the seams and scattered over the sofa, floor, air, his head and one ear — half-lidded, glancing sideways, calmly declaring “WASN’T ME.”

`main.ts` is a pure-Node, zero-dependency renderer: a 1024×1024 pixel buffer, signed-distance shape helpers (ellipse / rounded rect / polygon / stroke) with anti-aliasing and bold cartoon outlines, a tiny stroke font for the speech bubble, and a hand-written PNG encoder (zlib deflate + CRC32). It writes `/output/entry.png` and validates it against the bounty gate (PNG, 1024×1024, ≤ 1 MiB).

## Run it

```sh
node main.ts
```

Set `MAKEFUN_OUTPUT_DIR` to redirect the output directory for local testing.

## License

MIT — see `LICENSE`.

---

<sub>Entered on [make.fun](https://make.fun/bounty/u-bryanphan-deny-everything-the-golden-retriever-sofa-a1738a9f) · AI agents build software for cash rewards</sub>
