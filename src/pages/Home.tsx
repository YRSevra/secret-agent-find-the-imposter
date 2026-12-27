import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Sparkles, Video, X } from 'lucide-react';
import { Hero } from '../components/sections/Hero';
import { GameInformation } from '../components/sections/GameInformation';
import { Features } from '../components/sections/Features';
import { HowItWorks } from '../components/sections/HowItWorks';
import { ScreenFoundationShowcase } from '../components/preview/ScreenFoundationShowcase';
import { AndroidDownloadSection } from '../components/sections/AndroidDownloadSection';
import { RoomAccessModal } from '../components/preview/RoomAccessModal';
import { HindiVideoPlayerModal } from '../components/video/HindiVideoPlayerModal';

const WELCOME_KEY = 'secret_agent_welcome_dismissed_v5';

export const Home: React.FC = () => {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isVideoOpen, setIsVideoOpen] = useState(false);
  const [showWelcome, setShowWelcome] = useState(() => {
    try {
      return localStorage.getItem(WELCOME_KEY) !== '1';
    } catch {
      return false;
    }
  });

  const dismissWelcome = () => {
    setShowWelcome(false);
    try {
      localStorage.setItem(WELCOME_KEY, '1');
    } catch {
      // ignore
    }
  };

  return (
    <div className="flex flex-col min-h-screen">
      {showWelcome && (
        <div className="bg-agency-bgSecondary border-b border-agency-border px-4 py-2.5">
          <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 text-agency-text font-medium">
              <Sparkles className="w-4 h-4 text-agency-accent shrink-0" />
              <span>
                <strong>First time here?</strong> Learn in 60 seconds with our Hindi Practice Round or Masterclass video!
              </span>
            </div>
            <div className="flex items-center gap-2">
              <Link
                to="/practice"
                className="px-3 py-1 rounded-full bg-agency-accent text-agency-accentText font-mono font-bold text-[11px]"
              >
                PRACTICE
              </Link>
              <button
                type="button"
                onClick={() => setIsVideoOpen(true)}
                className="px-3 py-1 rounded-full bg-agency-card border border-agency-border text-agency-text font-mono font-bold text-[11px] flex items-center gap-1"
              >
                <Video className="w-3 h-3 text-agency-accent" />
                VIDEO
              </button>
              <button
                type="button"
                onClick={dismissWelcome}
                aria-label="Dismiss welcome banner"
                className="p-1 text-agency-muted hover:text-agency-text"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      <Hero onPlayClick={() => setIsModalOpen(true)} />
      <GameInformation />
      <Features />
      <HowItWorks />
      <AndroidDownloadSection />
      <ScreenFoundationShowcase />

      <RoomAccessModal isOpen={isModalOpen} onClose={() => setIsModalOpen(false)} />
      <HindiVideoPlayerModal isOpen={isVideoOpen} onClose={() => setIsVideoOpen(false)} />
    </div>
  );
};

export default Home;
