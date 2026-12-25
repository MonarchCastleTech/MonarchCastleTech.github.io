import { useEffect, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { MonarchTopBar } from './components/MonarchTopBar';
import { CommandPalette } from './components/CommandPalette';
import { HomePage } from './pages/HomePage';
import { SystemsPage } from './pages/SystemsPage';
import { KeepPage } from './pages/KeepPage';
import { IntegrityPage } from './pages/IntegrityPage';
import { SystemRouterPage } from './pages/SystemRouterPage';
import {
  normalizeFeed,
  type CountryReading,
  type NormalizedFeed,
  type RawCompactFeed,
} from './lib/dataIntegrity';

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
}

export function App() {
  const [commandOpen, setCommandOpen] = useState(false);
  const [wti, setWti] = useState<NormalizedFeed | null>(null);
  const [mena, setMena] = useState<NormalizedFeed | null>(null);
  const [bnti, setBnti] = useState<NormalizedFeed | null>(null);
  const [selectedCountry, setSelectedCountry] = useState<CountryReading | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      fetch('/data/wti.json').then((r) => r.json() as Promise<RawCompactFeed>),
      fetch('/data/mena.json').then((r) => r.json() as Promise<RawCompactFeed>),
      fetch('/data/bnti.json').then((r) => r.json() as Promise<RawCompactFeed>),
    ])
      .then(([rawWti, rawMena, rawBnti]) => {
        if (cancelled) return;
        const normWti = normalizeFeed('WTI', rawWti);
        const normMena = normalizeFeed('MENA', rawMena);
        const normBnti = normalizeFeed('BNTI', rawBnti);
        setWti(normWti);
        setMena(normMena);
        setBnti(normBnti);
        const defaultTarget =
          normWti.countries.find((c) => c.code === 'TR') ?? normWti.countries[0] ?? null;
        setSelectedCountry(defaultTarget);
      })
      .catch(() => {
        // Fallback handled cleanly
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <BrowserRouter>
      <ScrollToTop />
      <div className="min-h-screen bg-[#090A0C] text-[#F2F3F0]">
        <MonarchTopBar onOpenCommand={() => setCommandOpen(true)} />

        <CommandPalette
          open={commandOpen}
          onClose={() => setCommandOpen(false)}
          countries={wti?.countries ?? []}
          onSelectCountry={setSelectedCountry}
        />

        <Routes>
          <Route
            path="/"
            element={
              <HomePage
                wti={wti}
                selectedCountry={selectedCountry}
                onSelectCountry={setSelectedCountry}
              />
            }
          />
          <Route path="/systems" element={<SystemsPage />} />
          <Route path="/systems/:slug" element={<SystemRouterPage />} />
          <Route
            path="/the-keep"
            element={
              <KeepPage
                wti={wti}
                mena={mena}
                bnti={bnti}
                selectedCountry={selectedCountry}
                onSelectCountry={setSelectedCountry}
              />
            }
          />
          <Route path="/integrity" element={<IntegrityPage />} />
          {/* Seamless redirects from legacy monarchcastle.com routes */}
          <Route path="/products/*" element={<Navigate to="/systems" replace />} />
          <Route path="/datasets/*" element={<Navigate to="/systems" replace />} />
          <Route path="/platform/*" element={<Navigate to="/the-keep" replace />} />
          <Route path="/methodology/*" element={<Navigate to="/integrity" replace />} />
          <Route path="/trust/*" element={<Navigate to="/integrity" replace />} />
          <Route path="/company/*" element={<Navigate to="/integrity" replace />} />
          <Route path="/sdcofa/wti/*" element={<Navigate to="/systems/wti" replace />} />
          <Route path="/sdcofa/mena/*" element={<Navigate to="/systems/mena" replace />} />
          <Route path="/sdcofa/bnti/*" element={<Navigate to="/systems/bnti" replace />} />
          <Route path="/sdcofa/election/*" element={<Navigate to="/systems/election" replace />} />
          <Route path="/sdcofa/georisk/*" element={<Navigate to="/systems/georisk" replace />} />
          <Route
            path="*"
            element={
              <HomePage
                wti={wti}
                selectedCountry={selectedCountry}
                onSelectCountry={setSelectedCountry}
              />
            }
          />
        </Routes>
      </div>
    </BrowserRouter>
  );
}
