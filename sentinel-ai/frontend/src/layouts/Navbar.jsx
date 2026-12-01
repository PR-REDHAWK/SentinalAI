import React, { useState } from 'react';
import { Search, Bell, LogOut, Radio } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useIncidents } from '../context/IncidentContext';

export const Navbar = () => {
  const { user, logout } = useAuth();
  const { isConnected, incidents } = useIncidents();
  const [showNotifications, setShowNotifications] = useState(false);
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const displayName = user?.name || 'Engineer';
  const displayRole = user?.role || 'DevOps Engineer';
  const avatarUrl = user?.avatar || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&q=80&w=200';
  const recentNotifications = incidents.slice(0, 3);

  return (
    <header className="h-16 glass-panel border-b border-white/[0.07] px-6 flex items-center justify-between sticky top-0 z-20">
      {/* Search Bar */}
      <div className="relative w-96">
        <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
        <input
          type="text"
          placeholder="Search incidents, services, root causes..."
          className="w-full bg-slate-900/90 border border-white/10 rounded-lg text-xs text-slate-200 placeholder-slate-500 pl-9 pr-4 py-2 focus:outline-none focus:border-indigo-500/50 focus:ring-1 focus:ring-indigo-500/30 transition-colors duration-200 ease-out"
        />
      </div>

      {/* Right Controls */}
      <div className="flex items-center gap-4">
        {/* Real-time Indicator */}
        <div className={`hidden md:flex items-center gap-2 text-xs font-mono ${
          isConnected ? 'text-emerald-400' : 'text-rose-400'
        }`}>
          <span className={`w-2 h-2 rounded-full ${isConnected ? 'bg-emerald-400' : 'bg-rose-400'}`} />
          <span>{isConnected ? 'Socket.IO Live Stream' : 'Live Stream Offline'}</span>
        </div>

        {/* Notification Bell */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setShowNotifications(!showNotifications)}
            className="p-2 rounded-lg text-slate-400 hover:text-slate-200 hover:bg-slate-800 transition-colors duration-200 ease-out relative cursor-pointer"
          >
            <Bell className="w-5 h-5" />
            {recentNotifications.length > 0 && (
              <span className="absolute top-2 right-2 w-2 h-2 bg-indigo-500 rounded-full" />
            )}
          </button>

          {showNotifications && (
            <div className="absolute right-0 mt-2 w-80 glass-panel rounded-xl p-4 shadow-2xl space-y-3 z-50">
              <div className="flex items-center justify-between pb-2 border-b border-white/[0.07]">
                <span className="text-xs font-medium text-slate-200">Recent incident alerts</span>
                <span className="text-xs text-indigo-400">{recentNotifications.length} latest</span>
              </div>
              <div className="space-y-2 text-xs">
                {recentNotifications.length === 0 ? (
                  <p className="text-slate-500 py-2">No recent incidents recorded.</p>
                ) : recentNotifications.map((inc) => (
                  <button
                    key={inc.id}
                    type="button"
                    onClick={() => {
                      setShowNotifications(false);
                      navigate(`/incidents/${inc.id}`);
                    }}
                    className="w-full text-left p-2 rounded-lg bg-slate-900/80 hover:bg-slate-800/80 text-slate-300 transition-colors duration-200 ease-out cursor-pointer"
                  >
                    <p className="font-medium text-slate-200 line-clamp-1">{inc.title}</p>
                    <p className="text-xs text-slate-400 mt-1 line-clamp-1">{inc.affectedService} · {inc.severity}</p>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* User Profile */}
        <div className="flex items-center gap-3 pl-3 border-l border-white/[0.07]">
          <img
            src={avatarUrl}
            alt={displayName}
            className="w-8 h-8 rounded-lg object-cover"
          />
          <div className="hidden sm:block text-left">
            <p className="text-xs font-medium text-slate-200">{displayName}</p>
            <p className="text-xs text-slate-400 font-mono">{displayRole}</p>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            title="Sign Out"
            className="p-2 text-slate-400 hover:text-red-400 transition-colors duration-200 ease-out cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>
    </header>
  );
};

export default Navbar;
