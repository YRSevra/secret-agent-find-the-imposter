import React, { useState } from 'react';
import { SectionHeading } from '../components/ui/SectionHeading';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '../components/ui/Card';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import {
  Shield,
  HelpCircle,
  Vote,
  Target,
  Trophy,
  Swords,
  CheckCircle2,
  AlertTriangle,
  Lightbulb,
  ArrowRight,
  BookOpen,
  RotateCcw,
} from 'lucide-react';
import { RoomAccessModal } from '../components/preview/RoomAccessModal';

export const HowToPlay: React.FC = () => {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [activeSection, setActiveSection] = useState<string>('all');

  const guideTopics = [
    { id: 'overview', title: 'Mission Overview', icon: <BookOpen className="w-4 h-4" /> },
    { id: 'roles', title: 'Operative Roles', icon: <Shield className="w-4 h-4" /> },
    { id: 'discussion', title: 'Q&A & Chat', icon: <HelpCircle className="w-4 h-4" /> },
    { id: 'voting', title: 'Voting & Revote', icon: <Vote className="w-4 h-4" /> },
    { id: 'scoring', title: 'Scoring & Rematch', icon: <Trophy className="w-4 h-4" /> },
    { id: 'duel', title: 'Duel Mode (2P)', icon: <Swords className="w-4 h-4" /> },
  ];

  return (
    <div className="py-8 sm:py-16 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
      {/* Header */}
      <SectionHeading
        badge="AGENCY FIELD MANUAL"
        title="RULES OF"
        highlight="ENGAGEMENT"
        description="Official operative manual matching the live server rules for Classic Mode (3–8 players) and Duel Mode (2 players)."
      />

      {/* Quick Navigation Filter Bar */}
      <div className="flex items-center justify-start sm:justify-center gap-2 overflow-x-auto pb-4 mb-12 scrollbar-none">
        <button
          type="button"
          onClick={() => setActiveSection('all')}
          className={`px-3.5 py-2 rounded-lg text-xs font-mono font-bold tracking-wider shrink-0 transition-all border ${
            activeSection === 'all'
              ? 'bg-agency-accent text-agency-dark border-agency-accent shadow-glow-sm'
              : 'bg-agency-card text-agency-muted border-agency-border hover:text-white'
          }`}
        >
          FULL PROTOCOL
        </button>
        {guideTopics.map((topic) => (
          <button
            type="button"
            key={topic.id}
            onClick={() => setActiveSection(topic.id)}
            className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-mono font-bold tracking-wider shrink-0 transition-all border ${
              activeSection === topic.id
                ? 'bg-agency-surface text-agency-accent border-agency-accent shadow-glow-sm'
                : 'bg-agency-card text-agency-muted border-agency-border hover:text-white'
            }`}
          >
            {topic.icon}
            <span>{topic.title}</span>
          </button>
        ))}
      </div>

      <div className="space-y-12">
        {/* 1. Mission Overview */}
        {(activeSection === 'all' || activeSection === 'overview') && (
          <div className="space-y-6">
            <div className="flex items-center gap-3">
              <span className="font-mono text-xl font-black text-agency-accent">01 //</span>
              <h3 className="text-xl sm:text-2xl font-bold text-white tracking-tight">
                MISSION OVERVIEW & GAME MODES
              </h3>
            </div>

            <Card variant="default" className="p-6 sm:p-8 space-y-6">
              <p className="text-sm sm:text-base text-agency-muted leading-relaxed">
                <strong className="text-white">Secret Agent – Find the Imposter</strong> is a
                browser-based social deduction game played in private 6-character rooms across{' '}
                <strong className="text-white">3 rounds</strong>. Each round, all loyal Agents
                receive the same secret word and category. Exactly one randomly selected player is
                the Imposter and never sees the secret word during the round.
              </p>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="p-4 bg-agency-surface rounded-xl border border-agency-border">
                  <div className="flex items-center gap-2 text-agency-accent font-mono font-bold text-sm mb-2">
                    <CheckCircle2 className="w-4 h-4" />
                    CLASSIC MODE (3–8 PLAYERS)
                  </div>
                  <p className="text-xs text-agency-muted leading-relaxed">
                    After the 90-second discussion arena, all operatives cast secret ballots to
                    eliminate the suspected Imposter. Voting out the Imposter wins the round for
                    the Agents; voting out an Agent or tying twice wins the round for the Imposter.
                  </p>
                </div>

                <div className="p-4 bg-agency-surface rounded-xl border border-agency-border">
                  <div className="flex items-center gap-2 text-agency-warning font-mono font-bold text-sm mb-2">
                    <AlertTriangle className="w-4 h-4" />
                    DUEL MODE (EXACTLY 2 PLAYERS)
                  </div>
                  <p className="text-xs text-agency-muted leading-relaxed">
                    One Agent vs. one Imposter. There is no voting phase. After discussion ends, the
                    Imposter gets exactly one 45-second chance to guess the secret word. A correct
                    guess wins for the Imposter; a wrong guess, abstention, or timeout wins for the
                    Agent.
                  </p>
                </div>
              </div>
            </Card>
          </div>
        )}

        {/* 2. Operative Roles Explanation */}
        {(activeSection === 'all' || activeSection === 'roles') && (
          <div className="space-y-6">
            <div className="flex items-center gap-3">
              <span className="font-mono text-xl font-black text-agency-accent">02 //</span>
              <h3 className="text-xl sm:text-2xl font-bold text-white tracking-tight">
                ROLE DOSSIERS & SECRET WORD
              </h3>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Agent Role Card */}
              <Card variant="interactive" withReticle className="space-y-4">
                <CardHeader>
                  <div className="flex items-center justify-between mb-2 gap-2 flex-wrap">
                    <Badge variant="classified" size="md" withDot>
                      LOYAL OPERATIVE
                    </Badge>
                    <span className="text-xs font-mono text-agency-accent">ROLE: AGENT</span>
                  </div>
                  <CardTitle className="text-2xl text-agency-accent">The Secret Agent</CardTitle>
                  <CardDescription>
                    Receives the secret word and its category privately during Role Reveal and can
                    review it anytime via the MY DOSSIER / MY ROLE button.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-3">
                  <div className="p-3 bg-agency-surface rounded-lg text-xs space-y-1.5 border border-agency-border">
                    <span className="font-mono text-white font-bold block">OBJECTIVE:</span>
                    <p className="text-agency-muted">
                      Ask subtle questions and give clues that prove you know the secret word to
                      fellow Agents without handing it away to the Imposter.
                    </p>
                  </div>
                  <div className="p-3 bg-agency-surface rounded-lg text-xs text-agency-muted flex items-start gap-2 border border-agency-border">
                    <Lightbulb className="w-4 h-4 text-agency-accent shrink-0 mt-0.5" />
                    <span>
                      <strong className="text-white">Security Note:</strong> Roles and the secret
                      word are delivered securely per session. Refreshing your browser restores your
                      role automatically.
                    </span>
                  </div>
                </CardContent>
              </Card>

              {/* Imposter Role Card */}
              <Card variant="interactive" withReticle className="space-y-4">
                <CardHeader>
                  <div className="flex items-center justify-between mb-2 gap-2 flex-wrap">
                    <Badge variant="danger" size="md" withDot>
                      UNDERCOVER MOLE
                    </Badge>
                    <span className="text-xs font-mono text-agency-warning">ROLE: IMPOSTER</span>
                  </div>
                  <CardTitle className="text-2xl text-agency-warning">The Imposter</CardTitle>
                  <CardDescription>
                    Does NOT receive the secret word or category. The server keeps both redacted
                    until the round concludes.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-3">
                  <div className="p-3 bg-agency-surface rounded-lg text-xs space-y-1.5 border border-agency-border">
                    <span className="font-mono text-white font-bold block">OBJECTIVE:</span>
                    <p className="text-agency-muted">
                      In Classic Mode, deflect suspicion so you are not voted out (or force a second
                      deadlock tie). In Duel Mode, listen carefully and guess the secret word in
                      one attempt.
                    </p>
                  </div>
                  <div className="p-3 bg-agency-surface rounded-lg text-xs text-agency-muted flex items-start gap-2 border border-agency-border">
                    <Lightbulb className="w-4 h-4 text-agency-warning shrink-0 mt-0.5" />
                    <span>
                      <strong className="text-white">Note:</strong> Exactly one Imposter is assigned
                      per round in both Classic Mode and Duel Mode.
                    </span>
                  </div>
                </CardContent>
              </Card>
            </div>
          </div>
        )}

        {/* 3. Discussion & Q&A Rules */}
        {(activeSection === 'all' || activeSection === 'discussion') && (
          <div className="space-y-6">
            <div className="flex items-center gap-3">
              <span className="font-mono text-xl font-black text-agency-accent">03 //</span>
              <h3 className="text-xl sm:text-2xl font-bold text-white tracking-tight">
                INTERROGATION ARENA & LIVE CHAT
              </h3>
            </div>

            <Card className="p-6 sm:p-8 space-y-6">
              <p className="text-sm text-agency-muted leading-relaxed">
                The Host starts the <strong className="text-white">90-second</strong> interrogation
                arena from Role Reveal. Discussion ends automatically when every operative has
                completed one Q&amp;A turn or when the server countdown reaches zero.
              </p>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="p-4 bg-agency-surface rounded-xl border border-agency-border space-y-2">
                  <span className="text-xs font-mono text-agency-accent font-bold">STEP 1</span>
                  <h4 className="text-sm font-bold text-white">Structured Turn Order</h4>
                  <p className="text-xs text-agency-muted leading-relaxed">
                    The Host asks first, followed by each operative in join order. You must target
                    another operative—self-interrogation is blocked.
                  </p>
                </div>

                <div className="p-4 bg-agency-surface rounded-xl border border-agency-border space-y-2">
                  <span className="text-xs font-mono text-agency-accent font-bold">STEP 2</span>
                  <h4 className="text-sm font-bold text-white">Direct Q&amp;A</h4>
                  <p className="text-xs text-agency-muted leading-relaxed">
                    Only the targeted operative can submit the official answer to an open question.
                    Once answered, the turn passes to the next operative.
                  </p>
                </div>

                <div className="p-4 bg-agency-surface rounded-xl border border-agency-border space-y-2">
                  <span className="text-xs font-mono text-agency-accent font-bold">STEP 3</span>
                  <h4 className="text-sm font-bold text-white">Live Radio Chat</h4>
                  <p className="text-xs text-agency-muted leading-relaxed">
                    Any operative can broadcast plain-text messages in the side channel while the
                    90-second session is active.
                  </p>
                </div>
              </div>
            </Card>
          </div>
        )}

        {/* 4. Voting & Revoting (Classic Mode) */}
        {(activeSection === 'all' || activeSection === 'voting') && (
          <div className="space-y-6">
            <div className="flex items-center gap-3">
              <span className="font-mono text-xl font-black text-agency-accent">04 //</span>
              <h3 className="text-xl sm:text-2xl font-bold text-white tracking-tight">
                CLASSIC VOTING & REVOTE PROTOCOL
              </h3>
            </div>

            <Card className="p-6 sm:p-8 space-y-6">
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="space-y-3">
                  <h4 className="text-base font-bold text-white font-mono flex items-center gap-2">
                    <Vote className="w-5 h-5 text-agency-warning" />
                    SECRET BALLOT (60 SECONDS)
                  </h4>
                  <p className="text-xs sm:text-sm text-agency-muted leading-relaxed">
                    Once discussion finishes or expires in Classic Mode, the Host launches Voting.
                    Each operative casts one locked, private ballot targeting another player
                    (self-voting is prohibited).
                  </p>
                  <ul className="text-xs font-mono text-agency-muted space-y-2 list-disc list-inside">
                    <li>Individual votes are never exposed before the round concludes.</li>
                    <li>Ballots lock permanently once submitted (no vote changes).</li>
                    <li>If the timer hits 00:00, voting closes automatically and tallies cast ballots.</li>
                  </ul>
                </div>

                <div className="space-y-3">
                  <h4 className="text-base font-bold text-white font-mono flex items-center gap-2">
                    <Target className="w-5 h-5 text-agency-accent" />
                    TIE DISCUSSION &amp; REVOTE
                  </h4>
                  <p className="text-xs sm:text-sm text-agency-muted leading-relaxed">
                    If the first ballot ends in a tie (or zero votes are cast), roles stay hidden
                    and a <strong className="text-white">30-second Tie Discussion</strong> begins,
                    followed automatically by a <strong className="text-white">60-second Revote</strong>{' '}
                    restricted to the tied suspects.
                  </p>
                  <div className="p-3 bg-agency-surface rounded-lg border border-agency-border text-xs text-agency-accent font-mono">
                    SECOND TIE OUTCOME: Imposter wins the round (+2 PTS).
                  </div>
                </div>
              </div>
            </Card>
          </div>
        )}

        {/* 5. Scoring, Match Completion & Rematch */}
        {(activeSection === 'all' || activeSection === 'scoring') && (
          <div className="space-y-6">
            <div className="flex items-center gap-3">
              <span className="font-mono text-xl font-black text-agency-accent">05 //</span>
              <h3 className="text-xl sm:text-2xl font-bold text-white tracking-tight">
                THREE-ROUND SCORING & REMATCH
              </h3>
            </div>

            <Card className="p-6 sm:p-8 space-y-6">
              <p className="text-sm text-agency-muted leading-relaxed">
                Every match runs for exactly <strong className="text-white">3 rounds</strong>. Roles
                and secret words rotate each round. Cumulative points across all 3 rounds decide the
                overall Champion (or co-champions on a tie). Points are applied strictly on the server
                after a round is officially completed.
              </p>

              {/* Scoring Table matching src/server/scoreManager.ts */}
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs font-mono border-collapse">
                  <thead>
                    <tr className="border-b border-agency-border text-agency-muted bg-agency-surface">
                      <th className="p-3">ROUND OUTCOME</th>
                      <th className="p-3">EACH AGENT</th>
                      <th className="p-3">IMPOSTER</th>
                      <th className="p-3">APPLIES TO</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-agency-border/60">
                    <tr className="hover:bg-agency-surface/40 transition-colors">
                      <td className="p-3 text-white font-bold">AGENTS_WIN</td>
                      <td className="p-3 text-agency-accent">+1 PT</td>
                      <td className="p-3 text-agency-muted">0 PTS</td>
                      <td className="p-3 text-agency-muted">
                        Imposter voted out (Classic), or wrong guess / abstain / timeout (Duel)
                      </td>
                    </tr>
                    <tr className="hover:bg-agency-surface/40 transition-colors">
                      <td className="p-3 text-white font-bold">IMPOSTER_WIN</td>
                      <td className="p-3 text-agency-muted">0 PTS</td>
                      <td className="p-3 text-agency-accent">+2 PTS</td>
                      <td className="p-3 text-agency-muted">
                        Agent voted out or 2nd tie (Classic), or correct secret word guess (Duel)
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>

              <div className="p-4 bg-agency-surface rounded-xl border border-agency-border flex items-start gap-3">
                <RotateCcw className="w-5 h-5 text-agency-accent shrink-0 mt-0.5" />
                <div className="text-xs text-agency-muted leading-relaxed">
                  <strong className="text-white block font-mono mb-1">
                    REMATCH PROTOCOL (120-SECOND INVITATION)
                  </strong>
                  After Round 3 Final Standings, the Host can request a rematch. All remaining
                  operatives must confirm Ready within 120 seconds (or decline). If cancelled or
                  expired, players return to the Final Dossier. Once launched, the previous match is
                  archived and a fresh 3-round match starts with scores reset to 0.
                </div>
              </div>
            </Card>
          </div>
        )}

        {/* 6. Duel Mode (2P) */}
        {(activeSection === 'all' || activeSection === 'duel') && (
          <div className="space-y-6">
            <div className="flex items-center gap-3">
              <span className="font-mono text-xl font-black text-agency-accent">06 //</span>
              <h3 className="text-xl sm:text-2xl font-bold text-white tracking-tight">
                DUEL MODE (2-PLAYER WORD GUESS)
              </h3>
            </div>

            <Card variant="interactive" withReticle className="p-6 sm:p-8 space-y-6">
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                <div>
                  <h4 className="text-lg font-bold text-white font-mono flex items-center gap-2">
                    <Swords className="w-5 h-5 text-agency-accent" />
                    ONE-ATTEMPT SECRET WORD DUEL
                  </h4>
                  <p className="text-xs sm:text-sm text-agency-muted mt-1">
                    Replaces voting with a dedicated server-verified word guess phase.
                  </p>
                </div>
                <Badge variant="warning" size="md">
                  EXACTLY 2 PLAYERS
                </Badge>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="p-4 bg-agency-surface rounded-xl border border-agency-border">
                  <span className="font-mono text-xs text-agency-accent font-bold block mb-1">
                    1. DISCUSSION (90S)
                  </span>
                  <p className="text-xs text-agency-muted">
                    Agent and Imposter complete the same turn-based Q&amp;A and chat arena before
                    the Host starts Duel Word Guess.
                  </p>
                </div>

                <div className="p-4 bg-agency-surface rounded-xl border border-agency-border">
                  <span className="font-mono text-xs text-agency-accent font-bold block mb-1">
                    2. SINGLE GUESS (45S)
                  </span>
                  <p className="text-xs text-agency-muted">
                    Only the Imposter may submit one guess (or abstain). The Agent waits on a
                    status screen and cannot view or alter the guess beforehand.
                  </p>
                </div>

                <div className="p-4 bg-agency-surface rounded-xl border border-agency-border">
                  <span className="font-mono text-xs text-agency-accent font-bold block mb-1">
                    3. SERVER VERIFICATION
                  </span>
                  <p className="text-xs text-agency-muted">
                    Input is trimmed, whitespace-collapsed, Unicode-normalized (NFKC), and compared
                    case-insensitively. Correct guess = +2 PTS Imposter; otherwise +1 PT Agent.
                  </p>
                </div>
              </div>
            </Card>
          </div>
        )}

        {/* Bottom Deploy CTA */}
        <div className="pt-8 text-center bg-agency-card border border-agency-border rounded-2xl p-8 sm:p-12 shadow-2xl relative overflow-hidden">
          <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-transparent via-agency-accent to-transparent opacity-80" />
          <h3 className="text-2xl sm:text-3xl font-extrabold text-white mb-3">
            READY TO COMMENCE YOUR MISSION?
          </h3>
          <p className="text-sm text-agency-muted max-w-xl mx-auto mb-6">
            Assemble your operatives, spin up a secure room code, and put your deductive intuition to the test.
          </p>
          <Button
            variant="primary"
            size="lg"
            rightIcon={<ArrowRight className="w-4 h-4" />}
            onClick={() => setIsModalOpen(true)}
          >
            ENTER MISSION TERMINAL
          </Button>
        </div>
      </div>

      {/* Room Access Modal */}
      <RoomAccessModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
      />
    </div>
  );
};

export default HowToPlay;
