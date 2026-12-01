import React from 'react';

export const Select = ({
  label,
  options = [],
  error,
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
      <select
        className={`w-full bg-slate-900/90 border ${
          error ? 'border-red-500/60 focus:ring-red-500/40' : 'border-white/10 focus:border-indigo-500/60 focus:ring-indigo-500/30'
        } rounded-lg text-slate-100 text-sm px-3 py-2 focus:outline-none focus:ring-2 transition-colors duration-200 ease-out appearance-none cursor-pointer ${className}`}
        {...props}
      >
        {options.map((opt) => (
          <option key={opt.value} value={opt.value} className="bg-slate-900 text-slate-100">
            {opt.label}
          </option>
        ))}
      </select>
      {error && <p className="text-xs text-red-400 mt-1">{error}</p>}
    </div>
  );
};

export default Select;
