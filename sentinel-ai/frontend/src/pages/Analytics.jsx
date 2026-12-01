import React, { useState, useEffect } from 'react';
import axios from 'axios';
import ChartCard from '../components/ChartCard';
import StatCard from '../components/StatCard';
import { Clock, CheckCircle2, ShieldCheck, Sparkles } from 'lucide-react';
import { useIncidents } from '../context/IncidentContext';
import { 
  ResponsiveContainer, 
  BarChart, 
  Bar, 
  XAxis, 
  YAxis, 
  Tooltip, 
  LineChart, 
  Line, 
  CartesianGrid 
} from 'recharts';

const API_URL = import.meta.env.VITE_API_URL ||
  (typeof window !== 'undefined' && window.location.port === '5173'
    ? 'http://localhost:5000'
    : '');

export const Analytics = () => {
  const { incidents } = useIncidents();
  const [data, setData] = useState({
    categoryBreakdown: [],
    trendData: []
  });
  const [loading, setLoading] = useState(true);

  const totalCount = incidents.length;
  const resolvedCount = incidents.filter(i => i.status === 'Resolved').length;
  const criticalCount = incidents.filter(i => i.severity === 'Critical').length;
  const aiCompletedCount = incidents.filter(i => i.aiAnalysisStatus === 'COMPLETED' || Boolean(i.aiSummary)).length;
  const resolutionRate = totalCount > 0 ? `${Math.round((resolvedCount / totalCount) * 100)}%` : '0%';

  useEffect(() => {
    const fetchAnalytics = async () => {
      try {
        const res = await axios.get(`${API_URL}/api/analytics/summary`);
        setData(res.data.data);
      } catch (err) {
        console.error("Failed to fetch analytics", err);
      } finally {
        setLoading(false);
      }
    };
    fetchAnalytics();
  }, []);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-full min-h-[60vh]">
        <div className="flex flex-col items-center gap-4 text-slate-400">
          <div className="w-8 h-8 border-4 border-indigo-500/30 border-t-indigo-500 rounded-full animate-spin" />
          <p className="text-sm">Aggregating historical intelligence...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-medium tracking-tight text-slate-100">Incident intelligence analytics</h1>
        <p className="text-xs text-slate-400 mt-1">Measured incident volume, resolution progress, and AI synthesis coverage.</p>
      </div>

      {/* Metrics Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
        <StatCard
          title="Total recorded incidents"
          value={totalCount}
          icon={Clock}
          color="indigo"
        />
        <StatCard
          title="Resolution rate"
          value={resolutionRate}
          change={`${resolvedCount} of ${totalCount} resolved`}
          icon={CheckCircle2}
          color="emerald"
        />
        <StatCard
          title="Critical severity"
          value={criticalCount}
          icon={ShieldCheck}
          color="red"
        />
        <StatCard
          title="AI RCA synthesized"
          value={aiCompletedCount}
          icon={Sparkles}
          color="sky"
        />
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <ChartCard
          title="Weekly Incident Volume"
          subtitle="Measured in total incidents per day over last 7 days"
        >
          <div className="h-72 w-full pt-4">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={data.trendData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" />
                <XAxis dataKey="day" stroke="#64748B" fontSize={11} tickLine={false} />
                <YAxis stroke="#64748B" fontSize={11} tickLine={false} />
                <Tooltip
                  contentStyle={{ backgroundColor: '#0F172A', borderColor: '#334155', borderRadius: '8px', fontSize: '12px' }}
                />
                <Line type="monotone" dataKey="count" stroke="#6366F1" strokeWidth={3} dot={{ fill: '#6366F1' }} name="Total Incidents" />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </ChartCard>

        <ChartCard
          title="Incidents by Service Category"
          subtitle="Top failing components in the system"
        >
          <div className="h-72 w-full pt-4">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.categoryBreakdown} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                <XAxis dataKey="name" stroke="#64748B" fontSize={11} tickLine={false} />
                <YAxis stroke="#64748B" fontSize={11} tickLine={false} />
                <Tooltip
                  contentStyle={{ backgroundColor: '#0F172A', borderColor: '#334155', borderRadius: '8px', fontSize: '12px' }}
                />
                <Bar dataKey="count" fill="#8B5CF6" radius={[6, 6, 0, 0]} name="Total Incidents" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </ChartCard>
      </div>
    </div>
  );
};

export default Analytics;
