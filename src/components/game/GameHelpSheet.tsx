import React, { useEffect, useState } from 'react';
import {
  X,
  Shield,
  ShieldAlert,
  HelpCircle,
  MessageSquare,
  Vote,
  Swords,
  Trophy,
  RotateCcw,
  Users,
  Eye,
  Lightbulb,
  Languages,
} from 'lucide-react';
import { Button } from '../ui/Button';
import { Badge } from '../ui/Badge';
import { HindiVideoPlayerModal } from '../video/HindiVideoPlayerModal';
import { triggerHaptic } from '../../services/haptics';

export type GamePhaseKey =
  | 'lobby'
  | 'role-reveal'
  | 'discussion'
  | 'voting'
  | 'duel-guess'
  | 'round-summary'
  | 'final-results'
  | 'rematch';

interface GameHelpSheetProps {
  isOpen: boolean;
  onClose: () => void;
  phase: GamePhaseKey;
}

interface HelpTip {
  icon: React.ReactNode;
  title: string;
  text: string;
}

function getPhaseHelp(phase: GamePhaseKey, isHi: boolean): { title: string; subtitle: string; tips: HelpTip[] } {
  switch (phase) {
    case 'lobby':
      return {
        title: isHi ? 'LOBBY — KAISE SHURU KAREIN' : 'LOBBY — HOW TO START',
        subtitle: isHi ? 'Friends ko bulayein aur sab READY hon' : 'Invite friends and confirm READY',
        tips: [
          {
            icon: <Users className="w-4 h-4 text-agency-accent" />,
            title: isHi ? '1. Code bhejo' : '1. Share Code',
            text: isHi
              ? '6-letter Room Code doston ko WhatsApp/SMS par bhejo.'
              : 'Send the 6-letter Room Code so friends can join.',
          },
          {
            icon: <Shield className="w-4 h-4 text-agency-accent" />,
            title: isHi ? '2. READY dabao' : '2. Tap READY',
            text: isHi
              ? 'Classic mein 3–8 aur Duel mein exact 2 players chahiye.'
              : 'Classic needs 3–8 players; Duel needs exactly 2.',
          },
          {
            icon: <Lightbulb className="w-4 h-4 text-agency-warning" />,
            title: isHi ? '3. Host start karega' : '3. Host Starts',
            text: isHi
              ? 'Sab READY hone par Host "START MISSION" dabata hai.'
              : 'Once all are ready, the Host presses START MISSION.',
          },
        ],
      };
    case 'role-reveal':
      return {
        title: isHi ? 'YOUR ROLE — DHYAN SE PADHO' : 'YOUR SECRET ROLE',
        subtitle: isHi ? 'Kisi aur ko apni screen mat dikhana!' : 'Keep your screen private!',
        tips: [
          {
            icon: <Shield className="w-4 h-4 text-agency-accent" />,
            title: isHi ? 'Agar aap AGENT ho' : 'If you are an AGENT',
            text: isHi
              ? 'Aapko Secret Word aur Category dikhegi. Ise yaad rakho — baaki Agents ke paas bhi yahi word hai.'
              : 'You see the Secret Word and Category. Every loyal Agent shares this exact word.',
          },
          {
            icon: <ShieldAlert className="w-4 h-4 text-agency-warning" />,
            title: isHi ? 'Agar aap IMPOSTER ho' : 'If you are the IMPOSTER',
            text: isHi
              ? 'Aapko word nahi milega. Baaki players ke clues suno aur normal act karo!'
              : 'You do not know the word. Listen carefully to clues and blend in!',
          },
          {
            icon: <Eye className="w-4 h-4 text-sky-400" />,
            title: isHi ? 'Conceal button' : 'Conceal Button',
            text: isHi
              ? 'Phone kisi friend ke paas ho to "CONCEAL DOSSIER" dabakar screen chhupa lo.'
              : 'Use CONCEAL DOSSIER if someone is sitting beside you.',
          },
        ],
      };
    case 'discussion':
      return {
        title: isHi ? 'DISCUSSION — KYA BOLNA & DEKHNA HAI' : 'DISCUSSION — CLUES & OBSERVATION',
        subtitle: isHi ? '90-second turn-by-turn sawal-jawab' : '90-second Q&A and live radio chat',
        tips: [
          {
            icon: <MessageSquare className="w-4 h-4 text-agency-accent" />,
            title: isHi ? 'Aapki turn (Agent)' : 'Your Turn (Agent)',
            text: isHi
              ? 'Aisa clue/sawal do ki asli Agent samajh jaye, par exact word mat bolo!'
              : 'Give a subtle hint fellow Agents recognize — never reveal the exact word.',
          },
          {
            icon: <ShieldAlert className="w-4 h-4 text-agency-warning" />,
            title: isHi ? 'Aapki turn (Imposter)' : 'Your Turn (Imposter)',
            text: isHi
              ? 'Smart neutral jawab do jo bahut zyada galat bhi na lage.'
              : 'Give a confident, believable answer that fits the conversation.',
          },
          {
            icon: <Eye className="w-4 h-4 text-sky-400" />,
            title: isHi ? 'Dusron ki turn par dekho' : 'Watch Other Turns',
            text: isHi
              ? 'Jo player vague ("acha hai / tasty hai") bole ya dusre ka copy kare — woh SUSPICIOUS hai!'
              : 'Watch for vague answers, hesitation, or clues that copy earlier players.',
          },
        ],
      };
    case 'voting':
      return {
        title: isHi ? 'VOTING — IMPOSTER KAISE CHUNEIN' : 'VOTING — PICK THE IMPOSTER',
        subtitle: isHi ? '60s secret vote • Self-vote allowed nahi' : '60s secret ballot • No self-voting',
        tips: [
          {
            icon: <Vote className="w-4 h-4 text-agency-accent" />,
            title: isHi ? 'Kispar vote karein?' : 'Who to pick?',
            text: isHi
              ? 'Sabse kam specific ya galat clue dene wale player par tap karke "SEAL & CAST VOTE" dabao.'
              : 'Tap the player whose clue seemed weakest or off-topic, then seal your ballot.',
          },
          {
            icon: <Shield className="w-4 h-4 text-sky-400" />,
            title: isHi ? 'Vote bilkul secret hai' : 'Secret Ballot',
            text: isHi
              ? 'Result aane se pehle kisi ko nahi dikhta ki aapne kise vote diya.'
              : 'Nobody sees individual votes before voting concludes.',
          },
          {
            icon: <Lightbulb className="w-4 h-4 text-agency-warning" />,
            title: isHi ? 'Tie hua to?' : 'What if it ties?',
            text: isHi
              ? '1st tie → 30s Tie Discussion + 60s Revote. 2nd tie → Imposter jeet (+2 PTS)!'
              : '1st tie → 30s Tie Discussion + 60s Revote. 2nd tie → Imposter wins (+2 PTS).',
          },
        ],
      };
    case 'duel-guess':
      return {
        title: isHi ? 'DUEL MODE — 45s WORD GUESS' : 'DUEL MODE — 45s WORD GUESS',
        subtitle: isHi ? '2 players mein voting nahi hoti' : 'No voting in 2-player Duel Mode',
        tips: [
          {
            icon: <Swords className="w-4 h-4 text-agency-warning" />,
            title: isHi ? 'Imposter ka 1 chance' : 'Imposter: 1 Attempt',
            text: isHi
              ? 'Discussion sunne ke baad Imposter sirf 1 baar secret word guess kar sakta hai.'
              : 'The Imposter gets exactly one chance to guess the secret word.',
          },
          {
            icon: <Shield className="w-4 h-4 text-agency-accent" />,
            title: isHi ? 'Agent wait karega' : 'Agent Waits',
            text: isHi
              ? 'Agent apna clue de chuka hai — ab result screen par automatically dikhega.'
              : 'The Agent waits on standby while the server checks the guess.',
          },
          {
            icon: <Trophy className="w-4 h-4 text-sky-400" />,
            title: isHi ? 'Points' : 'Scoring',
            text: isHi
              ? 'Sahi guess = Imposter +2 PTS. Galat / Skip / Timeout = Agent +1 PT.'
              : 'Correct = Imposter +2 PTS. Wrong / abstain / timeout = Agent +1 PT.',
          },
        ],
      };
    case 'round-summary':
      return {
        title: isHi ? 'RESULT — JEET & POINTS' : 'RESULTS & SCORING',
        subtitle: isHi ? 'Match exactly 3 rounds ka hota hai' : 'Every match runs 3 rounds',
        tips: [
          {
            icon: <Shield className="w-4 h-4 text-agency-accent" />,
            title: isHi ? 'AGENTS WIN (+1 PT)' : 'AGENTS WIN (+1 PT)',
            text: isHi
              ? 'Sahi Imposter pakda (Classic) ya galat/timeout guess (Duel) → har Agent ko +1 PT.'
              : 'Imposter caught (Classic) or wrong/timeout guess (Duel) → +1 PT per Agent.',
          },
          {
            icon: <ShieldAlert className="w-4 h-4 text-agency-warning" />,
            title: isHi ? 'IMPOSTER WIN (+2 PTS)' : 'IMPOSTER WIN (+2 PTS)',
            text: isHi
              ? 'Galat player nikla, 2nd tie hua, ya Duel mein sahi word guess hua → Imposter ko +2 PTS.'
              : 'Wrong player eliminated, 2nd tie, or correct Duel guess → +2 PTS to Imposter.',
          },
          {
            icon: <RotateCcw className="w-4 h-4 text-sky-400" />,
            title: isHi ? 'Next Round' : 'Next Round',
            text: isHi
              ? 'Round 1 & 2 ke baad naya role aur naya secret word milega!'
              : 'Roles and secret words rotate automatically in the next round.',
          },
        ],
      };
    case 'final-results':
    case 'rematch':
      return {
        title: isHi ? 'FINAL SCORE & REMATCH' : 'FINAL STANDINGS & REMATCH',
        subtitle: isHi ? 'Sabse zyada points wala Champion!' : 'Highest total score wins!',
        tips: [
          {
            icon: <Trophy className="w-4 h-4 text-agency-accent" />,
            title: isHi ? 'Champion' : 'Champion',
            text: isHi
              ? '3 rounds ke total points se winner decide hota hai (tie ho to co-champions).'
              : 'Cumulative points across 3 rounds determine the champion.',
          },
          {
            icon: <RotateCcw className="w-4 h-4 text-sky-400" />,
            title: isHi ? 'Rematch (120s)' : 'Rematch (120s)',
            text: isHi
              ? 'Host "PLAY AGAIN" dabata hai. Sab 120s mein READY dabayein → naya match 0 pts se!'
              : 'Host requests rematch; players confirm READY within 120s to reset to 0 pts.',
          },
        ],
      };
  }
}

export const GameHelpSheet: React.FC<GameHelpSheetProps> = ({ isOpen, onClose, phase }) => {
  const [lang, setLang] = useState<'hi' | 'en'>('hi');
  const [showSpotGuide, setShowSpotGuide] = useState(false);
  const [videoOpen, setVideoOpen] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onEsc);
    return () => document.removeEventListener('keydown', onEsc);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const isHi = lang === 'hi';
  const content = getPhaseHelp(phase, isHi);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="In-Game Help"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-md max-h-[85vh] overflow-y-auto bg-agency-card border-t sm:border border-agency-accent/40 rounded-t-2xl sm:rounded-2xl shadow-2xl p-5 pb-safe space-y-4 animate-sheet-up"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Mobile grab bar */}
        <div className="w-10 h-1 rounded-full bg-agency-border mx-auto sm:hidden" />

        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1">
            <Badge variant="classified" size="sm" withDot>
              <HelpCircle className="w-3 h-3 mr-1" />
              {isHi ? 'QUICK HELP' : 'PHASE GUIDE'}
            </Badge>
            <h3 className="text-base font-mono font-extrabold text-white tracking-tight">
              {content.title}
            </h3>
            <p className="text-xs text-agency-muted">{content.subtitle}</p>
          </div>
          <button
            type="button"
            onClick={() => {
              triggerHaptic('tap');
              onClose();
            }}
            aria-label="Close help"
            className="w-9 h-9 rounded-lg bg-agency-surface border border-agency-border flex items-center justify-center text-agency-muted hover:text-white shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Language Toggle */}
        <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-agency-bg border border-agency-border">
          <Languages className="w-3.5 h-3.5 text-agency-accent ml-1.5 mr-0.5" />
          <button
            type="button"
            onClick={() => setLang('hi')}
            className={`px-3 py-1 rounded text-[11px] font-mono font-bold ${
              isHi ? 'bg-agency-accent text-agency-dark' : 'text-agency-muted'
            }`}
          >
            हिन्दी / HINGLISH
          </button>
          <button
            type="button"
            onClick={() => setLang('en')}
            className={`px-3 py-1 rounded text-[11px] font-mono font-bold ${
              !isHi ? 'bg-agency-accent text-agency-dark' : 'text-agency-muted'
            }`}
          >
            EN
          </button>
        </div>

        {/* Phase-specific Short Tips */}
        <div className="space-y-2.5">
          {content.tips.map((tip) => (
            <div
              key={tip.title}
              className="p-3.5 rounded-xl bg-agency-surface border border-agency-border flex items-start gap-3"
            >
              <div className="w-8 h-8 rounded-lg bg-agency-bg border border-agency-border flex items-center justify-center shrink-0">
                {tip.icon}
              </div>
              <div className="space-y-0.5">
                <div className="text-xs font-mono font-bold text-white">{tip.title}</div>
                <div className="text-xs text-agency-muted leading-relaxed">{tip.text}</div>
              </div>
            </div>
          ))}
        </div>

        {/* Expandable Spot-the-Imposter Mini Example */}
        <button
          type="button"
          onClick={() => {
            triggerHaptic('tap');
            setShowSpotGuide((v) => !v);
          }}
          className="w-full text-left px-3.5 py-2.5 rounded-xl bg-agency-bg border border-dashed border-agency-accent/40 text-xs font-mono text-agency-accent flex items-center justify-between"
        >
          <span>{isHi ? 'Imposter kaise pakdein? (Example)' : 'How to spot the Imposter? (Example)'}</span>
          <span>{showSpotGuide ? '−' : '+'}</span>
        </button>

        {showSpotGuide && (
          <div className="p-3.5 rounded-xl bg-agency-bg/80 border border-agency-border space-y-2 text-xs">
            <div className="font-mono text-[10px] text-agency-muted uppercase">
              {isHi ? 'Example Secret Word: PIZZA' : 'Sample Secret Word: PIZZA'}
            </div>
            <div className="text-agency-accent">
              ✅ <strong>{isHi ? 'Smart Clue:' : 'Smart Clue:'}</strong>{' '}
              {isHi ? '“Slice karke garam khate hain”' : '“Served hot in triangular slices”'}
            </div>
            <div className="text-amber-300">
              ⚠️ <strong>{isHi ? 'Risky Clue:' : 'Risky Clue:'}</strong>{' '}
              {isHi ? '“Cheesy Italian bread” (word leak!)' : '“Cheesy Italian bread” (too obvious!)'}
            </div>
            <div className="text-agency-warning">
              🚩 <strong>{isHi ? 'Suspicious Clue:' : 'Suspicious Clue:'}</strong>{' '}
              {isHi ? '“Bahut tasty hota hai, sabko pasand!” (generic!)' : '“It is very tasty, everyone loves it!” (vague!)'}
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <Button
            variant="outline"
            size="md"
            fullWidth
            onClick={() => {
              triggerHaptic('tap');
              setVideoOpen(true);
            }}
          >
            {isHi ? 'WATCH HINDI VIDEO' : 'WATCH VIDEO GUIDE'}
          </Button>
          <Button
            variant="primary"
            size="md"
            fullWidth
            onClick={() => {
              triggerHaptic('tap');
              onClose();
            }}
          >
            {isHi ? 'CONTINUE GAME' : 'BACK TO GAME'}
          </Button>
        </div>
      </div>

      <HindiVideoPlayerModal
        isOpen={videoOpen}
        onClose={() => setVideoOpen(false)}
        initialChapterId={
          phase === 'lobby'
            ? 'room'
            : phase === 'role-reveal'
            ? 'roles'
            : phase === 'discussion'
            ? 'discussion'
            : phase === 'voting'
            ? 'voting'
            : 'scoring'
        }
      />
    </div>
  );
};
