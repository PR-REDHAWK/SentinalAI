import React from 'react';

export const ChartCard = ({ title, subtitle, children, action }) => {
  return (
    <div className="glass-panel rounded-xl p-6 flex flex-col justify-between space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-base font-medium text-slate-100">{title}</h3>
          {subtitle && <p className="text-xs text-slate-400 mt-1">{subtitle}</p>}
        </div>
        {action}
      </div>
      <div className="w-full">
        {children}
      </div>
    </div>
  );
};

export default ChartCard;
