import React from 'react';

export const Textarea = ({
  label,
  error,
  rows = 4,
  className = '',
  ...props
}) => {
  return (
    <div className="w-full space-y-2">
      {label && (
        <label className="block text-xs font-medium text-slate-300">
          {label}
        </label>
      )}
      <textarea
        rows={rows}
        className={`w-full bg-slate-900/90 border ${
          error ? 'border-red-500/60 focus:ring-red-500/40' : 'border-white/10 focus:border-indigo-500/60 focus:ring-indigo-500/30'
        } rounded-lg text-slate-100 placeholder-slate-500 text-sm px-3 py-2 focus:outline-none focus:ring-2 transition-colors duration-200 ease-out resize-none ${className}`}
        {...props}
      />
      {error && <p className="text-xs text-red-400 mt-1">{error}</p>}
    </div>
  );
};

export default Textarea;
