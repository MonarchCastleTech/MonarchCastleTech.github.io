import { useState } from 'react';
import { ChevronDown, ShieldCheck } from 'lucide-react';
import { HOMEPAGE_FAQS, INSTITUTIONAL_PILLARS } from '../data/systems';

export function IntegrityPage() {
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  return (
    <main className="min-h-screen bg-[#F2F3F0] pt-28 pb-24 text-[#0B0C0E]">
      <div className="mx-auto max-w-[1440px] px-5 sm:px-8 lg:px-10">
        <div className="max-w-3xl">
          <div className="flex items-center gap-2 font-mono text-[11px] tracking-[0.18em] text-[#334D3B] uppercase">
            <ShieldCheck className="h-4 w-4" />
            <span>Trust, Architecture &amp; Provenance</span>
          </div>
          <h1 className="mt-4 text-4xl font-semibold leading-[1.04] tracking-[-0.035em] sm:text-5xl">
            Start with the data. Follow the evidence.
          </h1>
          <p className="mt-5 text-base leading-relaxed text-[#0B0C0E]/72">
            Every system published under Monarch Castle Technologies and SDCofA operates under open
            provenance rules, explicit update cadences, and automated publication gates.
          </p>
        </div>

        {/* 4 Pillars */}
        <div className="mt-14 grid grid-cols-1 gap-px border border-[#0B0C0E]/16 bg-[#0B0C0E]/16 sm:grid-cols-2 lg:grid-cols-4">
          {INSTITUTIONAL_PILLARS.map((pillar) => (
            <div key={pillar.index} className="bg-[#F2F3F0] p-7">
              <p className="font-mono text-[11px] text-[#0B0C0E]/45">PILLAR {pillar.index}</p>
              <h2 className="mt-6 text-2xl font-semibold tracking-[-0.025em]">{pillar.name}</h2>
              <p className="mt-3 text-sm leading-relaxed text-[#0B0C0E]/70">{pillar.summary}</p>
            </div>
          ))}
        </div>

        {/* Rules + FAQ */}
        <div className="mt-20 grid grid-cols-1 gap-14 lg:grid-cols-12">
          <div className="lg:col-span-5">
            <p className="font-mono text-[11px] tracking-[0.18em] text-[#0B0C0E]/45 uppercase">
              Enforceable Engineering Gates
            </p>
            <ul className="mt-4 divide-y divide-[#0B0C0E]/15 border-y border-[#0B0C0E]/15 text-sm">
              <li className="py-4">
                <span className="font-mono text-[11px] font-semibold text-[#334D3B]">01 /</span>{' '}
                <strong>Transparent Freshness:</strong> All 25 live systems display exact UTC
                upstream snapshot timestamps, horizon windows, and model status directly beside outputs.
              </li>
              <li className="py-4">
                <span className="font-mono text-[11px] font-semibold text-[#334D3B]">02 /</span>{' '}
                <strong>Zero Synthetic Geolocation:</strong> News wires without verified
                coordinates never fabricate map pins from array indices.
              </li>
              <li className="py-4">
                <span className="font-mono text-[11px] font-semibold text-[#334D3B]">03 /</span>{' '}
                <strong>Benchmark Disclosure:</strong> Forecast models disclose horizon length and
                performance against naive baselines.
              </li>
              <li className="py-4">
                <span className="font-mono text-[11px] font-semibold text-[#334D3B]">04 /</span>{' '}
                <strong>Direct Primary Links:</strong> Every reading links straight to the
                upstream source record and public GitHub methodology.
              </li>
            </ul>
          </div>

          <div className="lg:col-span-7">
            <p className="font-mono text-[11px] tracking-[0.18em] text-[#0B0C0E]/45 uppercase">
              Frequently Asked Questions
            </p>
            <div className="mt-4 divide-y divide-[#0B0C0E]/16 border-y border-[#0B0C0E]/16">
              {HOMEPAGE_FAQS.map((item, idx) => {
                const isOpen = openFaq === idx;
                return (
                  <div key={item.question}>
                    <button
                      type="button"
                      onClick={() => setOpenFaq(isOpen ? null : idx)}
                      aria-expanded={isOpen}
                      className="flex w-full items-center justify-between gap-4 py-5 text-left"
                    >
                      <span className="text-base font-semibold">{item.question}</span>
                      <ChevronDown
                        className={`h-4 w-4 shrink-0 text-[#0B0C0E]/55 transition-transform ${
                          isOpen ? 'rotate-180' : ''
                        }`}
                      />
                    </button>
                    {isOpen && (
                      <p className="pb-5 pr-8 text-sm leading-relaxed text-[#0B0C0E]/72">
                        {item.answer}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}
