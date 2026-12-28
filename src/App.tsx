import React, { useEffect, useState } from 'react';
import {
  BrowserRouter,
  HashRouter,
  Routes,
  Route,
  Navigate,
  useLocation,
} from 'react-router-dom';
import { Navbar } from './components/layout/Navbar';
import { Footer } from './components/layout/Footer';
import { GameTopBar } from './components/game/GameTopBar';
import { UpdatePromptModal } from './components/update/UpdatePromptModal';
import { updateManager } from './services/updateManager';
import { Home } from './pages/Home';
import { HowToPlay } from './pages/HowToPlay';
import { PracticeRound } from './pages/PracticeRound';
import { EconomyHub } from './pages/EconomyHub';
import { RoomConnection } from './pages/RoomConnection';
import { RoleReveal } from './pages/RoleReveal';
import { Discussion } from './pages/Discussion';
import { DuelGuess } from './pages/DuelGuess';
import { Voting } from './pages/Voting';
import { RoundSummary } from './pages/RoundSummary';
import { FinalLeaderboard } from './pages/FinalLeaderboard';
import { RematchLobby } from './pages/RematchLobby';
import { RoomAccessModal } from './components/preview/RoomAccessModal';
import { RouteAudioSync } from './components/audio/RouteAudioSync';
import {
  initializePlaygamaBridge,
  notifyGameReady,
  reportLoadingProgress,
} from './services/playgamaBridge';

const Router = import.meta.env.VITE_ROUTER_MODE === 'hash' ? HashRouter : BrowserRouter;

const AppShell: React.FC = () => {
  const location = useLocation();
  const [isGlobalModalOpen, setIsGlobalModalOpen] = useState(false);
  const isInGameRoute = location.pathname.startsWith('/room/');

  // Defer optional PWA updates while inside an active multiplayer match
  useEffect(() => {
    updateManager.setActiveMatch(isInGameRoute);
  }, [isInGameRoute]);

  return (
    <div className="min-h-[100dvh] bg-agency-bg text-agency-text flex flex-col font-sans selection:bg-agency-accent selection:text-agency-dark">
      {/* Dedicated compact in-game app bar on active matches; full website Navbar elsewhere */}
      {isInGameRoute ? (
        <GameTopBar />
      ) : (
        <Navbar onPlayClick={() => setIsGlobalModalOpen(true)} />
      )}

      {/* Main Content Router */}
      <main className={isInGameRoute ? 'flex-1 pb-safe px-safe' : 'flex-1'}>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/how-to-play" element={<HowToPlay />} />
          <Route path="/practice" element={<PracticeRound />} />
          <Route path="/hub" element={<EconomyHub />} />
          <Route path="/room/:code" element={<RoomConnection />} />
          <Route path="/room/:code/role-reveal" element={<RoleReveal />} />
          <Route path="/room/:code/discussion" element={<Discussion />} />
          <Route path="/room/:code/duel-guess" element={<DuelGuess />} />
          <Route path="/room/:code/voting" element={<Voting />} />
          <Route path="/room/:code/round-summary" element={<RoundSummary />} />
          <Route path="/room/:code/final-results" element={<FinalLeaderboard />} />
          <Route path="/room/:code/rematch" element={<RematchLobby />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>

      {/* Hide bulky website Footer inside live multiplayer rooms */}
      {!isInGameRoute && <Footer />}

      {/* Global Room Access Modal */}
      <RoomAccessModal
        isOpen={isGlobalModalOpen}
        onClose={() => setIsGlobalModalOpen(false)}
      />

      {/* Smart PWA Update Dialog */}
      <UpdatePromptModal />
    </div>
  );
};

export const App: React.FC = () => {
  // Initialize Playgama Bridge safely (single-flight & StrictMode-safe).
  // Standalone browser mode proceeds immediately without waiting on any external SDK.
  useEffect(() => {
    let active = true;
    let rafId = 0;

    void initializePlaygamaBridge().then((bridgeStatus) => {
      if (!active || bridgeStatus !== 'initialized') return;
      reportLoadingProgress(100);
      rafId = requestAnimationFrame(() => {
        if (active) {
          void notifyGameReady();
        }
      });
    });

    return () => {
      active = false;
      if (rafId) {
        cancelAnimationFrame(rafId);
      }
    };
  }, []);

  return (
    <Router>
      <RouteAudioSync />
      <AppShell />
    </Router>
  );
};

export default App;
