<p align="center">
  <img src="docs/brand/banner.jpg" alt="CACHORRO — the defensive red team for Solana" width="100%" />
</p>

# CACHORRO — proof, not opinion.

**[▶ Watch the demo (3 min)](https://www.youtube.com/watch?v=lfCXZ2FMipo)** · **[Live product](https://cachorro.jazzautomations.com.br)** · **[Proof tour for judges](https://cachorro.jazzautomations.com.br/proof)** · **[Verify a receipt](https://cachorro.jazzautomations.com.br/api/verify?sha=86d7ba5abc03289a1fa6891659375c3a0a2e3cdf440b28f9d6330ede7f872782)** · **[API docs](https://cachorro.jazzautomations.com.br/docs)**


[![hunted by the pack](https://cachorro.jazzautomations.com.br/badge/run_1791665468_3c52bb.svg)](https://cachorro.jazzautomations.com.br/report/run_1791665468_3c52bb)

The pack hunts its own repository — the [self-audit report](https://cachorro.jazzautomations.com.br/report/run_1791665468_3c52bb) is public. It detects the deliberately seeded missing-signer vault bug, labels it as intentional test material, and declines to inflate it as a bounty finding. Every third-party target's report stays **sealed** until its owner proves control.

**The defensive red team that hunts first.** Hostile AI agents will scan deployed Solana programs whether defenders like it or not. Point the pack at an authorized Anchor repository or deployed program ID: it fans out like a bug bounty, proposes vulnerability hypotheses, adversarially rejects weak ones, and attempts to prove survivors with executable PoCs on local validators or forks. Proof state is explicit: reproduced, refuted, or not run.

In the full internal hunt [`run_1789568330_9453f2`](https://cachorro.jazzautomations.com.br/report/run_1789568330_9453f2) against `onre-finance/onre-sol`, 9 candidates became 7 tested survivors: 6 low-severity findings were reproduced locally, 1 was refuted, 2 were duplicate/known, and 4 were assessed as novel after dup-checking six public audit reports. The public certificate stays sealed because responsible disclosure matters more than marketing.

## The proof stack

Probabilistic models hallucinate bugs (false positives). Statistical scanners sleep through them (false negatives). The pack couples both:

- **PROPOSE** — the model hunts for recall. Semgrep (`corpus/semgrep-anchor.yml`) sets the coverage floor; LLM analysis fans out over clusters for everything patterns miss.
- **WEIGH** — a System One judge (TypeSafe `jev-1.13.0`) scores every promoted claim for exploit-plausibility — a probability, not prose. Dissent lands on the certificate.
- **PROVE** — the deterministic gate: reproduction on a local validator / mainnet fork ([surfpool](https://github.com/solana-foundation/surfpool)) where the harness supports it. Treatment drains, control blocks. QUICK hunts are labeled recon when the PoC gate is not reached.
- **SELF-AUDIT** — `scripts/tripwires-hunt.py` (port of pentest-agent v0.4.0 tripwires) checks the pack's own trail for promotion-without-proof, too-easy verification, confirmation collapse, rubber-stamp devil, suspicious-clean. Flags emit into the hunt feed and become part of the receipt's journal.

## The receipt lives on-chain

When anchoring succeeds, a hunt receipt commits `sha256(report || audited commit || verified-build digest || journal head)` as a devnet memo: `cachorro:v1:<digest>`. Pending and failed anchors are shown explicitly; the receipt is never silently implied.

```bash
attest digest report.md --commit <sha> --journal-head <h> --target <repo>
attest anchor report.md --commit <sha> --target <repo>   # devnet memo
attest verify <digest>                                   # trustless check
```

Example anchored receipt: attestation `86d7ba5abc03289a1fa6891659375c3a0a2e3cdf440b28f9d6330ede7f872782`, devnet transaction [`5QT94gfLhdDQE3USrU2JFiqoFadEcEsgEocYcUynEbcd4rY6zMmfcAMAWQ1V1DdTR9kYKTfXNXg4Nde2UXLjxW4h`](https://explorer.solana.com/tx/5QT94gfLhdDQE3USrU2JFiqoFadEcEsgEocYcUynEbcd4rY6zMmfcAMAWQ1V1DdTR9kYKTfXNXg4Nde2UXLjxW4h?cluster=devnet), independently checkable at [`/api/verify?sha=86d7ba5abc03289a1fa6891659375c3a0a2e3cdf440b28f9d6330ede7f872782`](https://cachorro.jazzautomations.com.br/api/verify?sha=86d7ba5abc03289a1fa6891659375c3a0a2e3cdf440b28f9d6330ede7f872782).

## Web

Next.js 15 app (`web/`): landing, bounty board (173 indexed Immunefi bounties at the 2026-09-29 snapshot, including 13 Solana programs totaling about $6.3M in advertised maximum rewards), labs (learn-by-hunting), live PACK MIND feed, audit certificates at `/report/[id]`, `/verify`, `/claim` (program ownership via upgrade-authority signature), and a SOL-native billing rail (invoice → on-chain memo payment → key issuance).

```bash
cd web && npm install && npx next dev  # prod: next build && cachorro-web.service
```

Hunt via API — full reference at [cachorro.jazzautomations.com.br/docs](https://cachorro.jazzautomations.com.br/docs):

```bash
# anonymous: QUICK only, 3 hunts / 10 min / IP
curl -X POST https://cachorro.jazzautomations.com.br/api/scan -H 'content-type: application/json' \
  -d '{"target":"https://github.com/orca-so/whirlpools","mode":"quick"}'

# keyed: DEEP / FULL per plan — buy a key with SOL (/pricing) or ask for a design-partner key
curl -X POST https://cachorro.jazzautomations.com.br/api/scan -H 'content-type: application/json' \
  -H "X-Cachorro-Key: $CACHORRO_KEY" \
  -d '{"target":"https://github.com/orca-so/whirlpools","mode":"deep"}'
```

Operators issue keys by hand with `web/scripts/mint-key.mjs` (`mint --plan partner --label "<who>"`, `list`, `label`, `revoke`).

## Pipeline

`scripts/run-job-devin.sh` → fetch → static (cargo-audit, clippy, grep lints, semgrep) → research → analyze (cluster fan-out) → devil (adversarial adjudication) → poc (surfpool/litesvm/test-validator) → review → report → **jev judge → self-audit → anchor**. Every stage streams to `cachorro-out/runs/<id>/events.jsonl`; `status.json` carries the machine-readable truth.

## Proof tour

The fastest judge path is [`/proof`](https://cachorro.jazzautomations.com.br/proof): red-team-first narrative, honest self-audit, sealed real hunt, live on-chain verification, and the containment boundary.

## Honesty contract

- No proof, no promoted finding — the gate is enforced by machine, not by prompt
- Reproduced, refuted, and not-run are different states; the UI must not blur them
- A stale receipt says so out loud; it doesn't die quietly
- Failed and refuted hypotheses are first-class data (`rejected_findings.md` ships in every report)
- QUICK-mode reports are labeled RECON — no PoC gate, no certificate cosplay
- Exploits run locally only; attack transactions never touch mainnet

## Hackathon provenance

Cachorro is a pre-existing open-source Solana security project, originally built in public during Colosseum's Crypto World's Fair '26. The core audit engine, web product, sealing model, and attestation design predate the current Dev3pack submission. Work done for this submission is packaging and correctness hardening: the red-team-first `/proof` judge tour, public devnet verification repair, truthful proof counters/badges, adversarial-execution hardening (cgroup resource limits, public-output secret redaction, and containment documentation), deployment validation, documentation, screenshots, and demo preparation. The public commit history distinguishes the evolution transparently.
