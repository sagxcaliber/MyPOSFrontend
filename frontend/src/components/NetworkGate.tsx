import { useEffect, useState, type ReactNode } from 'react';
import { Network } from '@capacitor/network';
import { WifiOff } from 'lucide-react';
import { isNativeApp } from '../utils/native';

/** In the native app, blocks the UI with a full-screen message while the device is offline. */
export function NetworkGate({ children }: { children: ReactNode }) {
  const [online, setOnline] = useState(true);

  useEffect(() => {
    if (!isNativeApp) return;
    let cancelled = false;
    let remove: (() => void) | undefined;

    Network.getStatus().then((s) => { if (!cancelled) setOnline(s.connected); });
    Network.addListener('networkStatusChange', (s) => setOnline(s.connected)).then((h) => {
      if (cancelled) void h.remove();
      else remove = () => void h.remove();
    });

    return () => { cancelled = true; remove?.(); };
  }, []);

  if (online) return <>{children}</>;

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-900 p-6 text-center">
      <div className="space-y-4 max-w-xs">
        <WifiOff className="w-14 h-14 text-slate-400 mx-auto" />
        <h1 className="text-xl font-bold text-white">No internet connection</h1>
        <p className="text-slate-400 text-sm">MunimJiPos needs internet to work. It will resume automatically when you are back online.</p>
      </div>
    </div>
  );
}
