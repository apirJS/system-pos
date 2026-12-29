import {
  Award,
  Coins,
  TrendingUp,
  User
} from 'lucide-react';
import { useMemo } from 'react';
import { Customer } from '../../types';

interface CustomerStatsProps {
  customers: Customer[];
}

export default function CustomerStats({ customers }: CustomerStatsProps) {
  const stats = useMemo(() => {
    const total = customers.length;
    const platinum = customers.filter(c => c.tier === 'Platinum').length;
    const gold = customers.filter(c => c.tier === 'Gold').length;
    const silver = customers.filter(c => c.tier === 'Silver').length;
    const totalVisits = customers.reduce((sum, c) => sum + (c.totalVisits || 0), 0);
    const avgVisits = total > 0 ? (totalVisits / total).toFixed(1) : '0';
    const totalOmset = customers.reduce((sum, c) => sum + (c.totalOmset || 0), 0);

    return { total, platinum, gold, silver, avgVisits, totalOmset };
  }, [customers]);

  return (
    <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,11rem),1fr))] gap-3 sm:gap-4">
      {/* Total Customers */}
      <div className="bg-surface p-3 sm:p-5 min-w-0 wrap-anywhere rounded-2xl border border-border-subtle shadow-premium-sm flex items-center gap-2 sm:gap-4">
        <div className="w-10 h-10 shrink-0 rounded-xl bg-surface-dim flex items-center justify-center text-primary-muted">
          <User className="w-5 h-5" />
        </div>
        <div>
          <span className="text-[10px] font-bold text-muted-light block uppercase tracking-wider">Total Clients</span>
          <span className="text-lg font-bold text-on-surface block font-mono">{stats.total}</span>
        </div>
      </div>

      {/* VIP Tier Members */}
      <div className="bg-surface p-3 sm:p-5 min-w-0 wrap-anywhere rounded-2xl border border-border-subtle shadow-premium-sm flex items-center gap-2 sm:gap-4">
        <div className="w-10 h-10 shrink-0 rounded-xl bg-steel-container flex items-center justify-center text-steel-foreground">
          <Award className="w-5 h-5" />
        </div>
        <div>
          <span className="text-[10px] font-bold text-muted-light block uppercase tracking-wider">VIP Members</span>
          <span className="text-sm font-bold text-on-surface block">
            {stats.platinum} Platinum • {stats.gold} Gold
          </span>
        </div>
      </div>

      {/* Average visits */}
      <div className="bg-surface p-3 sm:p-5 min-w-0 wrap-anywhere rounded-2xl border border-border-subtle shadow-premium-sm flex items-center gap-2 sm:gap-4">
        <div className="w-10 h-10 shrink-0 rounded-xl bg-success-container flex items-center justify-center text-success-strong">
          <TrendingUp className="w-5 h-5" />
        </div>
        <div>
          <span className="text-[10px] font-bold text-muted-light block uppercase tracking-wider">Avg Visits</span>
          <span className="text-lg font-bold text-on-surface block font-mono">{stats.avgVisits}</span>
        </div>
      </div>

      {/* Total Revenue Tracked */}
      <div className="bg-surface p-3 sm:p-5 min-w-0 wrap-anywhere rounded-2xl border border-border-subtle shadow-premium-sm flex items-center gap-2 sm:gap-4">
        <div className="w-10 h-10 shrink-0 rounded-xl bg-gold-container flex items-center justify-center text-gold-accent">
          <Coins className="w-5 h-5" />
        </div>
        <div>
          <span className="text-[10px] font-bold text-muted-light block uppercase tracking-wider">Cumulative Spend</span>
          <span className="text-xs font-bold text-on-surface block font-mono truncate max-w-32.5">
            Rp {stats.totalOmset.toLocaleString('id-ID')}
          </span>
        </div>
      </div>
    </div>
  );
}
