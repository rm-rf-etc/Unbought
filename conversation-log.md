
## User

do napkin math: cost to operate vs suggested revenue streams of influencer perks (metrics dashboards, follower outreach, etc), paid-only for posters (~$1/month), advertisers.

---

## Assistant

### Cost Structure

```
FIXED COSTS (always pay, regardless of users)
─────────────────────────────────────────────
Engineering team         $120K-180K avg/eng/year
Trust & Safety leads     $80K-100K/year each
Legal (coop governance)  $150K-200K/year retainer
AI/ML tooling baseline   $10K-20K/month (Perspective API, models)
```

```
VARIABLE COSTS (scale with users)
──────────────────────────────────
Infrastructure           $0.05-0.15 / MAU / month
Human moderation         grows ~1 moderator per 50K-100K MAU
CDN / media delivery     biggest wildcard (if photos/video: 3-5x infra)
```

Moderation is the hidden killer. At 10M users, even if AI handles 90% of flagged posts:

```
10M users × 5 posts/month × 0.1% flagged × 10% needs human =
5,000 human decisions/month
→ ~1-2 FTE moderators just for this queue
→ Plus appeals, Trust Council ops, mental health support
→ $300K-600K/year at 10M scale — not crushing, but real
```

---

### Revenue Streams Modeled

```
STREAM 1: $1/month write tier
────────────────────────────────────────────────────
Assumption: 15-20% of MAU convert to writers
(Twitter: ~20% of users create 97% of content)

  100K MAU → 15K-20K paying → $15K-20K/month
    1M MAU → 150K-200K     → $150K-200K/month
   10M MAU → 1.5M-2M       → $1.5M-2M/month


STREAM 2: Advertising (contextual, no behavioral tracking)
────────────────────────────────────────────────────────────
X/Twitter CPM: $3-5 (now declining)
Unbought premium audience CPM estimate: $8-15
  (paying humans, verified, brand-safe = price premium)

Revenue model: ~$3-5 / MAU / year (conservative, ethical)

  100K MAU → $25K-40K/month
    1M MAU → $250K-420K/month
   10M MAU → $2.5M-4.2M/month


STREAM 3: Creator/Influencer tier (~$10/month)
────────────────────────────────────────────────
Analytics dashboard, scheduling, priority support, early features
Assumption: 1-2% of MAU, mostly from paid writer base

  100K MAU → 1K-2K paying  → $10K-20K/month
    1M MAU → 10K-20K        → $100K-200K/month
   10M MAU → 100K-200K      → $1M-2M/month
```

---

### Napkin Math by Stage

```
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
STAGE 1: 100K MAU  (launch → ~12-18 months)
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
REVENUE
  Write tier         $15K-20K/mo
  Ads                $25K-40K/mo
  Creator tier       $10K-20K/mo
  ─────────────────────────────
  TOTAL              $50K-80K/mo

COSTS
  Engineering (8-10) $120K-150K/mo
  T&S + AI/ML        $30K-40K/mo
  Infra              $8K-15K/mo
  Legal/Ops          $20K-30K/mo
  ─────────────────────────────
  TOTAL              $178K-235K/mo

MONTHLY BURN:  -$100K to -$180K/mo
ANNUAL RUNWAY: Need $1.5M-2.5M founding capital
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
STAGE 2: 1M MAU  (18-36 months)
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
REVENUE
  Write tier         $150K-200K/mo
  Ads                $250K-420K/mo
  Creator tier       $100K-200K/mo
  ─────────────────────────────
  TOTAL              $500K-820K/mo

COSTS
  Engineering (20)   $240K-300K/mo
  T&S + AI/ML        $60K-90K/mo
  Infra              $50K-150K/mo
  Legal/Ops/HR       $60K-80K/mo
  ─────────────────────────────
  TOTAL              $410K-620K/mo

MONTHLY BURN:  -$120K to +$410K/mo
              ← BREAKEVEN ZONE →
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
STAGE 3: 10M MAU  (3-5 years)
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
REVENUE
  Write tier         $1.5M-2M/mo
  Ads                $2.5M-4.2M/mo
  Creator tier       $1M-2M/mo
  ─────────────────────────────
  TOTAL              $5M-8.2M/mo

COSTS
  Engineering (60)   $700K-900K/mo
  T&S + AI/ML        $150K-250K/mo
  Infra              $400K-700K/mo
  Legal/Ops/HR       $200K-300K/mo
  ─────────────────────────────
  TOTAL              $1.45M-2.15M/mo

MONTHLY PROFIT:  +$3M-6M/mo   ← cooperative dividends kick in
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
```

---

### The Big Finding

```
Valley of death is real but bounded.

Need ~$2-3M to survive to 1M MAU.
At 1M MAU, model is basically self-sustaining.
At 10M MAU, generating $36M-72M/year — healthy cooperative.

The $1/month write gate is doing triple duty:
  1. Direct revenue ($1.5M/mo at 10M scale)
  2. Bot deterrent (economic cost per fake account)
  3. Ad premium signal (paying human = higher CPM)

That's rare: a single mechanism that helps all three revenue streams.
```

---

### Where the Model Is Fragile

**Advertising is 50%+ of revenue** — same dependency as legacy Twitter. If ad market softens or brand-safety concerns emerge, the model wobbles. Counter: contextual ads are more stable than behavioral (less GDPR/cookie risk), and the premium audience commands higher floor CPMs.

**Conversion rate assumption (15-20% write tier)** is the biggest swing factor. If it's 5%, the revenue halves. If it's 30%, it more than doubles. This needs validation fast — even a small beta with 1K users and a paywall would tell you a lot.

**Infra costs wildcard**: if the platform allows photos/video, multiply infra costs by 3-5x. That changes Stage 1 burn from $180K/mo to $350K+/mo. Text-first launch is the financially prudent call.

---

### Funding the Valley

For a cooperative, VC is off the table (gives up control). What actually works:

```
Option                  Amount        Control cost
───────────────────────────────────────────────────
Member investment       $500K-1M      Zero — it's the model
Mission-aligned debt    $1-2M         Low (interest only)
  (CDFIs, credit unions,
   patient capital funds)
Knight/MacArthur grants $500K-1.5M    Zero (journalism mission)
Pre-sold ad inventory   $200K-500K    Zero (just promise ad slots)
Journalist partner      $?            Negotiated
  (Guardian, ProPublica
   as institutional anchor)
```

Pre-selling ad inventory to 2-3 mission-aligned brands (who want to be founding advertisers on the ethical platform) could fund a meaningful chunk of Year 1 without giving up anything structural.

---

_End of log_
