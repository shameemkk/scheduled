import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { Activity, CheckCircle, Clock, Database, AlertCircle, RefreshCw, Zap, RotateCcw, X, Filter } from 'lucide-react';

interface DashboardStats {
    total: number;
    queued: number;
    processing: number;
    completed: number;
    failed: number;
}

export default function Dashboard() {
    const [stats, setStats] = useState<DashboardStats>({
        total: 0,
        queued: 0,
        processing: 0,
        completed: 0,
        failed: 0,
    });
    const [loading, setLoading] = useState(true);
    const [lastUpdated, setLastUpdated] = useState<Date>(new Date());
    const [error, setError] = useState<string | null>(null);

    // Rerun modal state
    const [showRerunModal, setShowRerunModal] = useState(false);
    const [rerunLoading, setRerunLoading] = useState(false);
    const [filterMessage, setFilterMessage] = useState('');
    const [showFilterInput, setShowFilterInput] = useState(false);

    // Rerun all errors function
    async function rerunAllErrors() {
        try {
            setRerunLoading(true);
            const { error } = await supabase
                .from('email_scraper_node')
                .update({ status: 'queued' })
                .eq('status', 'error');

            if (error) throw error;

            setShowRerunModal(false);
            await fetchStats();
        } catch (err: any) {
            console.error('Error rerunning all errors:', err);
            alert('Failed to rerun errors: ' + err.message);
        } finally {
            setRerunLoading(false);
        }
    }

    // Rerun filtered errors function
    async function rerunFilteredErrors() {
        if (!filterMessage.trim()) {
            alert('Please enter a message to filter by');
            return;
        }

        try {
            setRerunLoading(true);
            const { error } = await supabase
                .from('email_scraper_node')
                .update({ status: 'queued' })
                .eq('status', 'error')
                .eq('message', filterMessage.trim());

            if (error) throw error;

            setShowRerunModal(false);
            setFilterMessage('');
            setShowFilterInput(false);
            await fetchStats();
        } catch (err: any) {
            console.error('Error rerunning filtered errors:', err);
            alert('Failed to rerun filtered errors: ' + err.message);
        } finally {
            setRerunLoading(false);
        }
    }

    useEffect(() => {
        fetchStats();
    }, []);

    async function fetchStats() {
        try {
            setLoading(true);
            // Parallel requests for counts
            const [totalRes, queuedRes, processingRes, completedRes, failedRes] = await Promise.all([
                supabase.from('email_scraper_node').select('*', { count: 'exact', head: true }),
                supabase.from('email_scraper_node').select('*', { count: 'exact', head: true }).eq('status', 'queued'),
                supabase.from('email_scraper_node').select('*', { count: 'exact', head: true }).eq('status', 'processing'),
                supabase.from('email_scraper_node').select('*', { count: 'exact', head: true }).eq('status', 'completed'),
                supabase.from('email_scraper_node').select('*', { count: 'exact', head: true }).eq('status', 'error'),
            ]);

            if (totalRes.error) throw totalRes.error;

            setStats({
                total: totalRes.count || 0,
                queued: queuedRes.count || 0,
                processing: processingRes.count || 0,
                completed: completedRes.count || 0,
                failed: failedRes.count || 0,
            });
            setLastUpdated(new Date());
            setError(null);
        } catch (err: any) {
            console.error('Error fetching stats:', err);
            setError(err.message);
        } finally {
            setLoading(false);
        }
    }

    if (loading && stats.total === 0) {
        return (
            <div className="flex h-screen items-center justify-center bg-slate-950 text-white">
                <div className="flex flex-col items-center gap-4">
                    <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-indigo-500"></div>
                    <p className="text-slate-400 animate-pulse">Initializing Dashboard...</p>
                </div>
            </div>
        );
    }

    if (error) {
        return (
            <div className="flex h-screen items-center justify-center bg-slate-950 text-red-500">
                <div className="bg-red-500/10 border border-red-500/20 p-8 rounded-2xl max-w-md text-center">
                    <AlertCircle className="w-12 h-12 mx-auto mb-4 text-red-500" />
                    <h2 className="text-xl font-bold mb-2">Connection Error</h2>
                    <p className="text-red-400 mb-6">{error}</p>
                    <button
                        onClick={() => window.location.reload()}
                        className="px-6 py-2 bg-red-600 hover:bg-red-700 text-white rounded-lg transition-colors"
                    >
                        Retry Connection
                    </button>
                </div>
            </div>
        );
    }

    const completionRate = stats.total > 0 ? ((stats.total - (stats.queued + stats.processing)) / stats.total) * 100 : 0;

    return (
        <div className="min-h-screen bg-slate-950 text-slate-100 font-sans selection:bg-indigo-500/30">
            {/* Background effects */}
            <div className="fixed inset-0 z-0 pointer-events-none">
                <div className="absolute top-[-10%] left-[-10%] w-[40%] h-[40%] bg-indigo-500/10 rounded-full blur-[120px]" />
                <div className="absolute bottom-[-10%] right-[-10%] w-[40%] h-[40%] bg-emerald-500/10 rounded-full blur-[120px]" />
            </div>

            <div className="relative z-10 max-w-7xl mx-auto px-6 py-12 space-y-10">
                <header className="flex flex-col md:flex-row justify-between items-start md:items-center gap-6">
                    <div className="space-y-1">
                        <div className="flex items-center gap-3">
                            <div className="p-2 bg-indigo-500/10 rounded-lg border border-indigo-500/20">
                                <Zap className="w-6 h-6 text-indigo-400" />
                            </div>
                            <h1 className="text-3xl font-bold tracking-tight text-white">
                                Scraper Node <span className="text-indigo-400">Monitor</span>
                            </h1>
                        </div>
                        <p className="text-slate-400 text-sm ml-1">
                            Last updated: {lastUpdated.toLocaleTimeString()}
                        </p>
                    </div>

                    <div className="flex items-center gap-4">
                        <button
                            onClick={() => fetchStats()}
                            disabled={loading}
                            className={`p-2 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition-all ${loading ? 'opacity-50 cursor-not-allowed' : ''}`}
                            title="Refresh Data"
                        >
                            <RefreshCw className={`w-5 h-5 ${loading ? 'animate-spin' : ''}`} />
                        </button>
                        <div className="flex items-center space-x-2 text-xs font-medium bg-slate-800 text-slate-400 px-3 py-1.5 rounded-full border border-slate-700">
                            <div className="h-2 w-2 rounded-full bg-slate-500"></div>
                            <span>Manual Refresh Mode</span>
                        </div>
                    </div>
                </header>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                    <StatCard
                        title="Total URLs"
                        value={stats.total}
                        icon={<Database className="h-5 w-5 text-indigo-400" />}
                        gradient="from-indigo-500/20 to-blue-500/5"
                        borderColor="border-indigo-500/20"
                        textColor="text-indigo-400"
                    />
                    <StatCard
                        title="In Queue"
                        value={stats.queued}
                        icon={<Clock className="h-5 w-5 text-amber-400" />}
                        gradient="from-amber-500/20 to-orange-500/5"
                        borderColor="border-amber-500/20"
                        textColor="text-amber-400 text-shadow-glow"
                    />
                    <StatCard
                        title="Processing"
                        value={stats.processing}
                        icon={<Activity className="h-5 w-5 text-violet-400" />}
                        gradient="from-violet-500/20 to-purple-500/5"
                        borderColor="border-violet-500/20"
                        textColor="text-violet-400 animate-pulse"
                    />
                    <StatCard
                        title="Completed"
                        value={stats.completed}
                        icon={<CheckCircle className="h-5 w-5 text-emerald-400" />}
                        gradient="from-emerald-500/20 to-green-500/5"
                        borderColor="border-emerald-500/20"
                        textColor="text-emerald-400"
                    />
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                    {/* Main Progress Metric */}
                    <div className="lg:col-span-2 bg-slate-900/50 backdrop-blur-xl rounded-3xl p-8 border border-slate-800 shadow-xl">
                        <div className="flex justify-between items-end mb-6">
                            <div>
                                <h2 className="text-xl font-semibold text-white mb-1">Overall Progress</h2>
                                <p className="text-slate-400 text-sm">Real-time completion percentage across all nodes</p>
                            </div>
                            <div className="text-4xl font-bold text-white tabular-nums">
                                {Math.round(completionRate)}%
                            </div>
                        </div>

                        <div className="relative w-full bg-slate-800 rounded-full h-4 overflow-hidden shadow-inner">
                            <div
                                className="absolute top-0 left-0 h-full bg-gradient-to-r from-indigo-500 to-emerald-500 transition-all duration-1000 ease-out"
                                style={{ width: `${completionRate}%` }}
                            >
                                <div className="absolute inset-0 bg-white/20 animate-[shimmer_2s_infinite] skew-x-12"></div>
                            </div>
                        </div>
                    </div>

                    {/* Failed / Error Metric */}
                    <div className="bg-slate-900/50 backdrop-blur-xl rounded-3xl p-8 border border-slate-800 shadow-xl flex flex-col justify-between">
                        <div className="flex items-center justify-between mb-4">
                            <h2 className="text-lg font-semibold text-slate-200">Error Rate</h2>
                            <AlertCircle className="w-5 h-5 text-rose-500" />
                        </div>

                        <div className="space-y-2">
                            <div className="text-3xl font-bold text-rose-500 tabular-nums">
                                {stats.failed.toLocaleString()}
                            </div>
                            <p className="text-slate-500 text-sm">
                                Failed requests requiring attention
                            </p>
                        </div>

                        <div className="mt-6 pt-6 border-t border-slate-800 space-y-4">
                            <div className="flex justify-between text-sm">
                                <span className="text-slate-400">Failure rate</span>
                                <span className="text-rose-400 font-medium">
                                    {stats.total > 0 ? ((stats.failed / stats.total) * 100).toFixed(1) : 0}%
                                </span>
                            </div>

                            {/* Rerun Button */}
                            <button
                                onClick={() => setShowRerunModal(true)}
                                disabled={stats.failed === 0}
                                className={`w-full flex items-center justify-center gap-2 px-4 py-2.5 bg-rose-600 hover:bg-rose-700 text-white rounded-xl transition-all font-medium text-sm ${stats.failed === 0 ? 'opacity-50 cursor-not-allowed' : ''}`}
                                title="Rerun Failed Jobs"
                            >
                                <RotateCcw className="w-4 h-4" />
                                Rerun Failed Jobs
                            </button>
                        </div>
                    </div>
                </div>
            </div>

            {/* Rerun Modal */}
            {showRerunModal && (
                <div className="fixed inset-0 z-50 flex items-center justify-center">
                    {/* Backdrop */}
                    <div
                        className="absolute inset-0 bg-black/60 backdrop-blur-sm"
                        onClick={() => {
                            if (!rerunLoading) {
                                setShowRerunModal(false);
                                setShowFilterInput(false);
                                setFilterMessage('');
                            }
                        }}
                    />

                    {/* Modal */}
                    <div className="relative bg-slate-900 border border-slate-700 rounded-2xl shadow-2xl w-full max-w-md mx-4 overflow-hidden">
                        {/* Header */}
                        <div className="flex items-center justify-between p-6 border-b border-slate-700">
                            <div className="flex items-center gap-3">
                                <div className="p-2 bg-rose-500/10 rounded-lg border border-rose-500/20">
                                    <RotateCcw className="w-5 h-5 text-rose-400" />
                                </div>
                                <h3 className="text-xl font-bold text-white">Rerun Failed Jobs</h3>
                            </div>
                            <button
                                onClick={() => {
                                    if (!rerunLoading) {
                                        setShowRerunModal(false);
                                        setShowFilterInput(false);
                                        setFilterMessage('');
                                    }
                                }}
                                className="p-2 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition-all"
                                disabled={rerunLoading}
                            >
                                <X className="w-5 h-5" />
                            </button>
                        </div>

                        {/* Content */}
                        <div className="p-6 space-y-4">
                            <p className="text-slate-400 text-sm">
                                Choose how to rerun the {stats.failed.toLocaleString()} failed job{stats.failed !== 1 ? 's' : ''}:
                            </p>

                            {!showFilterInput ? (
                                <div className="space-y-3">
                                    {/* Option 1: Rerun All Errors */}
                                    <button
                                        onClick={rerunAllErrors}
                                        disabled={rerunLoading}
                                        className="w-full flex items-center gap-4 p-4 bg-slate-800/50 hover:bg-slate-800 border border-slate-700 hover:border-rose-500/50 rounded-xl transition-all group"
                                    >
                                        <div className="p-3 bg-rose-500/10 rounded-lg border border-rose-500/20 group-hover:bg-rose-500/20 transition-colors">
                                            <RotateCcw className="w-5 h-5 text-rose-400" />
                                        </div>
                                        <div className="text-left flex-1">
                                            <div className="text-white font-semibold">Rerun All Errors</div>
                                            <div className="text-slate-400 text-sm">Queue all {stats.failed.toLocaleString()} failed jobs for retry</div>
                                        </div>
                                        {rerunLoading && (
                                            <div className="animate-spin rounded-full h-5 w-5 border-t-2 border-b-2 border-rose-500"></div>
                                        )}
                                    </button>

                                    {/* Option 2: Filter and Rerun */}
                                    <button
                                        onClick={() => setShowFilterInput(true)}
                                        disabled={rerunLoading}
                                        className="w-full flex items-center gap-4 p-4 bg-slate-800/50 hover:bg-slate-800 border border-slate-700 hover:border-indigo-500/50 rounded-xl transition-all group"
                                    >
                                        <div className="p-3 bg-indigo-500/10 rounded-lg border border-indigo-500/20 group-hover:bg-indigo-500/20 transition-colors">
                                            <Filter className="w-5 h-5 text-indigo-400" />
                                        </div>
                                        <div className="text-left">
                                            <div className="text-white font-semibold">Filter and Rerun</div>
                                            <div className="text-slate-400 text-sm">Rerun only jobs with a specific error message</div>
                                        </div>
                                    </button>
                                </div>
                            ) : (
                                <div className="space-y-4">
                                    <button
                                        onClick={() => setShowFilterInput(false)}
                                        className="flex items-center gap-2 text-sm text-slate-400 hover:text-white transition-colors"
                                    >
                                        <span>←</span> Back to options
                                    </button>

                                    <div className="space-y-2">
                                        <label className="text-sm font-medium text-slate-300">Error Message</label>
                                        <input
                                            type="text"
                                            value={filterMessage}
                                            onChange={(e) => setFilterMessage(e.target.value)}
                                            placeholder="Enter error message to filter by..."
                                            className="w-full px-4 py-3 bg-slate-800 border border-slate-600 rounded-lg text-white placeholder:text-slate-500 focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 transition-all"
                                            disabled={rerunLoading}
                                        />
                                        <p className="text-xs text-slate-500">Only jobs with this exact error message will be rerun</p>
                                    </div>

                                    <button
                                        onClick={rerunFilteredErrors}
                                        disabled={rerunLoading || !filterMessage.trim()}
                                        className={`w-full flex items-center justify-center gap-2 px-4 py-3 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg font-medium transition-all ${(rerunLoading || !filterMessage.trim()) ? 'opacity-50 cursor-not-allowed' : ''}`}
                                    >
                                        {rerunLoading ? (
                                            <>
                                                <div className="animate-spin rounded-full h-4 w-4 border-t-2 border-b-2 border-white"></div>
                                                Processing...
                                            </>
                                        ) : (
                                            <>
                                                <Filter className="w-4 h-4" />
                                                Rerun Filtered Jobs
                                            </>
                                        )}
                                    </button>
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}

interface StatCardProps {
    title: string;
    value: number;
    icon: React.ReactNode;
    gradient: string;
    borderColor: string;
    textColor: string;
}

function StatCard({ title, value, icon, gradient, borderColor, textColor }: StatCardProps) {
    return (
        <div className={`relative overflow-hidden p-6 rounded-3xl border bg-slate-900/50 backdrop-blur-xl transition-all duration-300 hover:scale-[1.02] hover:shadow-2xl ${borderColor} group`}>
            <div className={`absolute inset-0 bg-gradient-to-br ${gradient} opacity-[0.08] group-hover:opacity-[0.15] transition-opacity`} />

            <div className="relative z-10">
                <div className="flex items-center justify-between mb-4">
                    <span className="text-slate-400 font-medium text-sm tracking-wide uppercase">{title}</span>
                    <div className={`p-2 rounded-lg bg-slate-950/30 ${borderColor} border`}>
                        {icon}
                    </div>
                </div>
                <div className={`text-4xl font-bold tracking-tight tabular-nums ${textColor}`}>
                    {value.toLocaleString()}
                </div>
            </div>
        </div>
    );
}
