import React, { useCallback, useEffect, useState } from 'react';
import {
  User,
  ShoppingBag,
  Target,
  Trophy,
  Award,
  Sparkles,
  Coins,
  Gem,
  Copy,
  Check,
  Shield,
  KeyRound,
  Lock,
  UserPlus,
  CheckCircle2,
  AlertTriangle,
} from 'lucide-react';
import {
  ACHIEVEMENTS,
  COSMETIC_CATALOG,
  DAILY_MISSIONS,
  ECONOMY_CONFIG,
  SEASON_1_TRACK,
  WEEKLY_MISSIONS,
} from '../config/economy';
import {
  CosmeticCategory,
  CosmeticItem,
  LeaderboardEntry,
  LeaderboardPeriod,
  PublicPlayerProfile,
} from '../types/economy';
import { EconomyApiService } from '../services/economyApi';
import { applyTheme } from '../services/theme';
import { audioEngine } from '../services/audioEngine';
import { triggerHaptic } from '../services/haptics';
import { Card } from '../components/ui/Card';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { LoadingSpinner } from '../components/ui/LoadingSpinner';

type HubTab = 'profile' | 'shop' | 'missions' | 'leaderboard' | 'achievements' | 'season';

const getCosmetic = (id: string): CosmeticItem | undefined =>
  COSMETIC_CATALOG.find((c) => c.id === id);

export const EconomyHub: React.FC = () => {
  const [tab, setTab] = useState<HubTab>('profile');
  const [profile, setProfile] = useState<PublicPlayerProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  // Profile editing & recovery
  const [nameInput, setNameInput] = useState('');
  const [recoveryInput, setRecoveryInput] = useState('');
  const [savedRecoveryCode, setSavedRecoveryCode] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Shop filters & buy confirm
  const [shopCat, setShopCat] = useState<'all' | CosmeticCategory>('all');
  const [confirmBuy, setConfirmBuy] = useState<CosmeticItem | null>(null);

  // Leaderboard state
  const [lbPeriod, setLbPeriod] = useState<LeaderboardPeriod>('global');
  const [lbEntries, setLbEntries] = useState<LeaderboardEntry[]>([]);
  const [friendInput, setFriendInput] = useState('');

  const showMsg = (kind: 'ok' | 'err', text: string) => {
    setFeedback({ kind, text });
    if (kind === 'ok') {
      audioEngine.playSfx('select');
      triggerHaptic('success');
    } else {
      triggerHaptic('warning');
    }
  };

  const loadLeaderboard = useCallback(async (period: LeaderboardPeriod) => {
    const res = await EconomyApiService.getLeaderboard(period);
    if (res.success && res.data) {
      setLbEntries(res.data.entries);
    }
  }, []);

  useEffect(() => {
    let active = true;
    void (async () => {
      const res = await EconomyApiService.ensureProfile('Agent');
      if (!active) return;
      if (res.success && res.data) {
        setProfile(res.data.profile);
        setNameInput(res.data.profile.displayName);
        setSavedRecoveryCode(EconomyApiService.getStoredAuth()?.recoveryCode ?? null);
      } else {
        setFeedback({ kind: 'err', text: res.error || 'Could not load profile.' });
      }
      setLoading(false);
    })();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (tab === 'leaderboard') {
      void loadLeaderboard(lbPeriod);
    }
  }, [tab, lbPeriod, loadLeaderboard]);

  const copyText = async (val: string, tag: string) => {
    try {
      await navigator.clipboard.writeText(val);
      setCopiedKey(tag);
      setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleSaveName = async () => {
    setBusyId('name');
    const res = await EconomyApiService.updateName(nameInput);
    setBusyId(null);
    if (res.success && res.data) {
      setProfile(res.data.profile);
      showMsg('ok', 'Display name updated!');
    } else {
      showMsg('err', res.error || 'Invalid display name.');
    }
  };

  const handleRecover = async () => {
    setBusyId('recover');
    const res = await EconomyApiService.recoverAccount(recoveryInput);
    setBusyId(null);
    if (res.success && res.data) {
      setProfile(res.data.profile);
      setNameInput(res.data.profile.displayName);
      setSavedRecoveryCode(null);
      setRecoveryInput('');
      showMsg('ok', 'Account recovered securely on this device!');
    } else {
      showMsg('err', res.error || 'Invalid recovery code.');
    }
  };

  const handleBuy = async (item: CosmeticItem) => {
    setBusyId(item.id);
    const res = await EconomyApiService.buyItem(item.id);
    setBusyId(null);
    setConfirmBuy(null);
    if (res.success && res.data) {
      setProfile(res.data.profile);
      showMsg('ok', `Unlocked ${item.name}!`);
    } else {
      showMsg('err', res.error || 'Purchase failed.');
    }
  };

  const handleEquip = async (item: CosmeticItem) => {
    setBusyId(item.id);
    const res = await EconomyApiService.equipItem(item.id);
    setBusyId(null);
    if (res.success && res.data) {
      setProfile(res.data.profile);
      if (item.category === 'theme') {
        applyTheme(item.previewValue === 'dark' ? 'dark' : 'light');
      }
      showMsg('ok', `Equipped ${item.name}.`);
    } else {
      showMsg('err', res.error || 'Could not equip item.');
    }
  };

  const handleClaimMission = async (id: string) => {
    setBusyId(id);
    const res = await EconomyApiService.claimMission(id);
    setBusyId(null);
    if (res.success && res.data) {
      setProfile(res.data.profile);
      showMsg('ok', 'Mission reward claimed!');
    } else {
      showMsg('err', res.error || 'Unable to claim mission.');
    }
  };

  const handleClaimAchievement = async (id: string) => {
    setBusyId(id);
    const res = await EconomyApiService.claimAchievement(id);
    setBusyId(null);
    if (res.success && res.data) {
      setProfile(res.data.profile);
      showMsg('ok', 'Achievement claimed!');
    } else {
      showMsg('err', res.error || 'Unable to claim achievement.');
    }
  };

  const handleClaimSeasonTier = async (tier: number) => {
    setBusyId(`tier_${tier}`);
    const res = await EconomyApiService.claimSeasonTier(tier);
    setBusyId(null);
    if (res.success && res.data) {
      setProfile(res.data.profile);
      showMsg('ok', `Season Tier ${tier} reward claimed!`);
    } else {
      showMsg('err', res.error || 'Tier locked.');
    }
  };

  const handleAddFriend = async () => {
    setBusyId('friend');
    const res = await EconomyApiService.addFriend(friendInput);
    setBusyId(null);
    if (res.success && res.data) {
      setProfile(res.data.profile);
      setFriendInput('');
      showMsg('ok', 'Friend added!');
      void loadLeaderboard('friends');
    } else {
      showMsg('err', res.error || 'Invalid friend code.');
    }
  };

  if (loading) {
    return (
      <div className="min-h-[65vh] flex items-center justify-center">
        <LoadingSpinner size="lg" label="LOADING OPERATIVE PROFILE..." />
      </div>
    );
  }

  if (!profile) {
    return (
      <div className="max-w-md mx-auto px-4 py-16 text-center">
        <Card className="p-6 space-y-4">
          <AlertTriangle className="w-8 h-8 text-agency-danger mx-auto" />
          <h2 className="text-lg font-bold text-agency-text">Profile Unavailable</h2>
          <p className="text-xs text-agency-muted">{feedback?.text || 'Please try again shortly.'}</p>
        </Card>
      </div>
    );
  }

  const avatar = getCosmetic(profile.equipped.avatarId);
  const frame = getCosmetic(profile.equipped.frameId);
  const title = getCosmetic(profile.equipped.titleId);
  const plate = getCosmetic(profile.equipped.nameplateId);
  const xpPct = Math.min(100, Math.round((profile.xp / Math.max(1, profile.xpForNextLevel)) * 100));

  const tabs: Array<{ id: HubTab; label: string; icon: React.ReactNode }> = [
    { id: 'profile', label: 'Profile', icon: <User className="w-4 h-4" /> },
    { id: 'shop', label: 'Shop', icon: <ShoppingBag className="w-4 h-4" /> },
    { id: 'missions', label: 'Missions', icon: <Target className="w-4 h-4" /> },
    { id: 'leaderboard', label: 'Ranks', icon: <Trophy className="w-4 h-4" /> },
    { id: 'achievements', label: 'Badges', icon: <Award className="w-4 h-4" /> },
    { id: 'season', label: 'Season 1', icon: <Sparkles className="w-4 h-4" /> },
  ];

  const isEquipped = (item: CosmeticItem) =>
    profile.equipped.avatarId === item.id ||
    profile.equipped.frameId === item.id ||
    profile.equipped.titleId === item.id ||
    profile.equipped.nameplateId === item.id ||
    profile.equipped.themeId === item.id;

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-10 pb-safe space-y-6">
      {/* Persistent Operative Header & Two-Currency Wallet */}
      <Card variant="default" withReticle className="p-5 sm:p-6">
        <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
          <div className="flex items-center gap-4 min-w-0">
            <div
              className={`w-16 h-16 rounded-2xl bg-agency-bgSecondary flex items-center justify-center text-3xl shrink-0 ${
                frame?.previewValue || 'ring-1 ring-agency-border'
              }`}
            >
              {avatar?.previewValue || '🦅'}
            </div>
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className={`font-display text-xl sm:text-2xl truncate ${plate?.previewValue || 'text-agency-text'}`}>
                  {profile.displayName}
                </span>
                <Badge variant="classified" size="sm">
                  {profile.rank.badgeIcon} {profile.rank.label}
                </Badge>
              </div>
              <div className="text-xs font-mono text-agency-muted">
                {title?.previewValue || 'Field Rookie'} • LVL {profile.level} • Rating {profile.stats.rating}
              </div>
              <div className="w-48 sm:w-64 h-2 rounded-full bg-agency-surface overflow-hidden border border-agency-border">
                <div className="h-full bg-agency-accent transition-all" style={{ width: `${xpPct}%` }} />
              </div>
              <div className="text-[10px] font-mono text-agency-muted">
                XP {profile.xp} / {profile.xpForNextLevel}
              </div>
            </div>
          </div>

          {/* Wallet Strip */}
          <div className="flex items-center gap-2.5 w-full md:w-auto">
            <div className="flex-1 md:flex-initial px-4 py-2.5 rounded-xl bg-agency-bgSecondary border border-agency-border flex items-center gap-2">
              <Coins className="w-5 h-5 text-agency-amber" />
              <div>
                <div className="text-[10px] font-mono text-agency-muted">COINS</div>
                <div className="font-mono text-base font-black text-agency-text">{profile.coins}</div>
              </div>
            </div>
            <div className="flex-1 md:flex-initial px-4 py-2.5 rounded-xl bg-agency-bgSecondary border border-agency-border flex items-center gap-2">
              <Gem className="w-5 h-5 text-agency-accent" />
              <div>
                <div className="text-[10px] font-mono text-agency-muted">GEMS</div>
                <div className="font-mono text-base font-black text-agency-text">{profile.gems}</div>
              </div>
            </div>
          </div>
        </div>
      </Card>

      {/* Feedback Toast */}
      {feedback && (
        <div
          className={`px-4 py-2.5 rounded-xl border text-xs font-mono flex items-center justify-between gap-2 ${
            feedback.kind === 'ok'
              ? 'bg-agency-accent/10 border-agency-accent/40 text-agency-accent'
              : 'bg-agency-danger/10 border-agency-danger/40 text-agency-danger'
          }`}
        >
          <span>{feedback.text}</span>
          <button type="button" onClick={() => setFeedback(null)} className="underline">
            OK
          </button>
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-mono font-bold border shrink-0 transition-colors touch-manipulation ${
              tab === t.id
                ? 'bg-agency-accent text-agency-accentText border-agency-accent'
                : 'bg-agency-card text-agency-text border-agency-border hover:border-agency-accent/50'
            }`}
          >
            {t.icon}
            <span>{t.label}</span>
          </button>
        ))}
      </div>

      {/* PROFILE & WALLET TAB */}
      {tab === 'profile' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <div className="lg:col-span-2 space-y-5">
            {/* Career Stats */}
            <Card className="p-5 space-y-4">
              <h3 className="text-sm font-mono font-bold text-agency-text uppercase">Career Stats</h3>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
                {[
                  { label: 'Matches', val: profile.stats.totalMatches },
                  { label: 'Wins', val: profile.stats.wins },
                  { label: 'Losses', val: profile.stats.losses },
                  { label: 'Win Streak', val: profile.stats.bestStreak },
                  { label: 'Agent Wins', val: profile.stats.agentWins },
                  { label: 'Imposter Wins', val: profile.stats.imposterWins },
                  { label: 'Caught', val: profile.stats.imposterCaught },
                  { label: 'Coins Earned', val: profile.stats.totalCoinsEarned },
                ].map((s) => (
                  <div key={s.label} className="p-3 rounded-xl bg-agency-bgSecondary border border-agency-border">
                    <div className="font-mono text-lg font-black text-agency-text">{s.val}</div>
                    <div className="text-[10px] font-mono text-agency-muted uppercase">{s.label}</div>
                  </div>
                ))}
              </div>
            </Card>

            {/* Transaction Ledger */}
            <Card className="p-5 space-y-3">
              <h3 className="text-sm font-mono font-bold text-agency-text uppercase">Wallet Ledger</h3>
              {profile.transactions.length === 0 ? (
                <p className="text-xs text-agency-muted">No transactions yet.</p>
              ) : (
                <div className="divide-y divide-agency-border/60 max-h-64 overflow-y-auto">
                  {profile.transactions.map((tx) => (
                    <div key={tx.id} className="py-2.5 flex items-center justify-between text-xs gap-3">
                      <div className="min-w-0">
                        <div className="font-medium text-agency-text truncate">{tx.label}</div>
                        <div className="text-[10px] font-mono text-agency-muted">
                          {new Date(tx.createdAt).toLocaleDateString()}
                        </div>
                      </div>
                      <span
                        className={`font-mono font-bold shrink-0 ${
                          tx.amount >= 0 ? 'text-agency-accent' : 'text-agency-danger'
                        }`}
                      >
                        {tx.amount >= 0 ? '+' : ''}
                        {tx.amount} {tx.currency === 'coins' ? '🪙' : '💎'}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </div>

          <div className="space-y-5">
            {/* Edit Name & Friend Code */}
            <Card className="p-5 space-y-4">
              <h3 className="text-sm font-mono font-bold text-agency-text uppercase">Identity</h3>
              <div className="space-y-2">
                <label className="text-[10px] font-mono text-agency-muted uppercase block">Display Name</label>
                <div className="flex gap-2">
                  <input
                    value={nameInput}
                    onChange={(e) => setNameInput(e.target.value)}
                    maxLength={16}
                    className="flex-1 min-w-0 px-3 py-2 rounded-lg bg-agency-bgSecondary border border-agency-border text-sm text-agency-text"
                  />
                  <Button size="sm" isLoading={busyId === 'name'} onClick={handleSaveName}>
                    SAVE
                  </Button>
                </div>
              </div>

              <div className="p-3 rounded-xl bg-agency-bgSecondary border border-agency-border flex items-center justify-between">
                <div>
                  <div className="text-[10px] font-mono text-agency-muted">YOUR FRIEND CODE</div>
                  <div className="font-mono text-base font-black text-agency-accent tracking-widest">
                    {profile.friendCode}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void copyText(profile.friendCode, 'friend')}
                  className="p-2 rounded-lg bg-agency-card border border-agency-border text-agency-muted hover:text-agency-accent"
                  aria-label="Copy friend code"
                >
                  {copiedKey === 'friend' ? <Check className="w-4 h-4 text-agency-accent" /> : <Copy className="w-4 h-4" />}
                </button>
              </div>
            </Card>

            {/* Account Recovery */}
            <Card className="p-5 space-y-3">
              <div className="flex items-center gap-2 text-xs font-mono font-bold text-agency-text uppercase">
                <KeyRound className="w-4 h-4 text-agency-accent" />
                <span>Device Recovery</span>
              </div>

              {savedRecoveryCode && (
                <div className="p-3 rounded-xl bg-agency-amber/10 border border-agency-amber/35 space-y-2">
                  <div className="text-[11px] text-agency-text font-medium">
                    Save this secret code to restore your profile on another phone:
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-black text-agency-amber select-all">
                      {savedRecoveryCode}
                    </span>
                    <button
                      type="button"
                      onClick={() => void copyText(savedRecoveryCode, 'rec')}
                      className="text-[11px] font-mono underline text-agency-text"
                    >
                      {copiedKey === 'rec' ? 'COPIED' : 'COPY'}
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      EconomyApiService.clearRecoveryCodeLocally();
                      setSavedRecoveryCode(null);
                    }}
                    className="text-[10px] font-mono text-agency-muted underline"
                  >
                    I saved it — hide code
                  </button>
                </div>
              )}

              <div className="space-y-2">
                <input
                  value={recoveryInput}
                  onChange={(e) => setRecoveryInput(e.target.value)}
                  placeholder="SA-XXXX-XXXX-XXXX"
                  className="w-full px-3 py-2 rounded-lg bg-agency-bgSecondary border border-agency-border text-xs font-mono text-agency-text uppercase"
                />
                <Button
                  variant="secondary"
                  size="sm"
                  fullWidth
                  isLoading={busyId === 'recover'}
                  onClick={handleRecover}
                >
                  RECOVER ACCOUNT
                </Button>
              </div>
            </Card>
          </div>
        </div>
      )}

      {/* COSMETIC SHOP TAB */}
      {tab === 'shop' && (
        <div className="space-y-4">
          <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none">
            {(['all', 'avatar', 'frame', 'title', 'nameplate', 'theme'] as const).map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setShopCat(cat)}
                className={`px-3 py-1.5 rounded-lg text-xs font-mono font-bold border uppercase shrink-0 ${
                  shopCat === cat
                    ? 'bg-agency-surface border-agency-accent text-agency-accent'
                    : 'bg-agency-card border-agency-border text-agency-muted'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {COSMETIC_CATALOG.filter((i) => !i.seasonalOnly && (shopCat === 'all' || i.category === shopCat)).map(
              (item) => {
                const owned = profile.ownedItemIds.includes(item.id);
                const equipped = isEquipped(item);
                return (
                  <Card key={item.id} className="p-5 flex flex-col justify-between gap-4">
                    <div className="space-y-3">
                      <div className="flex items-center justify-between">
                        <Badge variant="neutral" size="sm">
                          {item.category}
                        </Badge>
                        <span className="text-[10px] font-mono uppercase text-agency-muted">{item.rarity}</span>
                      </div>
                      <div className="h-16 rounded-xl bg-agency-bgSecondary border border-agency-border flex items-center justify-center px-3">
                        {item.category === 'avatar' ? (
                          <span className="text-4xl">{item.previewValue}</span>
                        ) : item.category === 'frame' ? (
                          <div className={`w-12 h-12 rounded-xl bg-agency-card flex items-center justify-center text-xl ${item.previewValue}`}>
                            🦅
                          </div>
                        ) : item.category === 'nameplate' ? (
                          <span className={`font-display text-lg ${item.previewValue}`}>{profile.displayName}</span>
                        ) : (
                          <span className="font-mono text-xs font-bold text-agency-text">{item.previewValue}</span>
                        )}
                      </div>
                      <div>
                        <h4 className="font-bold text-agency-text text-sm">{item.name}</h4>
                        <p className="text-xs text-agency-muted mt-0.5">{item.description}</p>
                      </div>
                    </div>

                    {owned ? (
                      <Button
                        variant={equipped ? 'secondary' : 'outline'}
                        size="sm"
                        fullWidth
                        disabled={equipped}
                        isLoading={busyId === item.id}
                        onClick={() => void handleEquip(item)}
                      >
                        {equipped ? 'EQUIPPED' : 'EQUIP'}
                      </Button>
                    ) : (
                      <Button
                        variant="primary"
                        size="sm"
                        fullWidth
                        onClick={() => setConfirmBuy(item)}
                      >
                        BUY · {item.price} {item.currency === 'coins' ? 'COINS' : 'GEMS'}
                      </Button>
                    )}
                  </Card>
                );
              }
            )}
          </div>
          <p className="text-[11px] font-mono text-agency-muted text-center">
            100% cosmetic items — zero pay-to-win advantages, zero random loot boxes.
          </p>
        </div>
      )}

      {/* MISSIONS TAB */}
      {tab === 'missions' && (
        <div className="space-y-6">
          {[
            { title: `Daily Missions (Resets UTC ${profile.dailyKey})`, list: DAILY_MISSIONS, state: profile.dailyMissions },
            { title: `Weekly Challenges (Week ${profile.weeklyKey})`, list: WEEKLY_MISSIONS, state: profile.weeklyMissions },
          ].map((group) => (
            <div key={group.title} className="space-y-3">
              <h3 className="font-mono text-sm font-bold text-agency-text uppercase">{group.title}</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {group.list.map((m) => {
                  const st = group.state[m.id] ?? { progress: 0, claimed: false };
                  const done = st.progress >= m.target;
                  const pct = Math.min(100, Math.round((st.progress / m.target) * 100));
                  return (
                    <Card key={m.id} className="p-4 space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="font-bold text-sm text-agency-text">{m.title}</div>
                          <div className="text-xs text-agency-muted">{m.description}</div>
                        </div>
                        <span className="text-[11px] font-mono font-bold text-agency-accent shrink-0">
                          {st.progress}/{m.target}
                        </span>
                      </div>
                      <div className="h-2 rounded-full bg-agency-surface overflow-hidden">
                        <div className="h-full bg-agency-accent transition-all" style={{ width: `${pct}%` }} />
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-mono text-agency-muted">
                          +{m.rewardCoins} 🪙 {m.rewardGems > 0 ? `+${m.rewardGems} 💎 ` : ''}+{m.rewardXp} XP
                        </span>
                        <Button
                          size="sm"
                          variant={st.claimed ? 'secondary' : done ? 'primary' : 'outline'}
                          disabled={!done || st.claimed}
                          isLoading={busyId === m.id}
                          onClick={() => void handleClaimMission(m.id)}
                        >
                          {st.claimed ? 'CLAIMED' : done ? 'CLAIM' : 'LOCKED'}
                        </Button>
                      </div>
                    </Card>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* LEADERBOARD TAB */}
      {tab === 'leaderboard' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none">
              {(['global', 'friends', 'weekly', 'monthly', 'season'] as LeaderboardPeriod[]).map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setLbPeriod(p)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-mono font-bold uppercase border shrink-0 ${
                    lbPeriod === p
                      ? 'bg-agency-accent text-agency-accentText border-agency-accent'
                      : 'bg-agency-card text-agency-muted border-agency-border'
                  }`}
                >
                  {p}
                </button>
              ))}
            </div>

            {lbPeriod === 'friends' && (
              <div className="flex items-center gap-2">
                <input
                  value={friendInput}
                  onChange={(e) => setFriendInput(e.target.value)}
                  placeholder="Friend Code"
                  maxLength={6}
                  className="w-32 px-3 py-1.5 rounded-lg bg-agency-card border border-agency-border text-xs font-mono uppercase text-agency-text"
                />
                <Button size="sm" leftIcon={<UserPlus className="w-3.5 h-3.5" />} isLoading={busyId === 'friend'} onClick={handleAddFriend}>
                  ADD
                </Button>
              </div>
            )}
          </div>

          <Card className="overflow-x-auto">
            <table className="w-full text-left text-xs font-mono border-collapse">
              <thead>
                <tr className="border-b border-agency-border bg-agency-bgSecondary text-agency-muted">
                  <th className="p-3">#</th>
                  <th className="p-3">Agent</th>
                  <th className="p-3">Rank</th>
                  <th className="p-3">LVL</th>
                  <th className="p-3">Wins</th>
                  <th className="p-3 text-right">{lbPeriod === 'global' ? 'Rating' : 'Score'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-agency-border/60">
                {lbEntries.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="p-6 text-center text-agency-muted">
                      No ranked operatives yet. Finish a verified match to appear here!
                    </td>
                  </tr>
                ) : (
                  lbEntries.map((e) => {
                    const av = getCosmetic(e.avatarId);
                    const fr = getCosmetic(e.frameId);
                    return (
                      <tr key={e.accountId} className="hover:bg-agency-bgSecondary/60">
                        <td className="p-3 font-black text-agency-accent">{e.position}</td>
                        <td className="p-3">
                          <div className="flex items-center gap-2.5">
                            <span className={`w-8 h-8 rounded-lg bg-agency-bgSecondary flex items-center justify-center text-base ${fr?.previewValue || ''}`}>
                              {av?.previewValue || '🦅'}
                            </span>
                            <div>
                              <div className="font-bold text-agency-text">{e.displayName}</div>
                              <div className="text-[10px] text-agency-muted">{e.friendCode}</div>
                            </div>
                          </div>
                        </td>
                        <td className="p-3">{e.rank.badgeIcon} {e.rank.label}</td>
                        <td className="p-3">{e.level}</td>
                        <td className="p-3">{e.wins}</td>
                        <td className="p-3 text-right font-black text-agency-text">{e.periodScore}</td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </Card>
        </div>
      )}

      {/* ACHIEVEMENTS TAB */}
      {tab === 'achievements' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {ACHIEVEMENTS.map((a) => {
            const claimed = profile.claimedAchievementIds.includes(a.id);
            const cur = a.metric === 'level' ? profile.level : profile.stats[a.metric];
            const done = cur >= a.target;
            return (
              <Card key={a.id} className="p-4 flex items-center justify-between gap-3">
                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-2">
                    {claimed ? (
                      <CheckCircle2 className="w-4 h-4 text-agency-accent shrink-0" />
                    ) : (
                      <Shield className="w-4 h-4 text-agency-muted shrink-0" />
                    )}
                    <span className="font-bold text-sm text-agency-text truncate">{a.title}</span>
                  </div>
                  <p className="text-xs text-agency-muted">{a.description}</p>
                  <div className="text-[10px] font-mono text-agency-muted">
                    {Math.min(cur, a.target)}/{a.target} • +{a.rewardCoins} 🪙 +{a.rewardGems} 💎 +{a.rewardXp} XP
                  </div>
                </div>
                <Button
                  size="sm"
                  variant={claimed ? 'secondary' : done ? 'primary' : 'outline'}
                  disabled={!done || claimed}
                  isLoading={busyId === a.id}
                  onClick={() => void handleClaimAchievement(a.id)}
                >
                  {claimed ? 'CLAIMED' : done ? 'CLAIM' : 'LOCKED'}
                </Button>
              </Card>
            );
          })}
        </div>
      )}

      {/* SEASON 1 TAB */}
      {tab === 'season' && (
        <div className="space-y-4">
          <Card className="p-5 sm:p-6 space-y-2 border-agency-accent/40">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <Badge variant="classified" size="sm" withDot>
                  FREE REWARD TRACK
                </Badge>
                <h3 className="font-display text-2xl font-black text-agency-text mt-1">
                  {ECONOMY_CONFIG.currentSeason.name}
                </h3>
                <p className="text-xs text-agency-muted">
                  {ECONOMY_CONFIG.currentSeason.startDate} → {ECONOMY_CONFIG.currentSeason.endDate}
                </p>
              </div>
              <div className="text-right font-mono">
                <div className="text-[10px] text-agency-muted">SEASON XP</div>
                <div className="text-2xl font-black text-agency-accent">{profile.seasonXp}</div>
              </div>
            </div>
            <div className="p-3 rounded-xl bg-agency-bgSecondary border border-dashed border-agency-border text-[11px] font-mono text-agency-muted flex items-center gap-2">
              <Lock className="w-4 h-4 shrink-0" />
              <span>Optional Premium Track coming in a future approved release — no payments or ads active.</span>
            </div>
          </Card>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            {SEASON_1_TRACK.map((t) => {
              const claimed = profile.claimedSeasonTiers.includes(t.tier);
              const unlocked = profile.seasonXp >= t.requiredXp;
              return (
                <Card key={t.tier} className={`p-4 space-y-2.5 text-center ${unlocked ? 'border-agency-accent/50' : ''}`}>
                  <div className="text-[10px] font-mono font-bold text-agency-muted">TIER {t.tier}</div>
                  <div className="font-bold text-xs text-agency-text min-h-[32px] flex items-center justify-center">
                    {t.label}
                  </div>
                  <div className="text-[10px] font-mono text-agency-muted">{t.requiredXp} XP</div>
                  <Button
                    size="sm"
                    fullWidth
                    variant={claimed ? 'secondary' : unlocked ? 'primary' : 'outline'}
                    disabled={!unlocked || claimed}
                    isLoading={busyId === `tier_${t.tier}`}
                    onClick={() => void handleClaimSeasonTier(t.tier)}
                  >
                    {claimed ? 'CLAIMED' : unlocked ? 'CLAIM' : 'LOCKED'}
                  </Button>
                </Card>
              );
            })}
          </div>
        </div>
      )}

      {/* Buy Confirmation Modal */}
      {confirmBuy && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          onClick={() => setConfirmBuy(null)}
        >
          <Card className="w-full max-w-sm p-6 space-y-4" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-lg font-extrabold text-agency-text">Confirm Purchase</h3>
            <p className="text-sm text-agency-muted">
              Unlock <strong className="text-agency-text">{confirmBuy.name}</strong> for{' '}
              <strong className="text-agency-accent">
                {confirmBuy.price} {confirmBuy.currency === 'coins' ? 'Agent Coins' : 'Agent Gems'}
              </strong>
              ?
            </p>
            <div className="flex gap-2">
              <Button variant="secondary" fullWidth onClick={() => setConfirmBuy(null)}>
                CANCEL
              </Button>
              <Button
                variant="primary"
                fullWidth
                isLoading={busyId === confirmBuy.id}
                onClick={() => void handleBuy(confirmBuy)}
              >
                CONFIRM
              </Button>
            </div>
          </Card>
        </div>
      )}
    </div>
  );
};

export default EconomyHub;
