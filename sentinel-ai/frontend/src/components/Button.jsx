import React from 'react';
import { motion } from 'framer-motion';

export const Button = ({
  children,
  variant = 'primary',
  size = 'md',
  icon: Icon,
  className = '',
  disabled = false,
  onClick,
  type = 'button',
  ...props
}) => {
  const baseStyles = "inline-flex items-center justify-center font-medium rounded-lg transition-colors duration-200 ease-out focus:outline-none focus:ring-2 focus:ring-indigo-500/40 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer";

  const variants = {
    primary: "bg-indigo-600 hover:bg-indigo-500 text-white",
    secondary: "bg-slate-900 hover:bg-slate-800 text-slate-200 border border-white/10",
    gradient: "bg-indigo-600 hover:bg-indigo-500 text-white",
    outline: "bg-transparent hover:bg-slate-900 text-slate-300 border border-white/10",
    ghost: "bg-transparent hover:bg-slate-800/60 text-slate-300",
    danger: "bg-red-600/15 hover:bg-red-600/25 text-red-300 border border-red-500/25"
  };

  const sizes = {
    sm: "px-3 py-2 text-xs gap-2",
    md: "px-4 py-2 text-sm gap-2",
    lg: "px-6 py-3 text-base gap-2"
  };

  return (
    <motion.button
      whileTap={{ scale: 0.98 }}
      type={type}
      onClick={onClick}
      disabled={disabled}
      className={`${baseStyles} ${variants[variant]} ${sizes[size]} ${className}`}
      {...props}
    >
      {Icon && <Icon className="w-4 h-4 shrink-0" />}
      {children}
    </motion.button>
  );
};

export default Button;
