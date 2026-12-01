import React from 'react';
import { NavLink } from 'react-router-dom';
import { motion } from 'framer-motion';
import { 
  LayoutDashboard, 
  PlusCircle, 
  AlertOctagon, 
  BarChart3, 
  Settings, 
  ShieldAlert,
  Sparkles,
  ChevronRight
} from 'lucide-react';

const navItems = [
  { name: 'Dashboard', path: '/dashboard', icon: LayoutDashboard },
  { name: 'Simulator', path: '/simulator', icon: Sparkles },
  { name: 'Incidents', path: '/incidents', icon: AlertOctagon },
  { name: 'Report Incident', path: '/report', icon: PlusCircle },
  { name: 'Analytics', path: '/analytics', icon: BarChart3 },
  { name: 'Settings', path: '/settings', icon: Settings },
];

export const Sidebar = () => {
  return (
    <aside className="w-64 glass-panel border-r border-white/[0.07] flex flex-col justify-between min-h-screen sticky top-0 z-30">
      {/* Top Header */}
      <div>
        <div className="p-6 flex items-center gap-3 border-b border-white/[0.07]">
          <ShieldAlert className="w-5 h-5 text-indigo-400 shrink-0" />
          <div>
            <h1 className="text-lg font-medium tracking-tight text-slate-100">
              Sentinel<span className="text-indigo-400">AI</span>
            </h1>
            <p className="text-xs text-slate-400">Incident intelligence</p>
          </div>
        </div>

        {/* Navigation Items */}
        <nav className="p-3 space-y-1 mt-2">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.path}
                to={item.path}
                className={({ isActive }) =>
                  `flex items-center justify-between px-3 py-2 rounded-lg text-sm font-medium transition-colors duration-200 ease-out group ${
                    isActive
                      ? 'bg-indigo-600/15 text-indigo-300'
                      : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/50'
                  }`
                }
              >
                {({ isActive }) => (
                  <>
                    <div className="flex items-center gap-3">
                      <Icon className={`w-4 h-4 transition-colors duration-200 ease-out ${isActive ? 'text-indigo-400' : 'text-slate-400 group-hover:text-slate-200'}`} />
                      <span>{item.name}</span>
                    </div>
                    {isActive && (
                      <motion.div
                        layoutId="activeDot"
                        transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                        className="w-1.5 h-1.5 rounded-full bg-indigo-400"
                      />
                    )}
                  </>
                )}
              </NavLink>
            );
          })}
        </nav>
      </div>

      {/* AI Assistant Banner Footer */}
      <div className="p-4">
        <div className="p-4 rounded-xl bg-slate-900/80 border border-white/[0.06] text-xs space-y-2">
          <div className="flex items-center gap-2 text-indigo-300 font-medium">
            <Sparkles className="w-4 h-4 text-indigo-400" />
            <span>AI Copilot active</span>
          </div>
          <p className="text-slate-400 leading-relaxed text-xs">
            Correlating live logs and metrics in real time.
          </p>
          <div className="pt-1 flex items-center justify-between text-slate-400 text-xs">
            <span>Engine ready</span>
            <span className="w-2 h-2 rounded-full bg-emerald-400" />
          </div>
        </div>
      </div>
    </aside>
  );
};

export default Sidebar;
