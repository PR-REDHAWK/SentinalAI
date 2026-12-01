import React from 'react';
import { AlertTriangle, AlertCircle, Info, ShieldAlert } from 'lucide-react';

const severityConfig = {
  Critical: {
    text: 'text-red-400',
    icon: ShieldAlert
  },
  High: {
    text: 'text-orange-400',
    icon: AlertTriangle
  },
  Medium: {
    text: 'text-amber-400',
    icon: AlertCircle
  },
  Low: {
    text: 'text-blue-400',
    icon: Info
  }
};

export const SeverityBadge = ({ severity = 'Medium', size = 'md' }) => {
  const config = severityConfig[severity] || severityConfig.Medium;
  const Icon = config.icon;

  const sizeClasses = size === 'sm' 
    ? 'text-xs font-medium' 
    : 'text-xs font-semibold';

  return (
    <span className={`inline-flex items-center gap-1.5 ${config.text} ${sizeClasses}`}>
      <Icon className="w-3.5 h-3.5" />
      {severity}
    </span>
  );
};

export default SeverityBadge;
