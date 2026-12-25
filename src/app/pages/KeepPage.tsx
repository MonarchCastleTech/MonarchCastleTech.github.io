import { KeepWorkspace } from '../components/KeepWorkspace';
import type { CountryReading, NormalizedFeed } from '../lib/dataIntegrity';

interface KeepPageProps {
  wti: NormalizedFeed | null;
  mena: NormalizedFeed | null;
  bnti: NormalizedFeed | null;
  selectedCountry: CountryReading | null;
  onSelectCountry: (country: CountryReading) => void;
}

export function KeepPage({
  wti,
  mena,
  bnti,
  selectedCountry,
  onSelectCountry,
}: KeepPageProps) {
  return (
    <main className="min-h-screen bg-[#0B0D10] pt-16">
      <KeepWorkspace
        wti={wti}
        mena={mena}
        bnti={bnti}
        selectedCountry={selectedCountry}
        onFocusCountry={onSelectCountry}
      />
    </main>
  );
}
