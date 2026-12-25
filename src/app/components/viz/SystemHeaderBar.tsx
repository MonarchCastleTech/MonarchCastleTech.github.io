import { Link } from 'react-router-dom';
import { ArrowLeft, ExternalLink, ShieldAlert } from 'lucide-react';
import { SYSTEMS } from '../../data/systems';

interface SystemSubHeaderProps {
  slug: string;
  rightSlot?: React.ReactNode;
}

/**
 * Slim top provenance strip inside each bespoke app (no forced sidebar/template).
 */
export function SystemSubHeader({ slug, rightSlot }: SystemSubHeaderProps) {
  const sys = SYSTEMS.find((s) => s.slug === slug);
  if (!sys) return null;

  return (
    <div className="border-b border-white/10 bg-[#0B0D10]">
      <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3 px-5 py-3 sm:px-8 lg:px-10">
        <div className="flex items-center gap-3 font-mono text-[11px] uppercase">
          <Link
            to="/systems"
            className="inline-flex items-center gap-1.5 text-white/50 transition-colors hover:text-white"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Systems</span>
          </Link>
          <span className="text-white/20">/</span>
          <span className="text-white/45">{sys.code}</span>
          <span className="text-white/20">·</span>
          <span className="text-white/85">{sys.name}</span>
          <span
            className={`border px-1.5 py-0.5 text-[9.5px] ${
              sys.status === 'LIVE'
                ? 'border-[#5CA374]/35 bg-[#5CA374]/10 text-[#7CC494]'
                : 'border-[#D4943A]/45 bg-[#D4943A]/12 text-[#E6AE5C]'
            }`}
          >
            {sys.status} · {sys.cadence}
          </span>
        </div>

        <div className="flex items-center gap-4 font-mono text-[10.5px] uppercase">
          {rightSlot}
          <a
            href={sys.methodologyUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 text-white/45 hover:text-white"
          >
            <span>Methodology</span>
            <ExternalLink className="h-3 w-3" />
          </a>
        </div>
      </div>
    </div>
  );
}

export function PausedGateCard({
  title,
  reason,
  methodologyUrl,
  lastTimestamp,
}: {
  title: string;
  reason: string;
  methodologyUrl: string;
  lastTimestamp?: string | null;
}) {
  return (
    <div className="reticle-frame border border-[#D4943A]/45 bg-[#D4943A]/[0.07] p-6 sm:p-8">
      <div className="flex items-start gap-4">
        <ShieldAlert className="mt-1 h-6 w-6 shrink-0 text-[#D4943A]" />
        <div className="space-y-2.5">
          <p className="font-mono text-xs font-semibold tracking-[0.16em] text-[#D4943A] uppercase">
            HARD PUBLICATION GATE // {title}
          </p>
          <p className="max-w-3xl text-sm leading-relaxed text-white/80">{reason}</p>
          {lastTimestamp && (
            <p className="font-mono text-[11px] text-white/45">
              LAST UPSTREAM SNAPSHOT: {lastTimestamp} · NUMERIC OUTPUTS MASKED
            </p>
          )}
          <div className="pt-2">
            <a
              href={methodologyUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 border border-[#D4943A]/50 px-3 py-1.5 font-mono text-[11px] text-[#E6AE5C] uppercase hover:bg-[#D4943A]/15"
            >
              <span>Inspect Audit Repository</span>
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
