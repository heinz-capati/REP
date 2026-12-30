import { X } from 'lucide-react';
import type { LoggedActivity } from '../types/rep';

interface LoggedActivitiesListProps {
  activities: LoggedActivity[];
  onDelete: (id: string) => void;
}

function getDotClass(activity: LoggedActivity): string {
  switch (activity.type) {
    case 'boxing':
      return 'bg-[#B8F300]';
    case 'run':
    case 'basketball':
      return 'bg-[#F5F5F7]';
    case 'extra_lift':
      return 'bg-[#FF5A1F]';
    case 'custom':
      return activity.dotColor === 'lift'
        ? 'bg-[#FF5A1F]'
        : activity.dotColor === 'conditioning'
          ? 'bg-[#B8F300]'
          : activity.dotColor === 'recovery'
            ? 'bg-[#8E8E93]/70'
            : 'bg-[#F5F5F7]';
  }
}

function getTitle(activity: LoggedActivity): string {
  switch (activity.type) {
    case 'boxing':
      return activity.tags.length > 0 ? `Boxing · ${activity.tags.join(', ')}` : 'Boxing';
    case 'run':
      return `Run · ${activity.tag}`;
    case 'basketball':
      return 'Basketball';
    case 'extra_lift':
    case 'custom':
      return activity.title;
  }
}

function getMetrics(activity: LoggedActivity): string {
  switch (activity.type) {
    case 'boxing': {
      const parts: string[] = [];
      if (activity.durationMin) parts.push(`${activity.durationMin} min`);
      if (activity.rounds) parts.push(`${activity.rounds} rds`);
      parts.push(activity.effort);
      return parts.join(' · ');
    }
    case 'run': {
      const parts = [`${activity.distanceKm} km`, `${activity.durationMin} min`];
      if (activity.avgHr) parts.push(`${activity.avgHr} bpm`);
      return parts.join(' · ');
    }
    case 'basketball':
    case 'custom':
      return `${activity.durationMin} min · ${activity.effort}`;
    case 'extra_lift':
      return `${activity.durationMin} min`;
  }
}

export function LoggedActivitiesList({ activities, onDelete }: LoggedActivitiesListProps) {
  if (activities.length === 0) return null;

  return (
    <div className="space-y-2" aria-label="Logged activities">
      {activities.map((activity) => (
        <div
          key={activity.id}
          className="bg-[#141416] border border-[#262629] rounded-xl px-3.5 py-3 flex items-start justify-between gap-3"
        >
          <div className="flex items-start gap-2.5 min-w-0">
            <span
              aria-hidden="true"
              className={`w-2 h-2 rounded-full mt-1.5 shrink-0 ${getDotClass(activity)}`}
            />
            <div className="min-w-0">
              <p className="text-[13px] font-medium text-[#F5F5F7] leading-snug truncate">
                {getTitle(activity)}
              </p>
              <p className="tabular-mono text-[11px] text-[#8E8E93] mt-0.5">
                {getMetrics(activity)}
              </p>
              {activity.note && (
                <p className="text-[12px] text-[#8E8E93]/85 mt-1 leading-snug">
                  {activity.note}
                </p>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={() => onDelete(activity.id)}
            aria-label={`Remove ${getTitle(activity)}`}
            className="p-1 -m-1 text-[#8E8E93] hover:text-[#F5F5F7] transition-colors cursor-pointer shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      ))}
    </div>
  );
}
