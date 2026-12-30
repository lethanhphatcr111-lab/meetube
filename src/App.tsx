import {
  Bell,
  Download,
  Flame,
  Home,
  Search,
  Settings,
  User,
  Users,
  Video,
} from 'lucide-react';
import { EqSheet } from './components/EqSheet';
import { HomeEffectsCanvas } from './components/HomeEffectsCanvas';
import { RecapModal } from './components/RecapModal';
import { SettingsModal } from './components/SettingsModal';
import { VideoPlayerModal } from './components/VideoPlayerModal';
import { AppProvider, useApp } from './store/AppContext';
import { ChannelView } from './views/ChannelView';
import { HomeFeedView } from './views/HomeFeedView';
import { MeeTuneView } from './views/MeeTuneView';
import {
  DownloadsView,
  NotificationsView,
  SearchView,
  SubscriptionsView,
  WatchPartyView,
  YouView,
} from './views/SecondaryViews';
import { ShortsView } from './views/ShortsView';

function AppShell() {
  const {
    mode,
    setMode,
    tubeTab,
    setTubeTab,
    settings,
    setSettingsOpen,
    toast,
    notifications,
  } = useApp();

  const unreadCount = notifications.filter((n) => !n.read).length;

  const navItems = [
    { id: 'home', label: 'Home', icon: Home },
    { id: 'shorts', label: 'Shorts', icon: Flame },
    { id: 'subscriptions', label: 'Subscriptions', icon: Video },
    { id: 'downloads', label: 'Downloads', icon: Download },
    { id: 'party', label: 'Party', icon: Users },
    { id: 'you', label: 'You', icon: User },
  ] as const;

  const bottomGlassClass = settings.youtubeMode
    ? 'border-t border-zinc-200 bg-white dark:border-white/10 dark:bg-[#09090b] rounded-none bottom-0 left-0 right-0'
    : settings.navStyle === 'liquid'
    ? 'liquid-glass-heavy rounded-full border border-white/25 bg-white/12 shadow-2xl bottom-3 left-3 right-3 mx-auto max-w-md'
    : settings.navStyle === 'jelly'
    ? 'rounded-full border border-white/15 bg-zinc-900/90 shadow-2xl bottom-3 left-3 right-3 mx-auto max-w-md'
    : 'liquid-glass rounded-3xl border border-zinc-300/80 bg-white/80 shadow-xl bottom-3 left-3 right-3 mx-auto max-w-md dark:border-white/15 dark:bg-zinc-900/75';

  return (
    <div className="relative min-h-screen bg-zinc-50 text-zinc-900 transition-colors duration-200 dark:bg-[#09090b] dark:text-zinc-100">
      <HomeEffectsCanvas effect={settings.homeEffect} theme={settings.theme} />

      {/* Top Navigation Bar — Clean 3-zone contract */}
      <header className="liquid-glass sticky top-0 z-30 flex h-16 items-center justify-between gap-6 border-b border-zinc-200/80 bg-zinc-50/85 px-4 lg:px-8 dark:border-white/5 dark:bg-[#09090b]/85">
        {/* Zone 1: Brand wordmark — tap switches between MeeTube & MeeTune just like the Android app! */}
        <button
          type="button"
          onClick={() => setMode(mode === 'meetube' ? 'meetune' : 'meetube')}
          className="flex shrink-0 items-center gap-2.5 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-[var(--accent-start)]"
          title={mode === 'meetube' ? 'Switch to MeeTune music' : 'Switch to MeeTube video'}
        >
          <img
            src="/assets/meetube-icon.png"
            alt="MeeTube"
            className="h-8 w-8 rounded-xl object-cover shadow-sm"
          />
          <span className="font-display text-lg font-bold tracking-tight text-zinc-900 dark:text-white">
            {mode === 'meetube' ? 'MeeTube' : 'MeeTune'}
          </span>
        </button>

        {/* Zone 2: Concise single-line desktop nav links */}
        <nav className="hidden items-center gap-6 md:flex">
          {mode === 'meetube' ? (
            navItems.slice(0, 5).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setTubeTab(item.id)}
                className={`whitespace-nowrap shrink-0 text-sm font-medium transition-colors ${
                  tubeTab === item.id
                    ? 'text-[var(--accent-start)]'
                    : 'text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-white'
                }`}
              >
                {item.label}
              </button>
            ))
          ) : (
            <button
              type="button"
              onClick={() => setMode('meetube')}
              className="whitespace-nowrap shrink-0 text-sm font-medium text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-white"
            >
              Back to Video
            </button>
          )}
        </nav>

        {/* Zone 3: Search / Notifications / Settings (functional compact icon group) */}
        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              setMode('meetube');
              setTubeTab('search');
            }}
            className="flex h-10 w-10 items-center justify-center rounded-full text-zinc-600 hover:bg-zinc-200 dark:text-zinc-300 dark:hover:bg-white/10"
            aria-label="Search"
          >
            <Search className="h-[18px] w-[18px]" />
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('meetube');
              setTubeTab('notifications');
            }}
            className="relative flex h-10 w-10 items-center justify-center rounded-full text-zinc-600 hover:bg-zinc-200 dark:text-zinc-300 dark:hover:bg-white/10"
            aria-label="Notifications"
          >
            <Bell className="h-[18px] w-[18px]" />
            {unreadCount > 0 && (
              <span className="accent-gradient-bg absolute top-2 right-2 h-2 w-2 rounded-full" />
            )}
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('meetube');
              setTubeTab('you');
            }}
            className="hidden h-10 w-10 items-center justify-center rounded-full text-zinc-600 hover:bg-zinc-200 sm:flex dark:text-zinc-300 dark:hover:bg-white/10"
            aria-label="Library and account"
          >
            <User className="h-[18px] w-[18px]" />
          </button>
          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            className="accent-gradient-bg flex h-9 items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold text-white shadow-sm whitespace-nowrap"
          >
            <Settings className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Customize</span>
          </button>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="relative z-10">
        {mode === 'meetune' ? (
          <MeeTuneView />
        ) : tubeTab === 'home' ? (
          <HomeFeedView />
        ) : tubeTab === 'shorts' ? (
          <ShortsView />
        ) : tubeTab === 'subscriptions' ? (
          <SubscriptionsView />
        ) : tubeTab === 'downloads' ? (
          <DownloadsView />
        ) : tubeTab === 'you' ? (
          <YouView />
        ) : tubeTab === 'search' ? (
          <SearchView />
        ) : tubeTab === 'channel' ? (
          <ChannelView />
        ) : tubeTab === 'notifications' ? (
          <NotificationsView />
        ) : tubeTab === 'party' ? (
          <WatchPartyView />
        ) : (
          <HomeFeedView />
        )}
      </main>

      {/* Mobile Floating Liquid-Glass / Flat YouTube Bottom Nav Bar */}
      <nav
        aria-label="Mobile navigation"
        className={`fixed z-30 flex items-center justify-around px-2 py-2 md:hidden ${bottomGlassClass}`}
      >
        {[
          { id: 'home', label: 'Home', icon: Home },
          { id: 'shorts', label: 'Shorts', icon: Flame },
          { id: 'subscriptions', label: 'Subs', icon: Video },
          { id: 'downloads', label: 'Saved', icon: Download },
          { id: 'you', label: 'You', icon: User },
        ].map((item) => {
          const Icon = item.icon;
          const active = mode === 'meetube' && tubeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setMode('meetube');
                setTubeTab(item.id as typeof tubeTab);
              }}
              className={`flex min-w-[54px] flex-col items-center gap-0.5 rounded-2xl px-2 py-1.5 transition-colors ${
                active
                  ? 'text-[var(--accent-start)]'
                  : 'text-zinc-600 dark:text-zinc-400'
              }`}
            >
              <Icon className="h-5 w-5" />
              {settings.showNavLabels && <span className="text-[10px] font-medium">{item.label}</span>}
            </button>
          );
        })}
      </nav>

      {/* Global Overlays */}
      <VideoPlayerModal />
      <SettingsModal />
      <EqSheet />
      <RecapModal />

      {/* Subtle Toast Feedback */}
      {toast && (
        <div className="liquid-glass-heavy fixed top-20 left-1/2 z-[70] -translate-x-1/2 rounded-full border border-white/15 bg-zinc-900/90 px-4 py-2 text-xs font-medium text-white shadow-xl">
          {toast}
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <AppProvider>
      <AppShell />
    </AppProvider>
  );
}
