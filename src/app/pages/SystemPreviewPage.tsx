import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, ArrowUpRight, ExternalLink, ShieldAlert } from 'lucide-react';
import { DOMAIN_LABELS, SYSTEMS } from '../data/systems';

export function SystemPreviewPage() {
  const { slug } = useParams<{ slug: string }>();
  const system = SYSTEMS.find((s) => s.slug === slug);

  if (!system) {
    return (
      <main className="mx-auto flex min-h-screen max-w-3xl flex-col justify-center px-6 pt-20">
        <p className="font-mono text-xs tracking-[0.16em] text-white/45 uppercase">404 // SYSTEM NOT FOUND</p>
        <h1 className="mt-3 text-4xl font-semibold tracking-[-0.03em] text-[#F2F3F0]">
          Unknown operational module.
        </h1>
        <Link
          to="/"
          className="mt-6 inline-flex w-fit items-center gap-2 border border-white/25 px-4 py-2 font-mono text-xs text-[#F2F3F0] uppercase hover:bg-white/[0.06]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Return to Monarch Castle</span>
        </Link>
      </main>
    );
  }

  const domain = DOMAIN_LABELS[system.domain];

  return (
    <main className="bg-tactical-grid min-h-screen bg-[#090A0C] pt-24 pb-20">
      <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8">
        <Link
          to="/"
          className="inline-flex items-center gap-2 font-mono text-[11px] tracking-[0.14em] text-white/55 uppercase hover:text-white"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Back to Command Hub</span>
        </Link>

        <div className="reticle-frame mt-6 border border-white/15 bg-[#0E1014] p-8 sm:p-10">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-5 font-mono text-[11px] uppercase">
            <div className="flex items-center gap-3">
              <span className="text-white/50">{system.code}</span>
              <span className="text-white/25">//</span>
              <span className="text-white/75">{domain.label}</span>
              <span className="text-white/25">//</span>
              <span className="text-white/55">{system.owner}</span>
            </div>
            <span
              className={`border px-2 py-0.5 ${
                system.status === 'LIVE'
                  ? 'border-[#5CA374]/40 bg-[#5CA374]/10 text-[#7CC494]'
                  : 'border-[#D4943A]/45 bg-[#D4943A]/10 text-[#E6AE5C]'
              }`}
            >
              {system.status} · {system.cadence}
            </span>
          </div>

          <div className="mt-7 flex items-start justify-between gap-6">
            <div>
              <p className="font-mono text-[11px] tracking-[0.16em] text-white/45 uppercase">
                BESPOKE INTERFACE ARCHETYPE: {system.archetype}
              </p>
              <h1 className="mt-2 text-3xl font-semibold tracking-[-0.03em] text-[#F2F3F0] sm:text-5xl">
                {system.name}
              </h1>
            </div>
            {system.logoPath && (
              <div className="hidden h-14 w-14 shrink-0 items-center justify-center border border-white/12 bg-[#090A0C] p-2 sm:flex">
                <img src={system.logoPath} alt="" className="h-full w-full object-contain" />
              </div>
            )}
          </div>

          <p className="mt-5 text-base leading-relaxed text-white/70">{system.summary}</p>

          {system.integrityNote && (
            <div className="mt-6 flex items-start gap-3 border border-[#D4943A]/35 bg-[#D4943A]/[0.08] p-4 font-mono text-xs text-[#E6AE5C]">
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{system.integrityNote}</span>
            </div>
          )}

          <div className="mt-8 border-t border-white/10 pt-6">
            <p className="font-mono text-[11px] tracking-[0.12em] text-white/45 uppercase">
              HOMEPAGE DESIGN PREVIEW STAGE — FULL BESPOKE MODULE READY FOR BUILD PHASE
            </p>
            <div className="mt-4 flex flex-wrap gap-3">
              <a
                href={system.methodologyUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex h-10 items-center gap-2 border border-[#F2F3F0] bg-[#F2F3F0] px-4 font-mono text-xs font-semibold text-[#090A0C] uppercase hover:bg-white"
              >
                <span>Inspect Methodology</span>
                <ArrowUpRight className="h-3.5 w-3.5" />
              </a>
              <a
                href={system.legacyUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex h-10 items-center gap-2 border border-white/20 px-4 font-mono text-xs text-[#F2F3F0] uppercase hover:border-white/50"
              >
                <span>Open Current Production URL</span>
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}
