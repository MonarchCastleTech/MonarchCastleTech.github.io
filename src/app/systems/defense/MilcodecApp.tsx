import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Copy,
  KeyRound,
  Lock,
  Pause,
  Play,
  Radio,
  RotateCcw,
  ShieldCheck,
  Terminal,
  Unlock,
  Zap,
} from 'lucide-react';
import { useSystemData } from '../../hooks/useSystemData';
import { SystemSubHeader } from '../../components/viz/SystemHeaderBar';
import { formatUtcStamp } from '../../lib/dataIntegrity';

interface SamplePacket {
  id: string;
  bandMhz: number;
  modulation: string;
  snrDb: number;
  timestamp: string;
  callsign: string;
  plaintext: string;
}

interface MilcodecPayload {
  slug: string;
  integrity: {
    status: string;
    syncedAt: string;
    scopeNote: string;
  };
  demoKey: string;
  samplePackets: SamplePacket[];
}

interface EncodedFrame {
  bytes: Uint8Array;
  hex: string;
  base64: string;
  crcHex: string;
  payloadLength: number;
}

interface DecodedResult {
  validFrame: boolean;
  preambleOk: boolean;
  lengthOk: boolean;
  crcOk: boolean;
  expectedCrcHex: string;
  receivedCrcHex: string;
  version: number | null;
  payloadLength: number;
  rawBytesLength: number;
  plaintext: string;
  errorReason: string | null;
}

const PREAMBLE_0 = 0xaa;
const PREAMBLE_1 = 0x55;
const PROTOCOL_VERSION = 0x01;

function crc16Ccitt(bytes: Uint8Array): number {
  let crc = 0xffff;
  for (let i = 0; i < bytes.length; i += 1) {
    crc ^= bytes[i] << 8;
    for (let bit = 0; bit < 8; bit += 1) {
      if ((crc & 0x8000) !== 0) {
        crc = ((crc << 1) ^ 0x1021) & 0xffff;
      } else {
        crc = (crc << 1) & 0xffff;
      }
    }
  }
  return crc & 0xffff;
}

function xorCipher(input: Uint8Array, keyStr: string): Uint8Array {
  const keyBytes = new TextEncoder().encode(keyStr.length > 0 ? keyStr : '0');
  const out = new Uint8Array(input.length);
  for (let i = 0; i < input.length; i += 1) {
    out[i] = input[i] ^ keyBytes[i % keyBytes.length];
  }
  return out;
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0').toUpperCase())
    .join(' ');
}

function hexToBytes(hexStr: string): Uint8Array | null {
  const clean = hexStr.replace(/[^0-9a-fA-F]/g, '');
  if (clean.length === 0 || clean.length % 2 !== 0) return null;
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i += 1) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function bytesToBase64(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i += 1) {
    bin += String.fromCharCode(bytes[i]);
  }
  return btoa(bin);
}

function base64ToBytes(b64: string): Uint8Array | null {
  try {
    const clean = b64.trim();
    if (!clean) return null;
    const bin = atob(clean);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i += 1) {
      out[i] = bin.charCodeAt(i);
    }
    return out;
  } catch {
    return null;
  }
}

function encodePacket(plaintext: string, key: string): EncodedFrame {
  const plainBytes = new TextEncoder().encode(plaintext);
  const cipherBytes = xorCipher(plainBytes, key);
  const len = cipherBytes.length;

  const body = new Uint8Array(5 + len);
  body[0] = PREAMBLE_0;
  body[1] = PREAMBLE_1;
  body[2] = PROTOCOL_VERSION;
  body[3] = (len >> 8) & 0xff;
  body[4] = len & 0xff;
  body.set(cipherBytes, 5);

  const crc = crc16Ccitt(body);
  const frame = new Uint8Array(body.length + 2);
  frame.set(body, 0);
  frame[body.length] = (crc >> 8) & 0xff;
  frame[body.length + 1] = crc & 0xff;

  return {
    bytes: frame,
    hex: bytesToHex(frame),
    base64: bytesToBase64(frame),
    crcHex: crc.toString(16).padStart(4, '0').toUpperCase(),
    payloadLength: len,
  };
}

function decodePacket(rawInput: string, mode: 'HEX' | 'BASE64', key: string): DecodedResult {
  const bytes = mode === 'HEX' ? hexToBytes(rawInput) : base64ToBytes(rawInput);
  if (!bytes || bytes.length < 7) {
    return {
      validFrame: false,
      preambleOk: false,
      lengthOk: false,
      crcOk: false,
      expectedCrcHex: '----',
      receivedCrcHex: '----',
      version: null,
      payloadLength: 0,
      rawBytesLength: bytes ? bytes.length : 0,
      plaintext: '',
      errorReason:
        mode === 'HEX'
          ? 'Invalid hexadecimal input or frame shorter than 7-byte minimum.'
          : 'Invalid Base64 wire frame or frame shorter than 7-byte minimum.',
    };
  }

  const preambleOk = bytes[0] === PREAMBLE_0 && bytes[1] === PREAMBLE_1;
  const version = bytes[2];
  const declaredLen = (bytes[3] << 8) | bytes[4];
  const lengthOk = bytes.length === 5 + declaredLen + 2;

  const bodyEnd = Math.max(5, bytes.length - 2);
  const body = bytes.slice(0, bodyEnd);
  const expectedCrc = crc16Ccitt(body);
  const receivedCrc = (bytes[bytes.length - 2] << 8) | bytes[bytes.length - 1];
  const crcOk = expectedCrc === receivedCrc;

  const cipherSlice = bytes.slice(5, bodyEnd);
  const decryptedBytes = xorCipher(cipherSlice, key);
  const plaintext = new TextDecoder('utf-8', { fatal: false }).decode(decryptedBytes);

  let errorReason: string | null = null;
  if (!preambleOk) errorReason = 'Sync preamble mismatch (expected 0xAA 0x55).';
  else if (!lengthOk)
    errorReason = `Length field (${declaredLen}B) disagrees with received frame (${bytes.length - 7}B payload).`;
  else if (!crcOk) errorReason = 'CRC-16/CCITT checksum failed — frame bit error detected.';

  return {
    validFrame: preambleOk && lengthOk && crcOk,
    preambleOk,
    lengthOk,
    crcOk,
    expectedCrcHex: expectedCrc.toString(16).padStart(4, '0').toUpperCase(),
    receivedCrcHex: receivedCrc.toString(16).padStart(4, '0').toUpperCase(),
    version,
    payloadLength: cipherSlice.length,
    rawBytesLength: bytes.length,
    plaintext,
    errorReason,
  };
}

function formatHexDumpRows(bytes: Uint8Array): Array<{
  offset: string;
  cells: Array<{ hex: string; role: 'preamble' | 'header' | 'payload' | 'crc' }>;
  ascii: string;
}> {
  const rows: Array<{
    offset: string;
    cells: Array<{ hex: string; role: 'preamble' | 'header' | 'payload' | 'crc' }>;
    ascii: string;
  }> = [];

  for (let offset = 0; offset < bytes.length; offset += 16) {
    const slice = bytes.slice(offset, offset + 16);
    const cells = Array.from(slice).map((b, i) => {
      const idx = offset + i;
      let role: 'preamble' | 'header' | 'payload' | 'crc' = 'payload';
      if (idx < 2) role = 'preamble';
      else if (idx < 5) role = 'header';
      else if (idx >= bytes.length - 2) role = 'crc';
      return {
        hex: b.toString(16).padStart(2, '0').toUpperCase(),
        role,
      };
    });
    const ascii = Array.from(slice)
      .map((b) => (b >= 32 && b <= 126 ? String.fromCharCode(b) : '.'))
      .join('');
    rows.push({
      offset: offset.toString(16).padStart(4, '0').toUpperCase(),
      cells,
      ascii,
    });
  }
  return rows;
}

function spectralColor(norm: number): [number, number, number] {
  const v = Math.max(0, Math.min(1, norm));
  if (v < 0.25) {
    const t = v / 0.25;
    return [Math.round(9 + t * 10), Math.round(11 + t * 24), Math.round(15 + t * 34)];
  }
  if (v < 0.55) {
    const t = (v - 0.25) / 0.3;
    return [Math.round(19 + t * 35), Math.round(35 + t * 88), Math.round(49 + t * 55)];
  }
  if (v < 0.82) {
    const t = (v - 0.55) / 0.27;
    return [Math.round(54 + t * 158), Math.round(123 + t * 48), Math.round(104 - t * 42)];
  }
  const t = (v - 0.82) / 0.18;
  return [Math.round(212 + t * 32), Math.round(171 + t * 65), Math.round(62 + t * 130)];
}

export default function MilcodecApp() {
  const { data, loading, error } = useSystemData<MilcodecPayload>('milcodec-receiver');
  const [selectedPacketId, setSelectedPacketId] = useState<string>('PKT-ALPHA-01');
  const [sharedKey, setSharedKey] = useState<string>('MONARCH-DEMO-KEY-2026');
  const [txPlaintext, setTxPlaintext] = useState<string>('');
  const [rxInput, setRxInput] = useState<string>('');
  const [rxMode, setRxMode] = useState<'HEX' | 'BASE64'>('BASE64');
  const [isRunning, setIsRunning] = useState<boolean>(true);
  const [peakHoldEnabled, setPeakHoldEnabled] = useState<boolean>(true);
  const [copiedFlag, setCopiedFlag] = useState<'HEX' | 'BASE64' | null>(null);
  const [reducedMotion, setReducedMotion] = useState<boolean>(false);

  const spectrumCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const waterfallCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const peakBinsRef = useRef<Float32Array>(new Float32Array(256).fill(-110));
  const phaseRef = useRef<number>(0);

  // Respect prefers-reduced-motion on mount
  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    if (mq.matches) {
      setReducedMotion(true);
      setIsRunning(false);
    }
    const onChange = (ev: MediaQueryListEvent) => {
      setReducedMotion(ev.matches);
      if (ev.matches) setIsRunning(false);
    };
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  // Initialize from payload once loaded
  useEffect(() => {
    if (!data) return;
    setSharedKey(data.demoKey);
    const first = data.samplePackets[0];
    if (first) {
      setSelectedPacketId(first.id);
      setTxPlaintext(first.plaintext);
      const encoded = encodePacket(first.plaintext, data.demoKey);
      setRxInput(encoded.base64);
      setRxMode('BASE64');
    }
  }, [data]);

  const activePacket = useMemo<SamplePacket | null>(() => {
    if (!data) return null;
    return data.samplePackets.find((p) => p.id === selectedPacketId) ?? data.samplePackets[0] ?? null;
  }, [data, selectedPacketId]);

  const txEncoded = useMemo(() => encodePacket(txPlaintext, sharedKey), [txPlaintext, sharedKey]);
  const txDumpRows = useMemo(() => formatHexDumpRows(txEncoded.bytes), [txEncoded.bytes]);
  const rxDecoded = useMemo(
    () => decodePacket(rxInput, rxMode, sharedKey),
    [rxInput, rxMode, sharedKey],
  );

  // Reset peak hold whenever active RF packet changes
  useEffect(() => {
    peakBinsRef.current.fill(-110);
  }, [selectedPacketId]);

  // Live HTML5 Canvas FFT Spectrum + Waterfall Analyzer
  useEffect(() => {
    if (!activePacket) return;
    const specCanvas = spectrumCanvasRef.current;
    const wfCanvas = waterfallCanvasRef.current;
    if (!specCanvas || !wfCanvas) return;
    const specCtx = specCanvas.getContext('2d');
    const wfCtx = wfCanvas.getContext('2d');
    if (!specCtx || !wfCtx) return;

    const BINS = 256;
    const bins = new Float32Array(BINS);
    let rafId = 0;
    let lastTime = 0;

    const computeSpectrum = (t: number) => {
      const snr = activePacket.snrDb;
      const noiseFloor = -96;
      const mod = activePacket.modulation.toUpperCase();

      for (let i = 0; i < BINS; i += 1) {
        const u = (i / (BINS - 1)) * 2 - 1; // -1 .. +1 normalized span
        const jitter =
          Math.sin(i * 1.7 + t * 5.2) * 1.4 +
          Math.cos(i * 3.1 - t * 3.7) * 1.1 +
          (Math.sin(i * 11.3 + t * 9.1) * 0.9);
        let db = noiseFloor + jitter;

        if (mod.includes('FSK')) {
          // 433.92 MHz FSK-2: distinct twin mark/space carrier peaks + subtle keying sidebands
          const markShift = -0.14;
          const spaceShift = 0.14;
          const markPower = (snr + 18) * Math.exp(-Math.pow((u - markShift) / 0.042, 2));
          const spacePower = (snr + 16.5) * Math.exp(-Math.pow((u - spaceShift) / 0.042, 2));
          const toggle = 0.85 + 0.15 * Math.sin(t * 7.5);
          const sideLobe = 7 * Math.exp(-Math.pow((Math.abs(u) - 0.34) / 0.07, 2));
          db += markPower * toggle + spacePower * (1.85 - toggle) + sideLobe;
        } else if (mod.includes('GMSK')) {
          // 162.025 MHz GMSK-AIS: narrowband Gaussian marine VHF carrier + adjacent AIS channel burst
          const mainLobe = (snr + 21) * Math.exp(-Math.pow(u / 0.085, 2));
          const burstGate = Math.sin(t * 3.2) > -0.25 ? 1 : 0.45;
          const adjChannel = 12 * burstGate * Math.exp(-Math.pow((u - 0.48) / 0.055, 2));
          db += mainLobe + adjChannel;
        } else {
          // 868.1 MHz LoRa-SF9: flat-topped CSS pedestal + sweeping chirp spike across bandwidth
          const bwHalf = 0.28;
          const pedestal =
            Math.abs(u) < bwHalf
              ? snr + 12 + Math.cos((u / bwHalf) * Math.PI * 0.5) * 4
              : (snr + 10) * Math.exp(-Math.pow((Math.abs(u) - bwHalf) / 0.045, 2));
          const chirpPos = ((t * 0.65) % 1) * (bwHalf * 1.8) - bwHalf * 0.9;
          const chirpPeak = 13 * Math.exp(-Math.pow((u - chirpPos) / 0.025, 2));
          db += pedestal + chirpPeak;
        }

        bins[i] = Math.max(-108, Math.min(-28, db));
        if (bins[i] > peakBinsRef.current[i]) {
          peakBinsRef.current[i] = bins[i];
        } else if (peakHoldEnabled) {
          peakBinsRef.current[i] = Math.max(bins[i], peakBinsRef.current[i] - 0.04);
        }
      }
    };

    const drawFrame = (t: number) => {
      computeSpectrum(t);

      const sw = specCanvas.width;
      const sh = specCanvas.height;
      specCtx.fillStyle = '#07090C';
      specCtx.fillRect(0, 0, sw, sh);

      // Grid lines
      specCtx.strokeStyle = 'rgba(255,255,255,0.06)';
      specCtx.lineWidth = 1;
      for (let row = 1; row < 5; row += 1) {
        const y = (sh / 5) * row;
        specCtx.beginPath();
        specCtx.moveTo(0, y);
        specCtx.lineTo(sw, y);
        specCtx.stroke();
      }
      for (let col = 1; col < 8; col += 1) {
        const x = (sw / 8) * col;
        specCtx.beginPath();
        specCtx.moveTo(x, 0);
        specCtx.lineTo(x, sh);
        specCtx.stroke();
      }

      // Center frequency reticle
      specCtx.strokeStyle = 'rgba(212,148,58,0.45)';
      specCtx.setLineDash([4, 4]);
      specCtx.beginPath();
      specCtx.moveTo(sw / 2, 0);
      specCtx.lineTo(sw / 2, sh);
      specCtx.stroke();
      specCtx.setLineDash([]);

      const dbToY = (db: number) => {
        const norm = (db - -110) / (-25 - -110);
        return sh - Math.max(0, Math.min(1, norm)) * (sh - 18) - 8;
      };

      // Peak hold trace
      if (peakHoldEnabled) {
        specCtx.strokeStyle = 'rgba(212,148,58,0.65)';
        specCtx.lineWidth = 1.25;
        specCtx.beginPath();
        for (let i = 0; i < BINS; i += 1) {
          const x = (i / (BINS - 1)) * sw;
          const y = dbToY(peakBinsRef.current[i]);
          if (i === 0) specCtx.moveTo(x, y);
          else specCtx.lineTo(x, y);
        }
        specCtx.stroke();
      }

      // Filled FFT spectrum area
      specCtx.beginPath();
      for (let i = 0; i < BINS; i += 1) {
        const x = (i / (BINS - 1)) * sw;
        const y = dbToY(bins[i]);
        if (i === 0) specCtx.moveTo(x, y);
        else specCtx.lineTo(x, y);
      }
      specCtx.lineTo(sw, sh);
      specCtx.lineTo(0, sh);
      specCtx.closePath();
      const grad = specCtx.createLinearGradient(0, 0, 0, sh);
      grad.addColorStop(0, 'rgba(92,163,116,0.34)');
      grad.addColorStop(1, 'rgba(92,163,116,0.02)');
      specCtx.fillStyle = grad;
      specCtx.fill();

      // Main FFT trace
      specCtx.strokeStyle = '#7CC494';
      specCtx.lineWidth = 1.75;
      specCtx.beginPath();
      for (let i = 0; i < BINS; i += 1) {
        const x = (i / (BINS - 1)) * sw;
        const y = dbToY(bins[i]);
        if (i === 0) specCtx.moveTo(x, y);
        else specCtx.lineTo(x, y);
      }
      specCtx.stroke();

      // dBm labels
      specCtx.fillStyle = 'rgba(242,243,240,0.42)';
      specCtx.font = '10px "IBM Plex Mono", monospace';
      specCtx.fillText('-30 dBm', 8, 16);
      specCtx.fillText('-65 dBm', 8, sh / 2 + 4);
      specCtx.fillText('-100 dBm', 8, sh - 10);
      specCtx.fillStyle = 'rgba(230,174,92,0.85)';
      specCtx.fillText(`${activePacket.bandMhz.toFixed(3)} MHz`, sw / 2 + 8, 16);

      // Waterfall scroll down by 2px and paint new top row
      const ww = wfCanvas.width;
      const wh = wfCanvas.height;
      wfCtx.drawImage(wfCanvas, 0, 0, ww, wh - 2, 0, 2, ww, wh - 2);
      const rowImg = wfCtx.createImageData(ww, 2);
      for (let x = 0; x < ww; x += 1) {
        const binIdx = Math.min(BINS - 1, Math.floor((x / ww) * BINS));
        const norm = (bins[binIdx] - -104) / (-35 - -104);
        const [r, g, b] = spectralColor(norm);
        for (let py = 0; py < 2; py += 1) {
          const idx = (py * ww + x) * 4;
          rowImg.data[idx] = r;
          rowImg.data[idx + 1] = g;
          rowImg.data[idx + 2] = b;
          rowImg.data[idx + 3] = 255;
        }
      }
      wfCtx.putImageData(rowImg, 0, 0);
    };

    // Prime waterfall with initial history rows so even paused/reduced-motion looks sharp
    wfCtx.fillStyle = '#07090C';
    wfCtx.fillRect(0, 0, wfCanvas.width, wfCanvas.height);
    for (let step = 0; step < 36; step += 1) {
      drawFrame(phaseRef.current + step * 0.08);
    }

    if (!isRunning) return;

    const tick = (now: number) => {
      if (now - lastTime >= 42) {
        phaseRef.current += 0.065;
        drawFrame(phaseRef.current);
        lastTime = now;
      }
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);

    return () => cancelAnimationFrame(rafId);
  }, [activePacket, isRunning, peakHoldEnabled]);

  const handleSelectPacket = (pkt: SamplePacket) => {
    setSelectedPacketId(pkt.id);
    setTxPlaintext(pkt.plaintext);
    const enc = encodePacket(pkt.plaintext, sharedKey);
    setRxInput(rxMode === 'HEX' ? enc.hex : enc.base64);
  };

  const handleLoadTxIntoRx = (targetMode: 'HEX' | 'BASE64') => {
    setRxMode(targetMode);
    setRxInput(targetMode === 'HEX' ? txEncoded.hex : txEncoded.base64);
  };

  const handleInjectBitError = () => {
    const bytes = new Uint8Array(txEncoded.bytes);
    if (bytes.length > 6) {
      bytes[5] ^= 0x01; // Flip 1 bit in ciphertext payload so CRC-16 fails
    }
    setRxMode('HEX');
    setRxInput(bytesToHex(bytes));
  };

  const handleCopy = (kind: 'HEX' | 'BASE64') => {
    const text = kind === 'HEX' ? txEncoded.hex : txEncoded.base64;
    if (navigator.clipboard) {
      void navigator.clipboard.writeText(text);
    }
    setCopiedFlag(kind);
    window.setTimeout(() => setCopiedFlag(null), 1600);
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#090A0C] pt-16 text-[#F2F3F0]">
        <SystemSubHeader slug="milcodec-receiver" />
        <div className="mx-auto max-w-[1440px] px-5 py-20 sm:px-8 lg:px-10">
          <div className="border border-white/12 bg-[#0E1014] p-8 font-mono text-xs text-white/55 uppercase">
            INITIALIZING MILCODEC RF RECEIVER WORKBENCH...
          </div>
        </div>
      </div>
    );
  }

  if (error || !data || !activePacket) {
    return (
      <div className="min-h-screen bg-[#090A0C] pt-16 text-[#F2F3F0]">
        <SystemSubHeader slug="milcodec-receiver" />
        <div className="mx-auto max-w-[1440px] px-5 py-20 sm:px-8 lg:px-10">
          <div className="border border-[#D44B4B]/45 bg-[#D44B4B]/10 p-8 font-mono text-xs text-[#E87A7A] uppercase">
            RECEIVER PAYLOAD ERROR // {error ?? 'NO SAMPLE FRAMES AVAILABLE'}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-tactical-grid min-h-screen bg-[#090A0C] pt-16 pb-20 text-[#F2F3F0]">
      <SystemSubHeader
        slug="milcodec-receiver"
        rightSlot={
          <span className="text-white/50">
            DEMO KEY ACTIVE · SYNC {formatUtcStamp(data.integrity.syncedAt)}
          </span>
        }
      />

      <main className="mx-auto max-w-[1440px] space-y-6 px-5 pt-6 sm:px-8 lg:px-10">
        {/* SCOPE HEADER + SAMPLE PACKET TUNER BAR */}
        <section className="reticle-frame border border-white/12 bg-[#0E1014] p-5">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-4">
            <div>
              <div className="flex items-center gap-2 font-mono text-[10.5px] text-[#7CC494] uppercase">
                <Radio className="h-3.5 w-3.5" />
                <span>RF SIGNAL &amp; PACKET DECODER WORKBENCH // LOCAL BROWSER DSP</span>
              </div>
              <h1 className="mt-1 text-2xl font-semibold tracking-[-0.02em] text-[#F2F3F0]">
                MILCODEC Receiver &amp; Frame Codec
              </h1>
              <p className="mt-1 text-xs text-white/60">{data.integrity.scopeNote}</p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setIsRunning((v) => !v)}
                className="inline-flex h-9 items-center gap-2 border border-white/20 bg-[#090A0C] px-3.5 font-mono text-[11px] text-[#F2F3F0] uppercase hover:border-white/50"
              >
                {isRunning ? <Pause className="h-3.5 w-3.5 text-[#E6AE5C]" /> : <Play className="h-3.5 w-3.5 text-[#7CC494]" />}
                <span>{isRunning ? 'PAUSE FFT' : 'RESUME FFT'}</span>
              </button>
              <button
                type="button"
                onClick={() => setPeakHoldEnabled((v) => !v)}
                className={`inline-flex h-9 items-center gap-2 border px-3 font-mono text-[11px] uppercase ${
                  peakHoldEnabled
                    ? 'border-[#D4943A]/50 bg-[#D4943A]/12 text-[#E6AE5C]'
                    : 'border-white/12 bg-[#090A0C] text-white/50'
                }`}
              >
                <Activity className="h-3.5 w-3.5" />
                <span>PEAK HOLD</span>
              </button>
              <button
                type="button"
                onClick={() => peakBinsRef.current.fill(-110)}
                className="inline-flex h-9 items-center gap-1.5 border border-white/12 bg-[#090A0C] px-3 font-mono text-[11px] text-white/60 uppercase hover:text-white"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>CLEAR PEAK</span>
              </button>
            </div>
          </div>

          {/* 3 SELECTABLE SAMPLE RF PACKETS */}
          <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-3">
            {data.samplePackets.map((pkt) => {
              const isSelected = pkt.id === activePacket.id;
              return (
                <button
                  key={pkt.id}
                  type="button"
                  onClick={() => handleSelectPacket(pkt)}
                  className={`border p-4 text-left transition-colors ${
                    isSelected
                      ? 'border-[#5CA374] bg-[#5CA374]/[0.08]'
                      : 'border-white/12 bg-[#090A0C] hover:border-white/30'
                  }`}
                >
                  <div className="flex items-center justify-between font-mono text-[10.5px] uppercase">
                    <span className={isSelected ? 'text-[#7CC494]' : 'text-white/75'}>
                      {pkt.id}
                    </span>
                    <span className="border border-white/12 px-1.5 py-0.5 text-[9.5px] text-white/65">
                      {pkt.modulation}
                    </span>
                  </div>
                  <div className="mt-2 flex items-baseline justify-between font-mono">
                    <span className="text-xl font-semibold tabular-nums text-[#F2F3F0]">
                      {pkt.bandMhz} <span className="text-xs font-normal text-white/50">MHz</span>
                    </span>
                    <span className="text-xs tabular-nums text-[#7CC494]">
                      SNR +{pkt.snrDb.toFixed(1)} dB
                    </span>
                  </div>
                  <div className="mt-2 flex items-center justify-between font-mono text-[10px] text-white/45">
                    <span>{pkt.callsign}</span>
                    <span className="tabular-nums">{pkt.timestamp}</span>
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* LIVE HTML5 CANVAS FFT SPECTRUM + WATERFALL ANALYZER */}
        <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="border border-white/12 bg-[#0E1014] p-5 lg:col-span-9">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2 font-mono text-[10.5px] uppercase">
              <div className="flex items-center gap-2 text-white/75">
                <span
                  className={`h-2 w-2 ${isRunning ? 'bg-[#5CA374]' : 'bg-[#D4943A]'}`}
                />
                <span>
                  LIVE FFT SPECTRUM &amp; WATERFALL // CENTER {activePacket.bandMhz.toFixed(3)} MHz
                  ({activePacket.modulation})
                </span>
              </div>
              <span className="text-white/45">
                {reducedMotion
                  ? 'REDUCED-MOTION STATIC SNAPSHOT (CLICK RESUME TO ANIMATE)'
                  : isRunning
                    ? '256-BIN REALTIME SWEEP · SPAN ±25 kHz'
                    : 'SWEEP PAUSED'}
              </span>
            </div>

            <div className="space-y-2 border border-white/12 bg-[#07090C] p-2">
              <canvas
                ref={spectrumCanvasRef}
                width={920}
                height={220}
                className="block h-[210px] w-full"
              />
              <div className="flex items-center justify-between border-y border-white/10 px-2 py-1 font-mono text-[9.5px] text-white/45 tabular-nums uppercase">
                <span>{(activePacket.bandMhz - 0.025).toFixed(3)} MHz</span>
                <span>{(activePacket.bandMhz - 0.0125).toFixed(3)} MHz</span>
                <span className="text-[#E6AE5C]">{activePacket.bandMhz.toFixed(3)} MHz</span>
                <span>{(activePacket.bandMhz + 0.0125).toFixed(3)} MHz</span>
                <span>{(activePacket.bandMhz + 0.025).toFixed(3)} MHz</span>
              </div>
              <canvas
                ref={waterfallCanvasRef}
                width={920}
                height={150}
                className="block h-[145px] w-full"
              />
            </div>
          </div>

          {/* TUNER TELEMETRY SIDEBAR */}
          <div className="flex flex-col justify-between border border-white/12 bg-[#0E1014] p-5 lg:col-span-3">
            <div className="space-y-4">
              <div className="border-b border-white/10 pb-3 font-mono text-[10.5px] text-white/60 uppercase">
                TUNED CARRIER METADATA
              </div>
              <div className="space-y-2.5 font-mono text-xs">
                <div className="flex justify-between border-b border-white/[0.06] pb-2">
                  <span className="text-white/45">PACKET ID</span>
                  <span className="text-[#7CC494]">{activePacket.id}</span>
                </div>
                <div className="flex justify-between border-b border-white/[0.06] pb-2">
                  <span className="text-white/45">CALLSIGN</span>
                  <span className="text-[#F2F3F0]">{activePacket.callsign}</span>
                </div>
                <div className="flex justify-between border-b border-white/[0.06] pb-2">
                  <span className="text-white/45">CARRIER</span>
                  <span className="tabular-nums text-[#F2F3F0]">
                    {activePacket.bandMhz.toFixed(3)} MHz
                  </span>
                </div>
                <div className="flex justify-between border-b border-white/[0.06] pb-2">
                  <span className="text-white/45">MODULATION</span>
                  <span className="text-[#E6AE5C]">{activePacket.modulation}</span>
                </div>
                <div className="flex justify-between border-b border-white/[0.06] pb-2">
                  <span className="text-white/45">MEASURED SNR</span>
                  <span className="tabular-nums text-[#7CC494]">+{activePacket.snrDb.toFixed(1)} dB</span>
                </div>
                <div className="flex justify-between border-b border-white/[0.06] pb-2">
                  <span className="text-white/45">TIMESTAMP</span>
                  <span className="tabular-nums text-white/75">{activePacket.timestamp}</span>
                </div>
              </div>
            </div>

            <div className="mt-6 border border-white/10 bg-[#090A0C] p-3.5 font-mono text-[10.5px] text-white/55">
              <div className="text-white/80 uppercase">FRAME STRUCTURE SPEC</div>
              <div className="mt-2 space-y-1">
                <div>
                  <span className="text-[#E6AE5C]">[00–01]</span> Sync Preamble (0xAA 0x55)
                </div>
                <div>
                  <span className="text-[#7A9BB8]">[02–04]</span> Ver (0x01) + Len (uint16)
                </div>
                <div>
                  <span className="text-[#7CC494]">[05..N]</span> Repeating-Key XOR Payload
                </div>
                <div>
                  <span className="text-[#E87A7A]">[N+1..N+2]</span> CRC-16/CCITT (0x1021)
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* SHARED KEY CONTROL BAR */}
        <section className="border border-white/12 bg-[#0E1014] p-5">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-2.5 font-mono text-xs uppercase">
              <KeyRound className="h-4 w-4 text-[#E6AE5C]" />
              <span className="text-white/80">SHARED XOR DEMONSTRATION KEY</span>
            </div>
            <div className="flex flex-1 flex-wrap items-center justify-end gap-2">
              <input
                type="text"
                value={sharedKey}
                onChange={(e) => setSharedKey(e.target.value)}
                aria-label="Shared XOR key"
                className="h-9 min-w-[260px] flex-1 border border-white/20 bg-[#090A0C] px-3 font-mono text-xs text-[#E6AE5C] focus:border-[#E6AE5C] focus:outline-none sm:max-w-md"
              />
              <button
                type="button"
                onClick={() => setSharedKey(data.demoKey)}
                className="inline-flex h-9 items-center gap-1.5 border border-white/15 bg-[#090A0C] px-3 font-mono text-[11px] text-white/70 uppercase hover:border-white/40 hover:text-white"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>RESET DEMO KEY</span>
              </button>
            </div>
          </div>
        </section>

        {/* INTERACTIVE HEX/BASE64 XOR ENCODER & DECODER WORKBENCH */}
        <section className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          {/* TX ENCODER */}
          <div className="border border-white/12 bg-[#0E1014] p-6">
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <div className="flex items-center gap-2 font-mono text-xs uppercase">
                <Lock className="h-4 w-4 text-[#5CA374]" />
                <span className="text-[#F2F3F0]">TX // PACKET ENCODER &amp; HEX INSPECTOR</span>
              </div>
              <span className="font-mono text-[10.5px] text-white/50 tabular-nums">
                {txEncoded.bytes.length}B TOTAL · CRC 0x{txEncoded.crcHex}
              </span>
            </div>

            <div className="mt-4">
              <label className="block font-mono text-[10px] text-white/45 uppercase">
                PLAINTEXT MESSAGE INPUT (UTF-8)
              </label>
              <textarea
                rows={3}
                value={txPlaintext}
                onChange={(e) => setTxPlaintext(e.target.value)}
                placeholder="Type tactical telemetry message to encode..."
                className="mt-1.5 w-full border border-white/15 bg-[#090A0C] p-3 font-mono text-xs text-[#F2F3F0] focus:border-[#5CA374] focus:outline-none"
              />
            </div>

            {/* Action Buttons */}
            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => handleLoadTxIntoRx('BASE64')}
                className="inline-flex h-8 items-center gap-1.5 border border-[#5CA374]/50 bg-[#5CA374]/12 px-3 font-mono text-[10.5px] text-[#7CC494] uppercase hover:bg-[#5CA374]/20"
              >
                <Zap className="h-3.5 w-3.5" />
                <span>SEND BASE64 TO RX</span>
              </button>
              <button
                type="button"
                onClick={() => handleLoadTxIntoRx('HEX')}
                className="inline-flex h-8 items-center gap-1.5 border border-white/15 bg-[#090A0C] px-3 font-mono text-[10.5px] text-white/75 uppercase hover:border-white/40"
              >
                <Terminal className="h-3.5 w-3.5" />
                <span>SEND HEX TO RX</span>
              </button>
              <button
                type="button"
                onClick={handleInjectBitError}
                className="inline-flex h-8 items-center gap-1.5 border border-[#D44B4B]/45 bg-[#D44B4B]/10 px-3 font-mono text-[10.5px] text-[#E87A7A] uppercase hover:bg-[#D44B4B]/20"
              >
                <AlertTriangle className="h-3.5 w-3.5" />
                <span>INJECT 1-BIT ERROR</span>
              </button>
            </div>

            {/* Color-coded Hex Frame Dump */}
            <div className="mt-5">
              <div className="flex items-center justify-between font-mono text-[10px] text-white/45 uppercase">
                <span>FRAMED HEX DUMP</span>
                <button
                  type="button"
                  onClick={() => handleCopy('HEX')}
                  className="inline-flex items-center gap-1 text-white/55 hover:text-white"
                >
                  <Copy className="h-3 w-3" />
                  <span>{copiedFlag === 'HEX' ? 'COPIED HEX' : 'COPY HEX'}</span>
                </button>
              </div>
              <div className="tactical-scroll mt-1.5 max-h-[190px] overflow-y-auto border border-white/10 bg-[#07090C] p-3 font-mono text-[11px] leading-relaxed tabular-nums">
                {txDumpRows.map((row) => (
                  <div key={row.offset} className="flex flex-wrap items-center gap-x-3">
                    <span className="text-white/30">{row.offset}</span>
                    <span className="flex flex-wrap gap-1.5">
                      {row.cells.map((cell, idx) => {
                        const colorClass =
                          cell.role === 'preamble'
                            ? 'text-[#E6AE5C]'
                            : cell.role === 'header'
                              ? 'text-[#7A9BB8]'
                              : cell.role === 'crc'
                                ? 'text-[#E87A7A]'
                                : 'text-[#7CC494]';
                        return (
                          <span key={`${row.offset}-${idx}`} className={colorClass}>
                            {cell.hex}
                          </span>
                        );
                      })}
                    </span>
                    <span className="ml-auto hidden text-white/35 sm:inline">{row.ascii}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Base64 Wire Output */}
            <div className="mt-4">
              <div className="flex items-center justify-between font-mono text-[10px] text-white/45 uppercase">
                <span>BASE64 WIRE PAYLOAD</span>
                <button
                  type="button"
                  onClick={() => handleCopy('BASE64')}
                  className="inline-flex items-center gap-1 text-white/55 hover:text-white"
                >
                  <Copy className="h-3 w-3" />
                  <span>{copiedFlag === 'BASE64' ? 'COPIED BASE64' : 'COPY BASE64'}</span>
                </button>
              </div>
              <div className="mt-1.5 break-all border border-white/10 bg-[#07090C] p-3 font-mono text-[11px] text-white/80">
                {txEncoded.base64}
              </div>
            </div>
          </div>

          {/* RX DECODER */}
          <div className="border border-white/12 bg-[#0E1014] p-6">
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <div className="flex items-center gap-2 font-mono text-xs uppercase">
                <Unlock className="h-4 w-4 text-[#7A9BB8]" />
                <span className="text-[#F2F3F0]">RX // LIVE FRAME DECODER &amp; CRC VERIFIER</span>
              </div>

              <div className="flex border border-white/15 font-mono text-[10px] uppercase">
                <button
                  type="button"
                  onClick={() => {
                    setRxMode('BASE64');
                    setRxInput(txEncoded.base64);
                  }}
                  className={`px-2.5 py-1 ${
                    rxMode === 'BASE64'
                      ? 'bg-[#F2F3F0] font-semibold text-[#090A0C]'
                      : 'bg-[#090A0C] text-white/55'
                  }`}
                >
                  BASE64
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setRxMode('HEX');
                    setRxInput(txEncoded.hex);
                  }}
                  className={`px-2.5 py-1 ${
                    rxMode === 'HEX'
                      ? 'bg-[#F2F3F0] font-semibold text-[#090A0C]'
                      : 'bg-[#090A0C] text-white/55'
                  }`}
                >
                  HEX
                </button>
              </div>
            </div>

            <div className="mt-4">
              <label className="block font-mono text-[10px] text-white/45 uppercase">
                RECEIVED WIRE FRAME ({rxMode})
              </label>
              <textarea
                rows={4}
                value={rxInput}
                onChange={(e) => setRxInput(e.target.value)}
                placeholder={
                  rxMode === 'HEX'
                    ? 'Paste space-separated hex bytes starting with AA 55...'
                    : 'Paste Base64 MILCODEC wire payload...'
                }
                className="mt-1.5 w-full border border-white/15 bg-[#090A0C] p-3 font-mono text-xs text-white/85 focus:border-[#7A9BB8] focus:outline-none"
              />
            </div>

            {/* Verification Gate Badges */}
            <div className="mt-4 grid grid-cols-3 gap-2.5 font-mono text-[10.5px]">
              <div
                className={`border p-2.5 ${
                  rxDecoded.preambleOk
                    ? 'border-[#5CA374]/40 bg-[#5CA374]/10 text-[#7CC494]'
                    : 'border-[#D44B4B]/45 bg-[#D44B4B]/10 text-[#E87A7A]'
                }`}
              >
                <div className="text-[9px] text-white/50 uppercase">SYNC 0xAA55</div>
                <div className="mt-0.5 font-semibold">
                  {rxDecoded.preambleOk ? 'LOCKED' : 'NO SYNC'}
                </div>
              </div>

              <div
                className={`border p-2.5 ${
                  rxDecoded.lengthOk
                    ? 'border-[#5CA374]/40 bg-[#5CA374]/10 text-[#7CC494]'
                    : 'border-[#D44B4B]/45 bg-[#D44B4B]/10 text-[#E87A7A]'
                }`}
              >
                <div className="text-[9px] text-white/50 uppercase">FRAME LENGTH</div>
                <div className="mt-0.5 font-semibold tabular-nums">
                  {rxDecoded.lengthOk
                    ? `${rxDecoded.payloadLength}B OK`
                    : `${rxDecoded.rawBytesLength}B ERR`}
                </div>
              </div>

              <div
                className={`border p-2.5 ${
                  rxDecoded.crcOk
                    ? 'border-[#5CA374]/40 bg-[#5CA374]/10 text-[#7CC494]'
                    : 'border-[#D44B4B]/45 bg-[#D44B4B]/10 text-[#E87A7A]'
                }`}
              >
                <div className="text-[9px] text-white/50 uppercase">CRC-16/CCITT</div>
                <div className="mt-0.5 font-semibold tabular-nums">
                  {rxDecoded.crcOk
                    ? `0x${rxDecoded.receivedCrcHex} OK`
                    : `${rxDecoded.receivedCrcHex}≠${rxDecoded.expectedCrcHex}`}
                </div>
              </div>
            </div>

            {/* Decoded Output Panel */}
            <div className="mt-4 border border-white/12 bg-[#07090C] p-4">
              <div className="flex items-center justify-between font-mono text-[10px] uppercase">
                <span className="inline-flex items-center gap-1.5 text-white/60">
                  {rxDecoded.validFrame ? (
                    <ShieldCheck className="h-3.5 w-3.5 text-[#7CC494]" />
                  ) : (
                    <AlertTriangle className="h-3.5 w-3.5 text-[#E87A7A]" />
                  )}
                  <span>DECODED PLAINTEXT OUTPUT</span>
                </span>
                {rxDecoded.validFrame ? (
                  <span className="inline-flex items-center gap-1 text-[#7CC494]">
                    <CheckCircle2 className="h-3 w-3" />
                    <span>FRAME VERIFIED</span>
                  </span>
                ) : (
                  <span className="text-[#E87A7A]">INTEGRITY ALERT</span>
                )}
              </div>

              {rxDecoded.errorReason && (
                <div className="mt-2.5 border border-[#D44B4B]/40 bg-[#D44B4B]/10 px-3 py-2 font-mono text-[11px] text-[#E87A7A]">
                  {rxDecoded.errorReason}
                </div>
              )}

              <div className="mt-3 min-h-[76px] break-words border border-white/10 bg-[#090A0C] p-3 font-mono text-xs leading-relaxed text-[#F2F3F0]">
                {rxDecoded.plaintext || (
                  <span className="text-white/35">NO DECODABLE PAYLOAD BYTES</span>
                )}
              </div>

              <p className="mt-3 font-mono text-[10px] text-white/40">
                NOTE: CRC-16 validates wire transport integrity over ciphertext. Changing the
                shared key alters XOR decryption output while keeping transport CRC intact.
              </p>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
