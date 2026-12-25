import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Menu, Search, X } from 'lucide-react';

interface MonarchTopBarProps {
  onOpenCommand: () => void;
}

const NAV_ITEMS = [
  { label: 'Systems', to: '/systems' },
  { label: 'The Keep', to: '/the-keep' },
  { label: 'Integrity', to: '/integrity' },
];

export function MonarchTopBar({ onOpenCommand }: MonarchTopBarProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const { pathname } = useLocation();

  return (
    <header className="fixed inset-x-0 top-0 z-50 border-b border-white/[0.08] bg-[#090A0C]/85 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between px-5 sm:px-8 lg:px-10">
        {/* Left: Quiet Institutional Wordmark */}
        <Link
          to="/"
          className="group flex items-center gap-3 focus:outline-none"
          aria-label="Monarch Castle Technologies Home"
        >
          <img
            src="/assets/brand/mct-logo.png"
            alt="Monarch Castle mark"
            className="h-6 w-6 object-contain opacity-90 transition-opacity group-hover:opacity-100"
          />
          <span className="text-[13px] font-semibold tracking-[0.16em] text-[#F2F3F0] uppercase">
            Monarch Castle
          </span>
        </Link>

        {/* Center: Minimal Single-Word Links (Anduril style) */}
        <nav className="hidden items-center gap-9 md:flex" aria-label="Primary">
          {NAV_ITEMS.map((item) => {
            const active = pathname === item.to || (item.to === '/systems' && pathname.startsWith('/systems/'));
            return (
              <Link
                key={item.to}
                to={item.to}
                className={`text-[13px] tracking-[0.02em] transition-colors ${
                  active ? 'text-[#F2F3F0]' : 'text-white/55 hover:text-[#F2F3F0]'
                }`}
              >
                {item.label}
              </Link>
            );
          })}
          <a
            href="https://github.com/MonarchCastleTech"
            target="_blank"
            rel="noreferrer"
            className="text-[13px] tracking-[0.02em] text-white/55 transition-colors hover:text-[#F2F3F0]"
          >
            GitHub
          </a>
        </nav>

        {/* Right: Quiet Search Icon Trigger + Mobile Menu */}
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onOpenCommand}
            className="flex h-8 items-center gap-2 border border-white/12 px-2.5 font-mono text-[11px] text-white/55 transition-colors hover:border-white/35 hover:text-[#F2F3F0]"
            aria-label="Search systems and countries"
          >
            <Search className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">⌘K</span>
          </button>

          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            className="flex h-8 w-8 items-center justify-center border border-white/12 text-white/75 md:hidden"
            aria-label="Toggle navigation menu"
          >
            {mobileOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="border-t border-white/10 bg-[#090A0C] px-5 py-4 md:hidden">
          <nav className="flex flex-col divide-y divide-white/10">
            {NAV_ITEMS.map((item) => (
              <Link
                key={item.to}
                to={item.to}
                onClick={() => setMobileOpen(false)}
                className="py-3.5 text-sm text-white/80"
              >
                {item.label}
              </Link>
            ))}
            <a
              href="https://github.com/MonarchCastleTech"
              target="_blank"
              rel="noreferrer"
              className="py-3.5 text-sm text-white/60"
            >
              GitHub ↗
            </a>
          </nav>
        </div>
      )}
    </header>
  );
}
