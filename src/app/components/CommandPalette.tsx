import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowUpRight, Globe, Search, Terminal, X } from 'lucide-react';
import { SYSTEMS } from '../data/systems';
import type { CountryReading } from '../lib/dataIntegrity';

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  countries: CountryReading[];
  onSelectCountry: (country: CountryReading) => void;
}

export function CommandPalette({
  open,
  onClose,
  countries,
  onSelectCountry,
}: CommandPaletteProps) {
  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement | null>(null);
  const navigate = useNavigate();

  useEffect(() => {
    if (!open) {
      setQuery('');
      return;
    }
    const timer = setTimeout(() => inputRef.current?.focus(), 20);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose]);

  const normalizedQuery = query.trim().toLowerCase();

  const matchedSystems = useMemo(() => {
    if (!normalizedQuery) return SYSTEMS.slice(0, 8);
    return SYSTEMS.filter(
      (s) =>
        s.name.toLowerCase().includes(normalizedQuery) ||
        s.code.toLowerCase().includes(normalizedQuery) ||
        s.slug.toLowerCase().includes(normalizedQuery) ||
        s.familyLabel.toLowerCase().includes(normalizedQuery) ||
        s.archetype.toLowerCase().includes(normalizedQuery) ||
        s.owner.toLowerCase().includes(normalizedQuery),
    ).slice(0, 10);
  }, [normalizedQuery]);

  const matchedCountries = useMemo(() => {
    if (!normalizedQuery) return countries.slice(0, 5);
    return countries
      .filter(
        (c) =>
          c.name.toLowerCase().includes(normalizedQuery) ||
          c.code.toLowerCase().includes(normalizedQuery),
      )
      .slice(0, 8);
  }, [countries, normalizedQuery]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[100] flex items-start justify-center bg-black/80 px-4 pt-20 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Monarch Castle command switcher"
      onClick={onClose}
    >
      <div
        className="reticle-frame w-full max-w-2xl border border-white/20 bg-[#0B0D10] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 border-b border-white/12 px-4 py-3.5">
          <Search className="h-4 w-4 text-white/50" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search 25 intelligence systems or 195 jurisdictions..."
            className="w-full bg-transparent font-mono text-sm text-[#F2F3F0] placeholder:text-white/35 focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            className="border border-white/15 p-1 text-white/50 hover:text-white"
            aria-label="Close command switcher"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="tactical-scroll max-h-[65vh] overflow-y-auto divide-y divide-white/10">
          {/* Systems group */}
          <div className="p-3">
            <div className="mb-2 flex items-center justify-between px-2 font-mono text-[10px] tracking-[0.16em] text-white/40 uppercase">
              <span className="flex items-center gap-1.5">
                <Terminal className="h-3 w-3" />
                Systems ({matchedSystems.length})
              </span>
              <span>/systems/&lt;slug&gt;</span>
            </div>
            {matchedSystems.length === 0 ? (
              <p className="px-2 py-3 font-mono text-xs text-white/40">No matching systems.</p>
            ) : (
              <div className="space-y-0.5">
                {matchedSystems.map((sys) => (
                  <button
                    key={sys.slug}
                    type="button"
                    onClick={() => {
                      onClose();
                      navigate(`/systems/${sys.slug}`);
                    }}
                    className="flex w-full items-center justify-between px-2.5 py-2 text-left transition-colors hover:bg-white/[0.06]"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="font-mono text-[10px] text-white/40">{sys.code}</span>
                      <span className="truncate text-sm font-medium text-[#F2F3F0]">
                        {sys.name}
                      </span>
                      <span className="hidden border border-white/12 px-1.5 py-0.5 font-mono text-[9.5px] text-white/50 sm:inline">
                        {sys.archetype}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span
                        className={`font-mono text-[10px] uppercase ${
                          sys.status === 'LIVE' ? 'text-[#5CA374]' : 'text-[#D4943A]'
                        }`}
                      >
                        {sys.status}
                      </span>
                      <ArrowUpRight className="h-3.5 w-3.5 text-white/35" />
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Countries group */}
          <div className="p-3">
            <div className="mb-2 flex items-center justify-between px-2 font-mono text-[10px] tracking-[0.16em] text-white/40 uppercase">
              <span className="flex items-center gap-1.5">
                <Globe className="h-3 w-3" />
                WTI Jurisdictions ({matchedCountries.length})
              </span>
              <span>Focus 3D Globe</span>
            </div>
            {matchedCountries.length === 0 ? (
              <p className="px-2 py-3 font-mono text-xs text-white/40">No matching jurisdictions.</p>
            ) : (
              <div className="space-y-0.5">
                {matchedCountries.map((country) => (
                  <button
                    key={`${country.source}-${country.code}-${country.name}`}
                    type="button"
                    onClick={() => {
                      onSelectCountry(country);
                      onClose();
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    className="flex w-full items-center justify-between px-2.5 py-2 text-left transition-colors hover:bg-white/[0.06]"
                  >
                    <div className="flex items-center gap-3">
                      <span className="w-7 font-mono text-[10px] text-white/45">{country.code}</span>
                      <span className="text-sm text-[#F2F3F0]">{country.name}</span>
                    </div>
                    <div className="flex items-center gap-3 font-mono text-xs tabular-nums">
                      <span className="text-white/85">
                        {country.index !== null ? country.index.toFixed(2) : 'WITHHELD'}
                      </span>
                      <span
                        className={`w-20 text-right text-[10px] ${
                          country.status === 'CRITICAL'
                            ? 'text-[#D44B4B]'
                            : country.status === 'ELEVATED'
                              ? 'text-[#D4943A]'
                              : 'text-[#5CA374]'
                        }`}
                      >
                        {country.status}
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="flex items-center justify-between border-t border-white/10 bg-black/40 px-4 py-2 font-mono text-[10px] text-white/40">
          <span>MONARCH CASTLE COMMAND ROUTER</span>
          <span>ESC TO CLOSE</span>
        </div>
      </div>
    </div>
  );
}
