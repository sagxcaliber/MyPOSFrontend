import { useState } from 'react';
import { useStore } from '../store/useStore';
import { pickDailyLine } from '../utils/dailyLines';
import { RecentOrders, greeting } from './Dashboard';

/** All open orders, shown as the same ticket cards as the Dashboard. */
export function OpenOrders() {
  const currentStaff = useStore((s) => s.currentStaff);
  const firstName = currentStaff?.full_name?.trim().split(/\s+/)[0] ?? '';
  // A new quote or food fact each time the screen opens.
  const [dailyLine] = useState(pickDailyLine);

  return (
    <div className="h-full overflow-y-auto">
      <div className="px-4 md:px-6 py-4 border-b border-slate-100 bg-white sticky top-0 z-10">
        <h1 className="text-lg md:text-xl font-semibold text-slate-800 truncate">
          👋 {greeting()}{firstName ? `, ${firstName}` : ''} 😊
        </h1>
        <p className="mt-0.5 text-[11px] md:text-xs leading-snug italic text-slate-400">{dailyLine.text}</p>
      </div>
      <div className="p-4 md:p-6">
        <RecentOrders limit={25} returnTo="/open-orders" showPrices />
      </div>
    </div>
  );
}
