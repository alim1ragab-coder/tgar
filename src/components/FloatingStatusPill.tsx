import { useEffect, useState } from 'react';
import { CheckCircle2, Loader2 } from 'lucide-react';
import { ActivityState, subscribeActivity } from '../utils/activityBus';

export function FloatingStatusPill() {
  const [activity, setActivity] = useState<ActivityState | null>(null);

  useEffect(() => {
    return subscribeActivity(setActivity);
  }, []);

  if (!activity) return null;

  const isSuccess = activity.phase === 'success';

  return (
    <div
      role="status"
      aria-live="polite"
      className="pointer-events-none fixed bottom-20 left-1/2 z-[90] w-max max-w-[calc(100vw-2rem)] -translate-x-1/2 md:bottom-6"
    >
      <div
        className={`flex items-center gap-2.5 rounded-full border-2 px-4 py-2.5 text-xs font-extrabold shadow-xl backdrop-blur-sm transition-all sm:text-sm ${
          isSuccess
            ? 'border-emerald-300 bg-[#0F766E] text-white'
            : 'border-sky-300/40 bg-[#0F2D4A]/95 text-white'
        }`}
      >
        {isSuccess ? (
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-200" />
        ) : (
          <Loader2 className="h-4 w-4 shrink-0 animate-spin text-sky-300" />
        )}
        <span className="truncate">{activity.label}</span>
      </div>
    </div>
  );
}
