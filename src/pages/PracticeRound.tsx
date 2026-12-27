import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Shield,
  ShieldAlert,
  Sparkles,
  CheckCircle2,
  AlertTriangle,
  ArrowRight,
  ArrowLeft,
  Vote,
  Trophy,
  Eye,
  MessageSquare,
  RotateCcw,
  Languages,
  Play,
} from 'lucide-react';
import { Card } from '../components/ui/Card';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { RoomAccessModal } from '../components/preview/RoomAccessModal';
import { audioEngine } from '../services/audioEngine';
import { triggerHaptic } from '../services/haptics';

interface PracticePlayer {
  id: 'rohan' | 'meera' | 'kabir';
  name: string;
  clueHi: string;
  clueEn: string;
  tag: 'good' | 'risky' | 'suspicious';
  whyHi: string;
  whyEn: string;
}

const PRACTICE_PLAYERS: PracticePlayer[] = [
  {
    id: 'rohan',
    name: 'ROHAN',
    clueHi: '“Garam aata hai aur slice karke khate hain.”',
    clueEn: '“Served hot and eaten in slices.”',
    tag: 'good',
    whyHi: 'SMART CLUE: Baaki Agents samajh jayenge ki yeh Pizza hai, par Imposter ko seedha word nahi milega!',
    whyEn: 'SMART CLUE: Fellow Agents instantly know you mean Pizza without handing the word to the Imposter.',
  },
  {
    id: 'meera',
    name: 'MEERA',
    clueHi: '“Cheesy Italian bread — box mein party par aata hai!”',
    clueEn: '“Cheesy Italian bread delivered in a party box!”',
    tag: 'risky',
    whyHi: 'RISKY CLUE: Itna direct clue dene se Imposter secret word guess kar sakta hai (khaaskar Duel Mode mein!).',
    whyEn: 'RISKY CLUE: Too specific! The Imposter can easily deduce the secret word.',
  },
  {
    id: 'kabir',
    name: 'KABIR',
    clueHi: '“Haan woh bahut tasty hota hai, sabko pasand aata hai!”',
    clueEn: '“Yeah it is super tasty, everyone loves it!”',
    tag: 'suspicious',
    whyHi: 'SUSPICIOUS CLUE: Yeh line kisi bhi khane par lagti hai! Lagta hai Kabir ko secret word pata hi nahi.',
    whyEn: 'SUSPICIOUS CLUE: Way too generic — fits any food! Kabir likely does not know the word.',
  },
];

export const PracticeRound: React.FC = () => {
  const [step, setStep] = useState(0);
  const [lang, setLang] = useState<'hi' | 'en'>('hi');
  const [roleRevealed, setRoleRevealed] = useState(false);
  const [inspectedClue, setInspectedClue] = useState<PracticePlayer['id'] | null>(null);
  const [pickedQuestion, setPickedQuestion] = useState<number | null>(null);
  const [votedPlayer, setVotedPlayer] = useState<PracticePlayer['id'] | null>(null);
  const [voteSubmitted, setVoteSubmitted] = useState(false);
  const [isModalOpen, setIsModalOpen] = useState(false);

  const isHi = lang === 'hi';
  const totalSteps = 6;
  const progressPct = Math.round(((step + 1) / totalSteps) * 100);

  const goNext = () => {
    triggerHaptic('tap');
    audioEngine.playSfx('select');
    setStep((s) => Math.min(totalSteps - 1, s + 1));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const goBack = () => {
    triggerHaptic('tap');
    setStep((s) => Math.max(0, s - 1));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const resetPractice = () => {
    triggerHaptic('tap');
    setStep(0);
    setRoleRevealed(false);
    setInspectedClue(null);
    setPickedQuestion(null);
    setVotedPlayer(null);
    setVoteSubmitted(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleCastPracticeVote = () => {
    if (!votedPlayer) return;
    setVoteSubmitted(true);
    if (votedPlayer === 'kabir') {
      triggerHaptic('success');
      audioEngine.playSfx('correctImposter');
    } else {
      triggerHaptic('warning');
      audioEngine.playSfx('wrongElimination');
    }
  };

  const checkQuestions = isHi
    ? [
        {
          q: '“Iska shape kaisa hota hai?”',
          good: true,
          note: 'Best sawal! Asli Agent turant “round / triangular slice” bolega, Imposter confuse ho jayega!',
        },
        {
          q: '“Kya yeh Pizza hai?”',
          good: false,
          note: 'Galat! Exact secret word seedha bolne se Imposter ko free hint mil jayega.',
        },
      ]
    : [
        {
          q: '“What shape is it usually?”',
          good: true,
          note: 'Great check-question! Real Agents think of round/triangle slices immediately; an Imposter hesitates.',
        },
        {
          q: '“Is it Pizza?”',
          good: false,
          note: 'Too direct! Never blurt out the secret word during discussion.',
        },
      ];

  return (
    <div className="max-w-lg sm:max-w-2xl mx-auto px-4 py-6 sm:py-10 pb-safe space-y-5">
      {/* Top Practice Banner */}
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <Badge variant="warning" size="md" withDot>
          <Sparkles className="w-3.5 h-3.5 mr-1" />
          {isHi ? 'PRACTICE TUTORIAL // DEMO ONLY' : 'PRACTICE TUTORIAL // FICTIONAL'}
        </Badge>

        <div className="inline-flex items-center gap-1 p-0.5 rounded-lg bg-agency-card border border-agency-border">
          <Languages className="w-3.5 h-3.5 text-agency-accent ml-1.5" />
          <button
            type="button"
            onClick={() => setLang('hi')}
            className={`px-2.5 py-1 rounded text-[10px] font-mono font-bold ${
              isHi ? 'bg-agency-accent text-agency-dark' : 'text-agency-muted'
            }`}
          >
            हिन्दी
          </button>
          <button
            type="button"
            onClick={() => setLang('en')}
            className={`px-2.5 py-1 rounded text-[10px] font-mono font-bold ${
              !isHi ? 'bg-agency-accent text-agency-dark' : 'text-agency-muted'
            }`}
          >
            EN
          </button>
        </div>
      </div>

      {/* Step Progress */}
      <div className="space-y-2">
        <div className="flex items-center justify-between text-[11px] font-mono text-agency-muted">
          <span>
            {isHi ? `STEP ${step + 1} OF ${totalSteps}` : `STEP ${step + 1} / ${totalSteps}`}
          </span>
          <span className="text-agency-accent font-bold">{progressPct}%</span>
        </div>
        <div className="w-full h-2 rounded-full bg-agency-surface overflow-hidden border border-agency-border">
          <div
            className="h-full bg-agency-accent transition-all duration-300"
            style={{ width: `${progressPct}%` }}
          />
        </div>
      </div>

      <p className="text-[11px] font-mono text-agency-muted text-center bg-agency-surface/60 border border-dashed border-agency-border rounded-lg px-3 py-2">
        {isHi
          ? 'Yeh sirf offline practice round hai (fictional players) — real multiplayer room nahi hai.'
          : 'Offline fictional practice round only — does not connect to or expose any real match.'}
      </p>

      {/* STEP 0: INTRO */}
      {step === 0 && (
        <Card variant="elevated" withReticle className="p-5 sm:p-7 space-y-5 animate-card-pop">
          <div className="text-center space-y-2">
            <h1 className="text-2xl sm:text-3xl font-black text-white">
              {isHi ? 'IMPOSTER KO KAISE PAKDEIN?' : 'HOW TO FIND THE IMPOSTER'}
            </h1>
            <p className="text-sm text-agency-muted">
              {isHi
                ? 'Sirf 60 second mein khel kar samjhiye — koi tension nahi!'
                : 'Play a quick 60-second fictional round to learn the exact live rules.'}
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="p-4 rounded-xl bg-agency-accent/10 border border-agency-accent/40 space-y-1.5">
              <div className="flex items-center gap-2 text-agency-accent font-mono text-xs font-bold">
                <Shield className="w-4 h-4" />
                {isHi ? 'SECRET AGENTS' : 'SECRET AGENTS'}
              </div>
              <p className="text-xs text-slate-200 leading-relaxed">
                {isHi
                  ? 'Sabhi Agents ko ek hi Secret Word milta hai. Unka kaam: Imposter ko pehchanna!'
                  : 'All Agents share the exact same secret word. Goal: spot the Imposter.'}
              </p>
            </div>
            <div className="p-4 rounded-xl bg-agency-danger/10 border border-agency-danger/40 space-y-1.5">
              <div className="flex items-center gap-2 text-agency-danger font-mono text-xs font-bold">
                <ShieldAlert className="w-4 h-4" />
                {isHi ? '1 IMPOSTER' : '1 IMPOSTER'}
              </div>
              <p className="text-xs text-slate-200 leading-relaxed">
                {isHi
                  ? 'Sirf 1 player Imposter hota hai jise Secret Word NAHI pata hota. Woh chhup kar act karta hai!'
                  : 'Exactly 1 player is the Imposter with NO secret word. Goal: blend in and survive!'}
              </p>
            </div>
          </div>

          <Button variant="primary" size="lg" fullWidth rightIcon={<ArrowRight className="w-4 h-4" />} onClick={goNext}>
            {isHi ? 'PRACTICE SHURU KAREIN' : 'START PRACTICE ROUND'}
          </Button>
        </Card>
      )}

      {/* STEP 1: SAMPLE ROLE REVEAL */}
      {step === 1 && (
        <Card variant="elevated" withReticle className="p-5 sm:p-7 space-y-5 animate-card-pop">
          <div className="text-center space-y-1">
            <Badge variant="classified" size="sm">
              {isHi ? 'YOUR PRACTICE ROLE' : 'SAMPLE ROLE REVEAL'}
            </Badge>
            <h2 className="text-xl sm:text-2xl font-black text-white">
              {isHi ? 'Apna Secret Role Kholein' : 'Tap to Reveal Your Role'}
            </h2>
          </div>

          {!roleRevealed ? (
            <button
              type="button"
              onClick={() => {
                setRoleRevealed(true);
                triggerHaptic('reveal');
                audioEngine.playSfx('roleReveal');
              }}
              className="w-full py-12 px-4 rounded-2xl bg-gradient-to-b from-agency-surface to-agency-bg border-2 border-dashed border-agency-accent/60 hover:border-agency-accent text-center space-y-3 transition-all animate-pulse-glow touch-manipulation"
            >
              <Eye className="w-10 h-10 text-agency-accent mx-auto" />
              <div className="font-mono text-sm font-extrabold text-agency-accent">
                {isHi ? 'TAP KAREIN — ROLE DEKHEIN' : 'TAP TO DECRYPT DOSSIER'}
              </div>
              <div className="text-xs text-agency-muted">
                {isHi ? '(Asli game mein yeh sirf aapko dikhega)' : '(Private to your screen in real games)'}
              </div>
            </button>
          ) : (
            <div className="p-5 rounded-2xl bg-agency-accent/10 border-2 border-agency-accent space-y-3 text-center animate-role-reveal">
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-agency-accent/20 text-agency-accent font-mono text-xs font-bold">
                <Shield className="w-4 h-4" />
                {isHi ? 'AAP EK SECRET AGENT HO' : 'YOU ARE A SECRET AGENT'}
              </div>
              <div>
                <div className="text-[10px] font-mono text-agency-muted uppercase tracking-widest">
                  CATEGORY: FOOD
                </div>
                <div className="text-4xl font-mono font-black text-white tracking-wider text-glow mt-1">
                  PIZZA
                </div>
              </div>
              <p className="text-xs text-slate-200 leading-relaxed">
                {isHi
                  ? 'Ab aisa clue dena ki Rohan/Meera samajh jayein aap word jaante ho — par seedha “Pizza” ya “cheese” mat bolna!'
                  : 'Give a clue that proves you know the word without revealing it directly to the Imposter.'}
              </p>
            </div>
          )}

          <div className="flex gap-2">
            <Button variant="secondary" size="md" onClick={goBack} leftIcon={<ArrowLeft className="w-4 h-4" />}>
              {isHi ? 'BACK' : 'BACK'}
            </Button>
            <Button
              variant="primary"
              size="md"
              fullWidth
              disabled={!roleRevealed}
              rightIcon={<ArrowRight className="w-4 h-4" />}
              onClick={goNext}
            >
              {isHi ? 'AB CLUES DEKHEIN' : 'COMPARE CLUES'}
            </Button>
          </div>
        </Card>
      )}

      {/* STEP 2: COMPARE CLUES */}
      {step === 2 && (
        <Card variant="elevated" withReticle className="p-5 sm:p-7 space-y-5 animate-card-pop">
          <div className="space-y-1 text-center">
            <Badge variant="neutral" size="sm">
              {isHi ? 'SECRET WORD: PIZZA' : 'SECRET WORD: PIZZA'}
            </Badge>
            <h2 className="text-xl sm:text-2xl font-black text-white">
              {isHi ? 'Clues Compare Karein' : 'Compare Player Clues'}
            </h2>
            <p className="text-xs text-agency-muted">
              {isHi
                ? 'Har player ke clue par tap karke dekho — kaun Smart hai, kaun Risky, aur kaun Suspicious?'
                : 'Tap each clue to learn what looks smart, risky, or suspicious.'}
            </p>
          </div>

          <div className="space-y-3">
            {PRACTICE_PLAYERS.map((p) => {
              const isOpen = inspectedClue === p.id;
              const borderClass = !isOpen
                ? 'border-agency-border hover:border-agency-accent/50'
                : p.tag === 'good'
                ? 'border-agency-accent bg-agency-accent/10'
                : p.tag === 'risky'
                ? 'border-amber-400 bg-amber-500/10'
                : 'border-agency-danger bg-agency-danger/10';
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    setInspectedClue(p.id);
                    triggerHaptic('select');
                    audioEngine.playSfx('select');
                  }}
                  className={`w-full text-left p-4 rounded-xl border transition-all space-y-2 touch-manipulation bg-agency-surface ${borderClass}`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-sm font-extrabold text-white">{p.name}</span>
                    <span className="text-[10px] font-mono text-agency-muted uppercase">
                      {isOpen
                        ? p.tag === 'good'
                          ? '✅ SMART'
                          : p.tag === 'risky'
                          ? '⚠️ RISKY'
                          : '🚩 SUSPICIOUS'
                        : isHi
                        ? 'TAP KARO'
                        : 'TAP TO INSPECT'}
                    </span>
                  </div>
                  <div className="text-sm text-slate-100">{isHi ? p.clueHi : p.clueEn}</div>
                  {isOpen && (
                    <div className="pt-2 border-t border-white/10 text-xs text-slate-200 leading-relaxed">
                      {isHi ? p.whyHi : p.whyEn}
                    </div>
                  )}
                </button>
              );
            })}
          </div>

          <div className="flex gap-2">
            <Button variant="secondary" size="md" onClick={goBack} leftIcon={<ArrowLeft className="w-4 h-4" />}>
              BACK
            </Button>
            <Button variant="primary" size="md" fullWidth rightIcon={<ArrowRight className="w-4 h-4" />} onClick={goNext}>
              {isHi ? 'SAWAL PUCHHO (TURN)' : 'TRY A QUESTION'}
            </Button>
          </div>
        </Card>
      )}

      {/* STEP 3: DISCUSSION TURN PRACTICE */}
      {step === 3 && (
        <Card variant="elevated" withReticle className="p-5 sm:p-7 space-y-5 animate-card-pop">
          <div className="space-y-1 text-center">
            <Badge variant="classified" size="sm">
              <MessageSquare className="w-3 h-3 mr-1" />
              {isHi ? 'DISCUSSION ARENA (90s)' : 'DISCUSSION ARENA (90s)'}
            </Badge>
            <h2 className="text-xl sm:text-2xl font-black text-white">
              {isHi ? 'Aapki Turn Hai — Kabir se kya puchhoge?' : 'Your Turn — Pick the Best Question'}
            </h2>
            <p className="text-xs text-agency-muted">
              {isHi
                ? 'Asli game mein 1-by-1 turn aati hai. Sahi check-question chuno!'
                : 'In live games, players ask one by one. Test how to trap a suspect.'}
            </p>
          </div>

          <div className="space-y-3">
            {checkQuestions.map((item, idx) => {
              const selected = pickedQuestion === idx;
              return (
                <button
                  key={item.q}
                  type="button"
                  onClick={() => {
                    setPickedQuestion(idx);
                    triggerHaptic(item.good ? 'success' : 'warning');
                    audioEngine.playSfx(item.good ? 'select' : 'wrongElimination');
                  }}
                  className={`w-full text-left p-4 rounded-xl border transition-all space-y-2 touch-manipulation ${
                    selected
                      ? item.good
                        ? 'bg-agency-accent/15 border-agency-accent'
                        : 'bg-agency-danger/15 border-agency-danger'
                      : 'bg-agency-surface border-agency-border hover:border-agency-accent/40'
                  }`}
                >
                  <div className="text-sm font-bold text-white">{item.q}</div>
                  {selected && (
                    <div className={`text-xs leading-relaxed ${item.good ? 'text-agency-accent' : 'text-red-300'}`}>
                      {item.note}
                    </div>
                  )}
                </button>
              );
            })}
          </div>

          <div className="flex gap-2">
            <Button variant="secondary" size="md" onClick={goBack} leftIcon={<ArrowLeft className="w-4 h-4" />}>
              BACK
            </Button>
            <Button
              variant="primary"
              size="md"
              fullWidth
              disabled={pickedQuestion === null}
              rightIcon={<ArrowRight className="w-4 h-4" />}
              onClick={goNext}
            >
              {isHi ? 'AB VOTE KAREIN' : 'GO TO VOTING'}
            </Button>
          </div>
        </Card>
      )}

      {/* STEP 4: PRACTICE VOTING */}
      {step === 4 && (
        <Card variant="elevated" withReticle className="p-5 sm:p-7 space-y-5 animate-card-pop">
          <div className="space-y-1 text-center">
            <Badge variant="warning" size="sm">
              <Vote className="w-3 h-3 mr-1" />
              {isHi ? 'CLASSIC VOTING (60s)' : 'PRACTICE VOTING (60s)'}
            </Badge>
            <h2 className="text-xl sm:text-2xl font-black text-white">
              {isHi ? 'Ab Batau — IMPOSTER KAUN HAI?' : 'Who Is the Imposter?'}
            </h2>
            <p className="text-xs text-agency-muted">
              {isHi
                ? 'Player card par tap karke apna practice vote seal karein.'
                : 'Tap the most suspicious player and seal your practice vote.'}
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {PRACTICE_PLAYERS.map((p) => {
              const selected = votedPlayer === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  disabled={voteSubmitted && votedPlayer === 'kabir'}
                  onClick={() => {
                    setVotedPlayer(p.id);
                    setVoteSubmitted(false);
                    triggerHaptic('select');
                    audioEngine.playSfx('vote');
                  }}
                  className={`p-4 rounded-xl border text-center space-y-1.5 transition-all touch-manipulation ${
                    selected
                      ? 'bg-agency-accent/15 border-agency-accent shadow-glow-sm'
                      : 'bg-agency-surface border-agency-border hover:border-agency-accent/50'
                  }`}
                >
                  <div className="font-mono text-sm font-black text-white">{p.name}</div>
                  <div className="text-[11px] text-agency-muted line-clamp-2">
                    {isHi ? p.clueHi : p.clueEn}
                  </div>
                </button>
              );
            })}
          </div>

          {voteSubmitted && votedPlayer && (
            <div
              className={`p-4 rounded-xl border text-xs leading-relaxed flex items-start gap-2.5 animate-card-pop ${
                votedPlayer === 'kabir'
                  ? 'bg-agency-accent/15 border-agency-accent text-agency-accent'
                  : 'bg-agency-danger/15 border-agency-danger text-red-200'
              }`}
            >
              {votedPlayer === 'kabir' ? (
                <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5" />
              ) : (
                <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
              )}
              <div>
                {votedPlayer === 'kabir'
                  ? isHi
                    ? 'SAHI PAKDA! Kabir hi Imposter tha kyunki uska clue sabse generic (“bahut tasty”) tha!'
                    : 'SPOT ON! Kabir was the Imposter — his generic clue fit any food!'
                  : isHi
                  ? 'Oops! Woh to loyal Agent tha! Dobara dekho — kiska clue sabse vague tha? Phir se try karo.'
                  : 'Oops! That player was an Agent. Look for the vaguest clue and try again!'}
              </div>
            </div>
          )}

          <div className="flex gap-2">
            <Button variant="secondary" size="md" onClick={goBack} leftIcon={<ArrowLeft className="w-4 h-4" />}>
              BACK
            </Button>
            {voteSubmitted && votedPlayer === 'kabir' ? (
              <Button variant="primary" size="md" fullWidth rightIcon={<ArrowRight className="w-4 h-4" />} onClick={goNext}>
                {isHi ? 'RESULT & SCORING DEKHEIN' : 'SEE RESULT & SCORING'}
              </Button>
            ) : (
              <Button
                variant="primary"
                size="md"
                fullWidth
                disabled={!votedPlayer}
                onClick={handleCastPracticeVote}
              >
                {isHi ? 'SEAL PRACTICE VOTE' : 'SEAL PRACTICE VOTE'}
              </Button>
            )}
          </div>
        </Card>
      )}

      {/* STEP 5: SAMPLE RESULT & SCORING */}
      {step === 5 && (
        <Card variant="elevated" withReticle className="p-5 sm:p-7 space-y-5 animate-card-pop">
          <div className="text-center space-y-2">
            <div className="w-12 h-12 rounded-2xl bg-agency-accent/15 border border-agency-accent flex items-center justify-center mx-auto">
              <Trophy className="w-6 h-6 text-agency-accent" />
            </div>
            <Badge variant="classified" size="sm">
              {isHi ? 'PRACTICE COMPLETE // AGENTS WIN' : 'PRACTICE COMPLETE // AGENTS WIN'}
            </Badge>
            <h2 className="text-2xl font-black text-white">
              {isHi ? 'Ab Aap Real Match Ke Liye Ready Ho!' : 'You Are Ready for a Real Match!'}
            </h2>
          </div>

          <div className="grid grid-cols-2 gap-3 text-center font-mono text-xs">
            <div className="p-4 rounded-xl bg-agency-accent/10 border border-agency-accent/40 space-y-1">
              <div className="text-agency-accent font-black text-lg">+1 PT</div>
              <div className="text-white font-bold">AGENTS WIN</div>
              <div className="text-[11px] font-sans text-agency-muted">
                {isHi ? 'Har Agent ko (sahi pakda / galat Duel guess)' : 'Each Agent (caught / wrong Duel guess)'}
              </div>
            </div>
            <div className="p-4 rounded-xl bg-agency-warning/10 border border-agency-warning/40 space-y-1">
              <div className="text-agency-warning font-black text-lg">+2 PTS</div>
              <div className="text-white font-bold">IMPOSTER WIN</div>
              <div className="text-[11px] font-sans text-agency-muted">
                {isHi ? 'Bach nikla / 2nd tie / sahi Duel guess' : 'Escaped / 2nd tie / right Duel guess'}
              </div>
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-agency-surface border border-agency-border text-xs text-agency-muted leading-relaxed">
            <strong className="text-white font-mono">3-ROUND MATCH: </strong>
            {isHi
              ? 'Har match 3 rounds ka hota hai. Duel Mode (2 players) mein Voting ki jagah 45s mein 1 secret word guess hota hai!'
              : 'Every match runs 3 rounds. In 2-player Duel Mode, the Imposter gets one 45s word guess instead of voting.'}
          </div>

          <div className="space-y-2.5">
            <Button
              variant="primary"
              size="lg"
              fullWidth
              leftIcon={<Play className="w-4 h-4 fill-current" />}
              onClick={() => setIsModalOpen(true)}
            >
              {isHi ? 'PLAY REAL MATCH NOW' : 'PLAY REAL MATCH NOW'}
            </Button>
            <div className="grid grid-cols-2 gap-2">
              <Button variant="secondary" size="sm" leftIcon={<RotateCcw className="w-3.5 h-3.5" />} onClick={resetPractice}>
                {isHi ? 'REPLAY' : 'REPLAY'}
              </Button>
              <Link to="/how-to-play" className="w-full">
                <Button variant="outline" size="sm" fullWidth>
                  {isHi ? 'FULL GUIDE' : 'FULL GUIDE'}
                </Button>
              </Link>
            </div>
          </div>
        </Card>
      )}

      <RoomAccessModal isOpen={isModalOpen} onClose={() => setIsModalOpen(false)} />
    </div>
  );
};

export default PracticeRound;
