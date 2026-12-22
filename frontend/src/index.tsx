import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter as Router, Routes, Route } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import Home from './pages/Home/Home';
import DraftSetup from './pages/DraftSetup/DraftSetup';
import TeamPlanner from './pages/TeamPlanner/TeamPlanner';
import FAQ from './pages/FAQ/FAQ';
import Pokedex from './pages/Pokedex/Pokedex';
import Info from './pages/Info/Info';
import BossBattles from './pages/BossBattles/BossBattles';
import Calculator from './pages/Calculator/Calculator';
import SpeedTest from './pages/SpeedTest/SpeedTest';
import './shared/style/theme.scss';
import PatchNotes from './pages/PatchNotes/PatchNotes';
import AuctionPage from './pages/Auction/AuctionPage';
import Draft1v1Page from './pages/Draft1v1/Draft1v1Page';
import BoosterDraftPage from './pages/BoosterDraft/BoosterDraftPage';
import LobbyViewer from './pages/LobbyViewer/LobbyViewer';
import LeaderboardPage from './pages/LeaderboardPage';
import Stats from './pages/Stats/Stats';
import Admin from './pages/Admin/Admin';
import SourceCodePage from './pages/SourceCodePage';
import SaveChecker from './pages/Auction/SaveChecker';
import EmulatorPage from './pages/Emulator/EmulatorPage';
import SpectatePage from './pages/Spectate/SpectatePage';
import SaveUploaderPage from './pages/SaveUploader/SaveUploaderPage';
import ScrollToTop from './shared/components/ScrollToTop';
import { applyPageZoom, DEFAULT_PAGE_ZOOM, getStoredPageZoom } from './shared/utils/pageZoom';

if ('scrollRestoration' in window.history) {
  window.history.scrollRestoration = 'manual';
}

// Restore the header +/- page zoom before the first paint.
applyPageZoom(getStoredPageZoom() ?? DEFAULT_PAGE_ZOOM);

// Profile data is cached here so revisiting a player is instant. Keep retries
// conservative: a missing profile is usually a bad URL, not a flaky request.
const queryClient = new QueryClient({
  defaultOptions: {
    queries: { staleTime: 60_000, retry: 1, refetchOnWindowFocus: false },
  },
});

const container = document.getElementById('root');
if (container) {
  const root = ReactDOM.createRoot(container);
  root.render(
    <React.StrictMode>
      <QueryClientProvider client={queryClient}>
        <Router>
          <ScrollToTop />
          <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/DraftSetup" element={<DraftSetup />} />
          <Route path="/Draft1v1" element={<Draft1v1Page />} />
          <Route path="/BoosterDraft" element={<BoosterDraftPage />} />
          <Route path="/Auction" element={<AuctionPage />} />
          <Route path="/SaveChecker" element={<SaveChecker />} />
          <Route path="/LobbyViewer" element={<LobbyViewer />} />
          <Route path="/Leaderboard" element={<LeaderboardPage />} />
          <Route path="/Stats" element={<Stats />} />
          <Route path="/Stats/:tab" element={<Stats />} />
          <Route path="/Stats/PlayerProfiles/:username" element={<Stats />} />
          <Route path="/TeamPlanner" element={<TeamPlanner />} />
          <Route path="/FAQ" element={<FAQ />} />
          <Route path="/Pokedex" element={<Pokedex />} />
          <Route path="/Pokedex/:tab" element={<Pokedex />} />
          <Route path="/Info" element={<Info />} />
          <Route path="/BossBattles" element={<BossBattles />} />
          <Route path="/Calculator" element={<Calculator />} />
          <Route path="/SpeedTest" element={<SpeedTest />} />
          <Route path="/PatchNotes" element={<PatchNotes />} />
          <Route path="/SourceCode" element={<SourceCodePage />} />
          <Route path="/Admin" element={<Admin />} />
          <Route path="/Emulator" element={<EmulatorPage />} />
          <Route path="/Emulator/:draftId" element={<EmulatorPage />} />
          <Route path="/Spectate" element={<SpectatePage />} />
          <Route path="/Spectate/:draftId" element={<SpectatePage />} />
          <Route path="/SaveReader" element={<SaveUploaderPage />} />
          </Routes>
        </Router>
      </QueryClientProvider>
    </React.StrictMode>
  );
} else {
  throw new Error("Root container not found");
}
