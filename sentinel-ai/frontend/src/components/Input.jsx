import React from 'react';

export const Input = ({
  label,
  error,
  icon: Icon,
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
      <div className="relative rounded-lg">
        {Icon && (
          <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
            <Icon className="w-4 h-4" />
          </div>
        )}
        <input
          className={`w-full bg-slate-900/90 border ${
            error ? 'border-red-500/60 focus:ring-red-500/40' : 'border-white/10 focus:border-indigo-500/60 focus:ring-indigo-500/30'
          } rounded-lg text-slate-100 placeholder-slate-500 text-sm px-3 py-2 ${
            Icon ? 'pl-9' : ''
          } focus:outline-none focus:ring-2 transition-colors duration-200 ease-out ${className}`}
          {...props}
        />
      </div>
      {error && <p className="text-xs text-red-400 mt-1">{error}</p>}
    </div>
  );
};

export default Input;
