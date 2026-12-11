import React from 'react';

export const StatCard = ({ title, value, subtitle, icon: Icon, color = 'blue' }) => {
  const COLOR_STYLES = {
    blue: {
      bg: 'bg-blue-50',
      text: 'text-blue-600',
      border: 'border-blue-100',
    },
    amber: {
      bg: 'bg-amber-50',
      text: 'text-amber-600',
      border: 'border-amber-100',
    },
    emerald: {
      bg: 'bg-emerald-50',
      text: 'text-emerald-600',
      border: 'border-emerald-100',
    },
    purple: {
      bg: 'bg-purple-50',
      text: 'text-purple-600',
      border: 'border-purple-100',
    },
  };

  const style = COLOR_STYLES[color] || COLOR_STYLES.blue;

  return (
    <div className="bg-white rounded-xl border border-slate-300/80 p-4 sm:p-5 shadow-[0_6px_18px_-3px_rgba(15,23,42,0.10),0_2px_6px_-2px_rgba(15,23,42,0.06)] hover:-translate-y-0.5 hover:shadow-lg transition-all duration-200">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs sm:text-sm font-semibold text-slate-500 truncate">{title}</p>
          <h3 className="text-lg sm:text-xl font-extrabold text-slate-900 mt-1 whitespace-nowrap">{value}</h3>
          {subtitle && (
            <p className="text-[11px] sm:text-xs text-slate-500 mt-1 truncate">{subtitle}</p>
          )}
        </div>
        <div className={`p-2.5 sm:p-3 rounded-xl border shrink-0 ${style.bg} ${style.text} ${style.border}`}>
          <Icon className="w-5 h-5 sm:w-6 sm:h-6" />
        </div>
      </div>
    </div>
  );
};
