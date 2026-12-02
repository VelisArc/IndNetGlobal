'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  ChevronDown,
  Gift,
  Plus,
  RefreshCw,
  Star,
  Wallet as WalletIcon,
} from 'lucide-react';
import { Toaster, toast } from 'sonner';
import { apiErrorMessage, apiGet, apiPost } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Input } from '@/components/ui/input';

interface LoyaltyAccount {
  id: string;
  status: string;
  current_balance: number;
  pending_balance: number;
  lifetime_points_earned: number;
  lifetime_points_spent: number;
  current_tier_id?: string | null;
  tier_expires_at?: string | null;
  customer_id: string;
}

interface LoyaltyTransaction {
  id: string;
  type: 'earn' | 'spend' | 'expire' | 'adjust' | 'refund';
  status: 'pending' | 'completed' | 'reversed' | 'failed';
  points: number;
  balance_after: number;
  description?: string | null;
  created_at?: string | null;
}

interface LoyaltyReward {
  id: string;
  name: string;
  description: string;
  reward_type: string;
  points_cost: number;
  status: string;
  stock_remaining: number;
  image_url?: string | null;
}

interface LoyaltyTier {
  id: string;
  name: string;
  level: string;
  min_points: number;
  points_multiplier: number;
  benefits: string[];
}

export default function LoyaltyPage() {
  const [account, setAccount] = useState<LoyaltyAccount | null>(null);
  const [transactions, setTransactions] = useState<LoyaltyTransaction[]>([]);
  const [rewards, setRewards] = useState<LoyaltyReward[]>([]);
  const [tiers, setTiers] = useState<LoyaltyTier[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [modal, setModal] = useState<'earn' | 'redeem' | null>(null);
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({ points: '', reference_type: '', reference_id: '', description: '' });

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [a, t, r, ts] = await Promise.allSettled([
        apiGet<{ data: LoyaltyAccount }>('/private/loyalty/accounts'),
        apiGet<{ data: LoyaltyTransaction[]; total: number }>('/private/loyalty/transactions?page=1&limit=50'),
        apiGet<LoyaltyReward[]>('/private/loyalty/rewards'),
        apiGet<LoyaltyTier[]>('/private/loyalty/tiers'),
      ]);
      if (a.status === 'fulfilled') setAccount(a.value.data);
      if (t.status === 'fulfilled') setTransactions(Array.isArray(t.value.data) ? t.value.data : []);
      if (r.status === 'fulfilled') setRewards(Array.isArray(r.value) ? r.value : []);
      if (ts.status === 'fulfilled') setTiers(Array.isArray(ts.value) ? ts.value : []);
    } catch (caught) {
      setError(apiErrorMessage(caught, 'Could not load loyalty data.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const tier = tiers.find((t) => t.id === account?.current_tier_id) || tiers[0];
  const nextTier = tiers.length > 1 ? tiers.find((t) => t.min_points > (account?.lifetime_points_earned || 0)) : null;

  const openEarn = () => { setForm({ points: '', reference_type: '', reference_id: '', description: '' }); setModal('earn'); };
  const openRedeem = () => setModal('redeem');
  const closeModal = () => setModal(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    const points = Number(form.points);
    if (!points || points <= 0) { toast.error('Enter valid points'); setBusy(false); return; }
    try {
      if (modal === 'earn') {
        await apiPost('/private/loyalty/points/earn', {
          loyalty_account_id: account!.id,
          points,
          reference_type: form.reference_type || undefined,
          reference_id: form.reference_id || undefined,
          description: form.description || undefined,
        });
        toast.success('Points earned');
      }
      closeModal();
      void load();
    } catch (caught) {
      toast.error(apiErrorMessage(caught, 'Operation failed'));
    } finally {
      setBusy(false);
    }
  };

  const redeem = async (reward: LoyaltyReward) => {
    setBusy(true);
    try {
      await apiPost('/private/loyalty/rewards/redeem', {
        loyalty_account_id: account!.id,
        reward_id: reward.id,
      });
      toast.success(`Redeemed "${reward.name}"`);
      closeModal();
      void load();
    } catch (caught) {
      toast.error(apiErrorMessage(caught, 'Redemption failed'));
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-5">
        <Toaster position="top-right" richColors />
        <div className="space-y-3">
          <Skeleton className="h-12 w-3/4" />
          <Skeleton className="h-32 w-full" />
          {[0, 1, 2].map((i) => <Skeleton key={i} className="h-16 w-full" />)}
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="border border-rose-200 bg-rose-50/60 p-6 text-center">
        <p className="text-sm font-semibold text-rose-900">{error}</p>
        <Button size="sm" variant="outline" onClick={() => void load()}>Try again</Button>
      </div>
    );
  }

  if (!account) {
    return (
      <div className="space-y-5">
        <Toaster position="top-right" richColors />
        <header className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-lg font-semibold text-slate-900">Loyalty &amp; rewards</h1>
            <p className="mt-1 text-sm text-slate-500">Earn points on purchases and redeem them for rewards.</p>
          </div>
        </header>
        <div className="border border-slate-200 bg-white p-8 rounded-xl text-center">
          <Gift className="mx-auto h-8 w-8 text-slate-400" />
          <h2 className="mt-3 text-sm font-semibold text-slate-900">No loyalty account yet</h2>
          <p className="mt-1 text-xs text-slate-500">Initialize your loyalty account to start earning points.</p>
          <Button className="mt-4" onClick={openEarn}>Initialize account</Button>
        </div>
      </div>
    );
  }

  const progress = nextTier ? Math.min(100, ((account.lifetime_points_earned - tier.min_points) / (nextTier.min_points - tier.min_points)) * 100) : 100;

  return (
    <div className="space-y-5">
      <Toaster position="top-right" richColors />

      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold text-slate-900">Loyalty &amp; rewards</h1>
          <p className="mt-1 text-sm text-slate-500">
            Earn points on every purchase and redeem them for rewards. Your tier
            improves as you earn more lifetime points.
          </p>
        </div>
        <Button size="sm" variant="outline" onClick={() => void load()} disabled={loading}>
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh
        </Button>
      </header>

      <section className="grid gap-4 sm:grid-cols-4">
        <Card className="p-5">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-[11px] font-medium text-slate-500 uppercase tracking-wider">Available points</p>
              <p className="mt-1 text-3xl font-bold text-slate-900">{account.current_balance.toLocaleString('en-IN')}</p>
            </div>
            <WalletIcon className="h-8 w-8 text-slate-300" />
          </div>
        </Card>
        <Card className="p-5">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-[11px] font-medium text-slate-500 uppercase tracking-wider">Lifetime earned</p>
              <p className="mt-1 text-xl font-semibold text-slate-900">{account.lifetime_points_earned.toLocaleString('en-IN')}</p>
            </div>
            <Star className="h-8 w-8 text-amber-500" />
          </div>
        </Card>
        <Card className="p-5">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-[11px] font-medium text-slate-500 uppercase tracking-wider">Current tier</p>
              <p className="mt-1 text-xl font-semibold text-slate-900">{tier?.name || '—'}</p>
            </div>
            <Gift className="h-8 w-8 text-emerald-500" />
          </div>
        </Card>
        <Card className="p-5">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-[11px] font-medium text-slate-500 uppercase tracking-wider">Points spent</p>
              <p className="mt-1 text-xl font-semibold text-slate-900">{account.lifetime_points_spent.toLocaleString('en-IN')}</p>
            </div>
            <Plus className="h-8 w-8 text-slate-300" />
          </div>
        </Card>
      </section>

      {nextTier && (
        <Card className="p-5">
          <div className="flex items-center justify-between mb-3">
            <div>
              <p className="text-[11px] font-medium text-slate-500 uppercase tracking-wider">Next tier: {nextTier.name}</p>
              <p className="text-xs text-slate-500">{account.lifetime_points_earned} / {nextTier.min_points} lifetime points</p>
            </div>
            <Star className="h-5 w-5 text-amber-500" />
          </div>
          <div className="w-full bg-slate-200 rounded-full h-2">
            <div className="bg-amber-600 h-2 rounded-full" style={{ width: `${progress}%` }} />
          </div>
          <p className="mt-2 text-xs text-slate-500">{nextTier.min_points - account.lifetime_points_earned} points to reach {nextTier.name}</p>
        </Card>
      )}

      <section className="grid gap-4 sm:grid-cols-3 lg:grid-cols-4">
        <div className="col-span-full lg:col-span-3">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-semibold text-slate-900">Rewards catalog</h2>
            <Button size="sm" onClick={openRedeem}><Gift className="h-3.5 w-3.5" /> Redeem reward</Button>
          </div>
          <Card>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-left text-[11px] font-semibold text-slate-500 uppercase">
                    <th className="pb-3 pr-2">Reward</th>
                    <th className="pb-3 pr-2">Type</th>
                    <th className="pb-3 pr-2">Cost</th>
                    <th className="pb-3 pr-2">Stock</th>
                    <th className="pb-3 pr-2">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {rewards.length === 0 ? (
                    <tr><td colSpan={5} className="p-4 text-center text-slate-500 text-sm">No rewards available.</td></tr>
                  ) : (
                    rewards.map((reward) => (
                      <tr key={reward.id} className="border-b border-slate-100 hover:bg-slate-50">
                        <td className="p-3 font-medium text-slate-900">{reward.name}</td>
                        <td className="p-3 text-slate-600">{reward.reward_type}</td>
                        <td className="p-3 font-medium text-slate-900">{reward.points_cost.toLocaleString('en-IN')} pts</td>
                        <td className="p-3 text-slate-600">{reward.stock_remaining === 0 ? 'Out of stock' : reward.stock_remaining}</td>
                        <td className="p-3">
                          {reward.stock_remaining > 0 && account.current_balance >= reward.points_cost ? (
                            <Button size="sm" onClick={() => redeem(reward)} disabled={busy}>{busy ? '…' : 'Redeem'}</Button>
                          ) : reward.stock_remaining === 0 ? (
                            <Button size="sm" variant="outline" disabled className="text-slate-400">Out of stock</Button>
                          ) : (
                            <Button size="sm" variant="outline" disabled className="text-slate-400">Insufficient points</Button>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
        <div className="lg:col-span-1">
          <Card className="p-5">
            <h2 className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-3">Tiers</h2>
            {tiers.map((t) => (
              <div key={t.id} className="mb-2 p-3 rounded border text-sm">
                <div className="flex justify-between">
                  <span className="font-medium">{t.name}</span>
                  <span className="text-slate-500">Lvl {t.level}</span>
                </div>
                <div className="text-[10px] text-slate-500 mt-1">{t.min_points} pts to unlock · {Number(t.points_multiplier).toFixed(2)}× multiplier</div>
              </div>
            ))}
          </Card>
        </div>
      </section>

      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="col-span-full lg:col-span-3">
          <h2 className="text-sm font-semibold text-slate-900 mb-3">Transaction history</h2>
          <Card>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-left text-[11px] font-semibold text-slate-500 uppercase">
                    <th className="pb-3 pr-2">Date</th>
                    <th className="pb-3 pr-2">Type</th>
                    <th className="pb-3 pr-2">Points</th>
                    <th className="pb-3 pr-2">Balance</th>
                    <th className="pb-3 pr-2">Description</th>
                    <th className="pb-3 pr-2">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {transactions.length === 0 ? (
                    <tr><td colSpan={6} className="p-4 text-center text-slate-500 text-sm">No transactions yet.</td></tr>
                  ) : (
                    transactions.map((tx) => (
                      <tr key={tx.id} className="border-b border-slate-100 hover:bg-slate-50">
                        <td className="p-3 text-slate-600">{tx.created_at ? new Date(tx.created_at).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }) : '—'}</td>
                        <td className="p-3 font-medium text-slate-900">{tx.type.toUpperCase()}</td>
                        <td className="p-3 font-medium">{tx.type === 'earn' ? '+' : '–'}{tx.points.toLocaleString('en-IN')} pts</td>
                        <td className="p-3 text-slate-600">{tx.balance_after.toLocaleString('en-IN')} pts</td>
                        <td className="p-3 text-slate-500 truncate max-w-[160px]" title={tx.description || '-'}>{tx.description || '-'}</td>
                        <td className="p-3">
                          <span className={`inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-medium ${
                            tx.status === 'completed' ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'
                          }`}>{tx.status}</span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      </section>

      {modal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center" onClick={closeModal}>
          <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={(e) => e.stopPropagation()} />
          <Card className="relative w-full max-w-md mx-auto p-6 bg-white shadow-xl">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-sm font-semibold text-slate-900">{modal === 'earn' ? 'Award points' : 'Redeem reward'}</h2>
              <Button size="sm" variant="outline" onClick={closeModal}><ChevronDown className="h-4 w-4" /></Button>
            </div>
            {modal === 'earn' ? (
              <form onSubmit={submit} className="space-y-3">
                <div className="space-y-2">
                  <label htmlFor="points" className="block text-xs font-medium text-slate-700">Points to award</label>
                  <Input id="points" type="number" min="1" placeholder="0" value={form.points} onChange={(e) => setForm({ ...form, points: e.target.value })} disabled={busy} required />
                </div>
                <div className="space-y-2">
                  <label htmlFor="reference_type" className="block text-xs font-medium text-slate-700">Reference type</label>
                  <Input id="reference_type" placeholder="e.g. order, review" value={form.reference_type} onChange={(e) => setForm({ ...form, reference_type: e.target.value })} disabled={busy} />
                </div>
                <div className="space-y-2">
                  <label htmlFor="reference_id" className="block text-xs font-medium text-slate-700">Reference id</label>
                  <Input id="reference_id" placeholder="Optional linked record id" value={form.reference_id} onChange={(e) => setForm({ ...form, reference_id: e.target.value })} disabled={busy} />
                </div>
                <div className="space-y-2">
                  <label htmlFor="description" className="block text-xs font-medium text-slate-700">Description</label>
                  <Input id="description" placeholder="Why are points being awarded?" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} disabled={busy} />
                </div>
                <div className="flex items-center justify-between gap-3 pt-4 border-t">
                  <Button type="button" variant="outline" size="sm" onClick={closeModal} disabled={busy}>Cancel</Button>
                  <Button type="submit" size="sm" disabled={busy} className="w-32">{busy ? '…' : 'Award points'}</Button>
                </div>
              </form>
            ) : (
              <div className="space-y-3">
                <p className="text-sm text-slate-600">Select a reward from the catalog to redeem it against your points balance.</p>
                <Button size="sm" variant="outline" className="w-full" onClick={closeModal}>Browse catalog</Button>
              </div>
            )}
          </Card>
        </div>
      )}
    </div>
  );
}
