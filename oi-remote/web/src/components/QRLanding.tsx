import React, { useEffect, useState } from 'react';
import QRCodeStylized from 'qrcode.react';
import { FiRefreshCw, FiWifi, FiZap } from 'react-icons/fi';

interface QRLandingProps {
  onTokenAndUrlReceived: (wsUrl: string, token: string) => void;
  onStartDemo: () => void;
  initialPairingUrl?: string;
}

const QRLanding: React.FC<QRLandingProps> = ({
  onTokenAndUrlReceived,
  onStartDemo,
  initialPairingUrl,
}) => {
  const [pairingUrl, setPairingUrl] = useState<string | null>(initialPairingUrl || null);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(!initialPairingUrl);
  const [manualUrl, setManualUrl] = useState('');

  const gatewayHttpUrl = `${window.location.protocol}//${window.location.hostname}:3333`;

  const fetchPairingUrl = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const response = await fetch(`${gatewayHttpUrl}/pair/url`);
      if (!response.ok) {
        throw new Error(`Failed to fetch pairing URL: ${response.status} ${response.statusText}`);
      }
      const url = await response.text();
      setPairingUrl(url.trim());
    } catch (err: unknown) {
      const message =
        err instanceof Error
          ? err.message
          : 'Could not connect to the desktop gateway. Ensure it is running.';
      setError(message);
      setPairingUrl(null);
    }
    setIsLoading(false);
  };

  useEffect(() => {
    if (initialPairingUrl) return;
    fetchPairingUrl();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialPairingUrl]);

  useEffect(() => {
    if (!pairingUrl) return;
    try {
      const url = new URL(pairingUrl);
      const token = url.searchParams.get('token');
      if (token) {
        onTokenAndUrlReceived(pairingUrl, token);
      }
    } catch {
      setError('Received an invalid pairing URL from the gateway.');
    }
  }, [pairingUrl, onTokenAndUrlReceived]);

  const handleManualConnect = (e: React.FormEvent) => {
    e.preventDefault();
    const value = manualUrl.trim();
    if (!value) return;
    try {
      const url = new URL(value);
      const token = url.searchParams.get('token');
      if (!token) {
        setError('URL must include a token query parameter.');
        return;
      }
      onTokenAndUrlReceived(value, token);
    } catch {
      setError('Invalid WebSocket URL.');
    }
  };

  return (
    <div className="relative min-h-screen flex flex-col items-center justify-center px-5 py-10 overflow-hidden">
      <div className="app-atmosphere app-atmosphere--landing" aria-hidden="true" />

      <div className="relative z-10 w-full max-w-md animate-rise">
        <div className="text-center mb-8">
          <p className="text-[11px] uppercase tracking-[0.28em] text-teal-400 mb-3">OI Remote</p>
          <h1 className="font-display text-4xl sm:text-5xl text-stone-50 leading-tight mb-3">
            Control your desktop
          </h1>
          <p className="text-stone-400 text-sm leading-relaxed">
            Pair with the local gateway, or open demo mode to see streamed generation without a
            desktop agent.
          </p>
        </div>

        <div className="rounded-3xl border border-white/10 bg-[#141a20]/85 backdrop-blur-xl p-6 shadow-2xl">
          {isLoading && (
            <div className="flex flex-col items-center py-8 gap-4">
              <div className="w-12 h-12 border-2 border-teal-400/30 border-t-teal-400 rounded-full animate-spin" />
              <p className="text-stone-300 text-sm">Looking for desktop gateway…</p>
            </div>
          )}

          {!isLoading && error && (
            <div className="mb-5 rounded-2xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-100">
              <p className="font-medium mb-1">Gateway offline</p>
              <p className="text-rose-200/80 text-xs leading-relaxed">{error}</p>
            </div>
          )}

          {!isLoading && pairingUrl && (
            <div className="text-center mb-6">
              <div className="inline-block p-3 bg-white rounded-2xl shadow-md mb-4">
                <QRCodeStylized
                  value={pairingUrl}
                  size={180}
                  level="M"
                  fgColor="#0f1419"
                  bgColor="#FFFFFF"
                />
              </div>
              <p className="text-xs text-stone-500 break-all font-mono bg-black/30 rounded-lg px-2 py-2">
                {pairingUrl}
              </p>
            </div>
          )}

          <button
            type="button"
            onClick={onStartDemo}
            className="w-full flex items-center justify-center gap-2 rounded-2xl bg-teal-600 hover:bg-teal-500 text-white font-medium py-3.5 transition-colors mb-3"
          >
            <FiZap size={18} />
            Try demo generation
          </button>

          <button
            type="button"
            onClick={fetchPairingUrl}
            className="w-full flex items-center justify-center gap-2 rounded-2xl border border-white/15 bg-white/5 hover:bg-white/10 text-stone-200 font-medium py-3 transition-colors mb-5"
          >
            <FiRefreshCw size={16} />
            Retry gateway pairing
          </button>

          <form onSubmit={handleManualConnect} className="space-y-2">
            <label className="text-[11px] uppercase tracking-wider text-stone-500 flex items-center gap-1.5">
              <FiWifi size={12} /> Paste pairing URL
            </label>
            <div className="flex gap-2">
              <input
                value={manualUrl}
                onChange={(e) => setManualUrl(e.target.value)}
                placeholder="ws://192.168.x.x:3333/ws?token=…"
                className="flex-1 rounded-xl bg-black/30 border border-white/10 px-3 py-2.5 text-sm text-stone-100 placeholder-stone-600 focus:outline-none focus:border-teal-500/50"
              />
              <button
                type="submit"
                className="rounded-xl px-4 py-2.5 bg-stone-100 text-stone-900 text-sm font-medium hover:bg-white transition-colors"
              >
                Connect
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};

export default QRLanding;
