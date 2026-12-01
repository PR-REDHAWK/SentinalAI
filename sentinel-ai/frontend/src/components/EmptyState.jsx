import React from 'react';
import { AlertCircle } from 'lucide-react';
import Button from './Button';

export const EmptyState = ({
  title = "No incidents found",
  description = "There are no incidents matching your current filters.",
  icon: Icon = AlertCircle,
  actionLabel,
  onAction
}) => {
  return (
    <div className="glass-panel rounded-xl p-8 flex flex-col items-start text-left space-y-4 max-w-md my-8">
      <div className="flex items-center gap-3 text-slate-300">
        <Icon className="w-5 h-5 text-slate-400" />
        <h3 className="text-base font-medium text-slate-200">{title}</h3>
      </div>
      <p className="text-xs text-slate-400 leading-relaxed">{description}</p>
      {actionLabel && onAction && (
        <Button variant="primary" size="sm" onClick={onAction}>
          {actionLabel}
        </Button>
      )}
    </div>
  );
};

export default EmptyState;
