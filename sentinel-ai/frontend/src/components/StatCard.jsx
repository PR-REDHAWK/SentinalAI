import React from 'react';
import { motion } from 'framer-motion';

export const StatCard = ({
  title,
  value,
  change,
  icon: Icon,
  color = 'indigo'
}) => {
  const iconColors = {
    indigo: 'text-indigo-400',
    red: 'text-red-400',
    emerald: 'text-emerald-400',
    sky: 'text-sky-400'
  };

  return (
    <div className="glass-panel glass-panel-hover rounded-xl p-6">
      <div className="flex items-center justify-between gap-3">
        <p className="text-xs font-normal text-slate-400">{title}</p>
        {Icon && <Icon className={`w-4 h-4 shrink-0 ${iconColors[color] || iconColors.indigo}`} />}
      </div>
      <h3 className="text-2xl font-medium text-slate-100 mt-2">{value}</h3>
      {change && (
        <p className="text-xs text-slate-400 mt-1 font-normal">{change}</p>
      )}
    </div>
  );
};

export default StatCard;
