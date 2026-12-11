# ADR 01 — Heimdall blueprint gates G-1–G-5 ruled (fixture prefix, queue location, endpoint protocol, language packs, hotkeys)

**Status: Accepted 2026-12-11.** Ruling act (Dan, verbatim, numbered items, over the five proposals
presented in `docs/Heimdall — Blueprint.md` §13 — proposals were the executor's, disclosed):

> "1. Approved recommendation. 2. Approved recommendation. 3. We can stay OpenAI, standard endpoints,
> unless something else arises. 4. English only shipped. 5. Proposal Approved."

An ADR is never edited after acceptance; a changed decision is a new ADR plus a dated addendum here.

## 1. Law, per ruled item

1. **Fixture prefix `hd-fNN` (was G-1).** Heimdall's fixture chain is numbered `hd-f01, hd-f02, …` —
   one organ one prefix (`H-` stays Huginn's, `b-` stays Bragi's, `M-` stays Muninn's). The chain of
   record enters `package.json` as the `&&`-joined `fixtures` script when the first fixture lands;
   every fixture number in prose/docs carries the `hd-` prefix.
2. **Queue persistence location (was G-2).** Job state rides `.obsidian/plugins/heimdall/queue.json`
   in the plugin's own directory — never a vault note (Muninn must not index machine bookkeeping),
   never plugin `data.json`.
3. **Endpoint protocol (was G-3).** The external tier ships OpenAI-compatible standard endpoints only.
   Server-native dialects stay unopened territory unless something arises; a later act may name a
   concrete server and open the dialect fresh — deferred conditionally, not closed forever.
4. **Language packs (was G-4).** English only ships: `eng-fast` + `eng-best` dual-role (~16 MB packs,
   the English-light install). No other packs vendored; missing languages read "not installed," never
   "broken."
5. **Hotkeys (was G-5).** v1 ships no hotkeys beyond the palette and context menus. "Strip confidence
   marks from note" carries an optional user-bindable slot, default unset.

## 2. What this ADR does not authorize

Nothing is coded by this act. Implementation legs still await their own per-leg acts; the next act
owed is "start M0". Ruled here is shape, not permission to build.
