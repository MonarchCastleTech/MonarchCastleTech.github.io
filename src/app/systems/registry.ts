import { lazy, type ComponentType, type LazyExoticComponent } from 'react';

export const SYSTEM_APPS: Record<string, LazyExoticComponent<ComponentType>> = {
  // Group 1: Geopolitics & Threat (5)
  wti: lazy(() => import('./geopolitics/WtiApp')),
  mena: lazy(() => import('./geopolitics/MenaApp')),
  bnti: lazy(() => import('./geopolitics/BntiApp')),
  election: lazy(() => import('./geopolitics/ElectionApp')),
  georisk: lazy(() => import('./geopolitics/GeoRiskApp')),

  // Group 2: Maritime & Energy (5)
  'caspian-black-sea-monitor': lazy(() => import('./maritime/CbsmApp')),
  'mena-energy-flow': lazy(() => import('./maritime/MenaEnergyApp')),
  'port-congestion-pulse': lazy(() => import('./maritime/PortCongestionApp')),
  'nuclear-energy-intelligence': lazy(() => import('./maritime/NuclearEnergyApp')),
  esgmap: lazy(() => import('./maritime/EsgMapApp')),

  // Group 3: Economics, Finance & Supply Chain (6)
  econmap: lazy(() => import('./economics/EconMapApp')),
  macrointel: lazy(() => import('./economics/MacroIntelApp')),
  supplychain: lazy(() => import('./economics/SupplyChainApp')),
  'tr-economic-sentiment': lazy(() => import('./economics/TrSentimentApp')),
  'cloudy-shiny': lazy(() => import('./economics/CloudyShinyApp')),
  'monarch-signal': lazy(() => import('./economics/MonarchSignalApp')),

  // Group 4: Defense, Signal & Specialized (4)
  'defense-procurement': lazy(() => import('./defense/DefenseProcurementApp')),
  'milcodec-receiver': lazy(() => import('./defense/MilcodecApp')),
  'superlig-forecast': lazy(() => import('./defense/SuperligApp')),
  prepturk: lazy(() => import('./defense/PrepTurkApp')),

  // Group 5: SDCofA Signal Intelligence Wires (5)
  'climate-security-index': lazy(() => import('./signals/ClimateSecurityApp')),
  'conflict-early-warning': lazy(() => import('./signals/ConflictWarningApp')),
  'cyber-exposure-map': lazy(() => import('./signals/CyberThreatApp')),
  'nuclear-proliferation-watch': lazy(() => import('./signals/NuclearPolicyApp')),
  'sanctions-exposure-index': lazy(() => import('./signals/SanctionsApp')),
};
