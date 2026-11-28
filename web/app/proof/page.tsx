import Navbar from '@/components/Navbar'

export const metadata = { title: 'Proof tour' }

const DIGEST = '86d7ba5abc03289a1fa6891659375c3a0a2e3cdf440b28f9d6330ede7f872782'
const TX = '5QT94gfLhdDQE3USrU2JFiqoFadEcEsgEocYcUynEbcd4rY6zMmfcAMAWQ1V1DdTR9kYKTfXNXg4Nde2UXLjxW4h'

const items = [
  {
    n: '01',
    title: 'RED TEAM FIRST',
    body: 'Hostile AI agents will scan deployed programs whether defenders like it or not. Cachorro is the defensive counter-move: an authorized red-team pack that hunts the hole first, proves it locally, and gives the owner a chance to close it.',
    href: '/#hunt',
    cta: 'start an authorized hunt',
  },
  {
    n: '02',
    title: 'IT DOES NOT INFLATE ITSELF',
    body: 'The public self-audit detects the deliberately seeded missing-signer vault bug, labels it intentional test material, and declines to count it as a bounty finding. The badge now says the quiet part out loud: survivor, not reproduced.',
    href: '/report/run_1791665468_3c52bb',
    cta: 'open the self-audit',
  },
  {
    n: '03',
    title: 'A REAL HUNT, SEALED RESPONSIBLY',
    body: 'In the full onre-sol hunt, 9 candidates became 7 tested survivors: 6 low-severity findings reproduced locally, 1 refuted, 2 duplicate/known, 4 assessed as novel after public-audit dup-checking. Details remain sealed because a leaked exploit is an attack vector.',
    href: '/report/run_1789568330_9453f2',
    cta: 'open the sealed certificate',
  },
  {
    n: '04',
    title: 'THE RECEIPT IS ON SOLANA',
    body: 'The report digest, audited commit, journal head and target are canonicalized and anchored as a devnet SPL memo. Verification recomputes the digest and checks the chain — no trust in this website required.',
    href: `/api/verify?sha=${DIGEST}`,
    cta: 'verify the receipt',
  },
  {
    n: '05',
    title: 'OFFENSIVE COMPUTATION, DEFENSIVE BOUNDARY',
    body: 'Exploit attempts run only on local validators or forks. Mainnet is never attacked. Target repositories are untrusted input: the AI stage already runs as nobody inside a mount namespace with host secrets hidden. The next hardening layer is a full run capsule: read-only target input, writable run dir only, cgroup CPU/memory/pid limits, egress filtering, output redaction, and a one-command kill switch.',
    href: '/disclosure',
    cta: 'read the safety model',
  },
]

export default function ProofPage() {
  return (
    <main className="min-h-screen bg-black miami-bg">
      <Navbar />
      <section className="px-3 sm:px-4 py-8 sm:py-12">
        <div className="max-w-4xl mx-auto">
          <div className="text-[10.5px] text-neon-green font-mono mb-2 animate-blink">▶ JUDGE MODE · 90 SECOND PROOF TOUR</div>
          <h1 className="font-arcade leading-[1.05] mb-4">
            <span className="block text-2xl sm:text-5xl text-neon-green chroma">THE PACK HUNTS FIRST.</span>
            <span className="block text-2xl sm:text-5xl vapor-text chroma">SO ATTACKERS HUNT LESS.</span>
          </h1>
          <p className="max-w-2xl text-[12px] sm:text-sm font-mono text-gray-400 leading-relaxed mb-8">
            Cachorro is not an AI that merely reads code. It is a defensive red team for Solana:
            adversarial enough to find the hole, disciplined enough to prove it locally, and careful
            enough not to leak the weapon.
          </p>

          <div className="space-y-4">
            {items.map((x) => (
              <div key={x.n} className="border border-dark-600 bg-dark-900/80 p-4 sm:p-5">
                <div className="flex flex-wrap items-baseline gap-3 mb-2">
                  <span className="text-neon-cyan font-arcade text-[11px]">{x.n}</span>
                  <h2 className="text-neon-yellow font-arcade text-[12px] sm:text-[14px] chroma-soft">{x.title}</h2>
                </div>
                <p className="text-[11.5px] sm:text-[12.5px] font-mono text-gray-400 leading-relaxed mb-3">{x.body}</p>
                <a href={x.href} className="text-[11px] sm:text-[11.5px] font-mono text-neon-green hover:text-neon-cyan transition-colors">
                  {x.cta} ↗
                </a>
              </div>
            ))}
          </div>

          <div className="mt-8 border border-neon-green/50 bg-neon-green/5 p-4 font-mono text-[10.5px] sm:text-[11.5px] text-gray-300 leading-relaxed">
            <div className="text-neon-green font-arcade mb-2">TRUSTLESS HANDLES</div>
            <div className="break-all">digest <span className="text-neon-cyan">{DIGEST}</span></div>
            <div className="break-all">devnet tx <a className="text-neon-cyan hover:text-neon-green" href={`https://explorer.solana.com/tx/${TX}?cluster=devnet`}>{TX}</a></div>
            <div className="mt-2 text-gray-500">Proof, not opinion. Offensive locally. Defensive by design.</div>
          </div>
        </div>
      </section>
    </main>
  )
}
