import React, { useState } from 'react';
import {
  Play,
  HelpCircle,
  Users,
  Clock,
  Shield,
  ShieldAlert,
  Sparkles,
  Video,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { Button } from '../ui/Button';
import { Badge } from '../ui/Badge';
import { HindiVideoPlayerModal } from '../video/HindiVideoPlayerModal';

interface HeroProps {
  onPlayClick?: () => void;
}

export const Hero: React.FC<HeroProps> = ({ onPlayClick }) => {
  const [isVideoOpen, setIsVideoOpen] = useState(false);

  return (
    <section className="relative pt-10 pb-16 sm:pt-16 sm:pb-24 overflow-hidden bg-tactical-grid border-b border-agency-border/60">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
          {/* Left: Editorial Game Brand & CTAs */}
          <div className="lg:col-span-7 text-center lg:text-left space-y-6">
            <div className="inline-flex items-center gap-2">
              <Badge variant="classified" size="md" withDot>
                MULTIPLAYER SOCIAL DEDUCTION
              </Badge>
              <span className="hidden sm:inline-block text-xs font-mono text-agency-muted">
                v0.5.0
              </span>
            </div>

            <div className="space-y-2">
              <h1 className="font-display text-4xl sm:text-6xl lg:text-7xl font-black tracking-tight text-agency-text leading-[1.04]">
                Secret <span className="text-agency-accent">Agent</span>
              </h1>
              <p className="text-base sm:text-xl font-mono tracking-[0.22em] text-agency-muted font-bold uppercase">
                Find the Imposter
              </p>
            </div>

            <p className="max-w-xl mx-auto lg:mx-0 text-base sm:text-lg text-agency-muted leading-relaxed">
              Gather 2–8 friends in a private room. Every loyal Agent shares one secret word—except
              one undercover Imposter. Ask sharp questions, compare clues, and catch the mole before
              the round ends.
            </p>

            {/* Primary Actions */}
            <div className="flex flex-col sm:flex-row items-center justify-center lg:justify-start gap-3 pt-1">
              <Button
                variant="primary"
                size="lg"
                leftIcon={<Play className="w-5 h-5 fill-current" />}
                onClick={onPlayClick}
                className="w-full sm:w-auto shadow-glow-md"
              >
                DEPLOY / PLAY NOW
              </Button>

              <Button
                variant="secondary"
                size="lg"
                leftIcon={<Video className="w-5 h-5 text-agency-accent" />}
                onClick={() => setIsVideoOpen(true)}
                className="w-full sm:w-auto"
              >
                WATCH HINDI TUTORIAL
              </Button>
            </div>

            {/* Secondary Beginner Shortcuts */}
            <div className="flex flex-wrap items-center justify-center lg:justify-start gap-2.5">
              <Link
                to="/practice"
                className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-agency-card border border-agency-accent/40 text-agency-accent hover:bg-agency-accent/10 font-mono text-xs font-bold tracking-wide transition-colors shadow-card-soft"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>NEW PLAYER? TRY 60s PRACTICE ROUND</span>
              </Link>

              <Link
                to="/how-to-play"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-agency-surface border border-agency-border text-agency-text hover:border-agency-accent/50 font-mono text-xs font-bold tracking-wide transition-colors"
              >
                <HelpCircle className="w-3.5 h-3.5 text-agency-accent" />
                <span>HOW TO PLAY</span>
              </Link>
            </div>

            {/* Compact Key Facts */}
            <div className="grid grid-cols-3 gap-3 max-w-md mx-auto lg:mx-0 pt-2">
              <div className="p-3 rounded-xl bg-agency-card border border-agency-border shadow-card-soft text-center lg:text-left">
                <div className="flex items-center justify-center lg:justify-start gap-1.5 text-agency-accent font-mono text-xs font-bold">
                  <Users className="w-3.5 h-3.5" />
                  <span>2–8</span>
                </div>
                <div className="text-[11px] text-agency-muted">Players</div>
              </div>
              <div className="p-3 rounded-xl bg-agency-card border border-agency-border shadow-card-soft text-center lg:text-left">
                <div className="flex items-center justify-center lg:justify-start gap-1.5 text-agency-accent font-mono text-xs font-bold">
                  <Clock className="w-3.5 h-3.5" />
                  <span>3 RND</span>
                </div>
                <div className="text-[11px] text-agency-muted">Fast Match</div>
              </div>
              <div className="p-3 rounded-xl bg-agency-card border border-agency-border shadow-card-soft text-center lg:text-left">
                <div className="flex items-center justify-center lg:justify-start gap-1.5 text-agency-accent font-mono text-xs font-bold">
                  <Shield className="w-3.5 h-3.5" />
                  <span>FREE</span>
                </div>
                <div className="text-[11px] text-agency-muted">No Login</div>
              </div>
            </div>
          </div>

          {/* Right: Original Editorial Dossier Card Illustration */}
          <div className="lg:col-span-5 flex justify-center">
            <div className="relative w-full max-w-sm space-y-4">
              {/* Back Card: Imposter Dossier */}
              <div className="rounded-2xl bg-agency-card border border-agency-danger/35 shadow-card-soft p-5 transform rotate-2 ml-6">
                <div className="flex items-center justify-between mb-3">
                  <span className="classified-stamp text-[10px]">REDACTED</span>
                  <ShieldAlert className="w-5 h-5 text-agency-danger" />
                </div>
                <div className="font-display text-xl font-black text-agency-danger">
                  The Imposter
                </div>
                <p className="text-xs text-agency-muted mt-1 leading-relaxed">
                  No secret word. Listen carefully, read the room, and blend in without getting caught.
                </p>
              </div>

              {/* Front Card: Agent Dossier */}
              <div className="rounded-2xl bg-agency-card border-2 border-agency-accent/50 shadow-card-soft p-6 transform -rotate-1 mr-4 space-y-3 reticle-corner">
                <div className="flex items-center justify-between">
                  <span className="classified-stamp-green text-[10px]">AGENT DOSSIER</span>
                  <Shield className="w-5 h-5 text-agency-accent" />
                </div>
                <div>
                  <div className="text-[10px] font-mono uppercase tracking-widest text-agency-muted">
                    Category: Food
                  </div>
                  <div className="font-display text-3xl font-black text-agency-text mt-0.5">
                    Pizza
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-agency-bgSecondary border border-agency-border text-xs text-agency-muted leading-relaxed">
                  <span className="font-mono font-bold text-agency-accent">Smart clue: </span>
                  “Served hot and shared in slices.”
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <HindiVideoPlayerModal isOpen={isVideoOpen} onClose={() => setIsVideoOpen(false)} />
    </section>
  );
};
