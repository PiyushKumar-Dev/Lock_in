import { lazy, Suspense, type ReactNode } from 'react';
import { QueryClient } from '@tanstack/react-query';
import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client';
import { OFFLINE_MAX_AGE, persister, shouldPersist } from './lib/offline';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './auth/AuthProvider';
import { GuestOnly, RequireAuth, RequireOnboarded } from './auth/guards';
import { ServerWakeNotice } from './components/ServerWakeNotice';
import { LoginPage } from './features/auth/LoginPage';
import { SignupPage } from './features/auth/SignupPage';
import { ForgotPasswordPage } from './features/auth/ForgotPasswordPage';
import { ResetPasswordPage } from './features/auth/ResetPasswordPage';
import { VerifyEmailPage } from './features/auth/VerifyEmailPage';
import { LandingPage } from './features/home/LandingPage';
import { HttpError } from './api/client';
import { FullPageSpinner } from './components/ui/Spinner';
import { ToastProvider } from './components/feedback/Toast';

// Only the public pages are in the first download. The signed-in app and each heavier page (charts, drag
// and drop) load when they are first opened, so the front page stays quick on phones.
const AppShell = lazy(() => import('./components/layout/AppShell').then((m) => ({ default: m.AppShell })));
const TodayPage = lazy(() => import('./features/today/TodayPage').then((m) => ({ default: m.TodayPage })));
const FocusPage = lazy(() => import('./features/focus/FocusPage').then((m) => ({ default: m.FocusPage })));
const SettingsLayout = lazy(() =>
  import('./features/settings/SettingsLayout').then((m) => ({ default: m.SettingsLayout })),
);
const SettingsIndex = lazy(() =>
  import('./features/settings/SettingsLayout').then((m) => ({ default: m.SettingsIndex })),
);
const CategoriesPanel = lazy(() =>
  import('./features/settings/CategoriesPanel').then((m) => ({ default: m.CategoriesPanel })),
);
const AboutPanel = lazy(() =>
  import('./features/settings/AboutPanel').then((m) => ({ default: m.AboutPanel })),
);
const TemplatesPanel = lazy(() =>
  import('./features/settings/TemplatesPanel').then((m) => ({ default: m.TemplatesPanel })),
);
const TasksPage = lazy(() => import('./features/tasks/TasksPage').then((m) => ({ default: m.TasksPage })));
const WeekPage = lazy(() => import('./features/week/WeekPage').then((m) => ({ default: m.WeekPage })));
const MonthPage = lazy(() => import('./features/month/MonthPage').then((m) => ({ default: m.MonthPage })));
const ProgressPage = lazy(() =>
  import('./features/progress/ProgressPage').then((m) => ({ default: m.ProgressPage })),
);
const HealthLayout = lazy(() =>
  import('./features/health/HealthLayout').then((m) => ({ default: m.HealthLayout })),
);
const NutritionPage = lazy(() =>
  import('./features/health/NutritionPage').then((m) => ({ default: m.NutritionPage })),
);
const WorkoutsPage = lazy(() =>
  import('./features/health/WorkoutsPage').then((m) => ({ default: m.WorkoutsPage })),
);
const ProfilePanel = lazy(() =>
  import('./features/settings/ProfilePanel').then((m) => ({ default: m.ProfilePanel })),
);
const DayGoalsPanel = lazy(() =>
  import('./features/settings/DayGoalsPanel').then((m) => ({ default: m.DayGoalsPanel })),
);
const NumbersPanel = lazy(() =>
  import('./features/settings/NumbersPanel').then((m) => ({ default: m.NumbersPanel })),
);
const PrivacyPanel = lazy(() =>
  import('./features/settings/PrivacyPanel').then((m) => ({ default: m.PrivacyPanel })),
);
const LockPanel = lazy(() => import('./features/settings/LockPanel').then((m) => ({ default: m.LockPanel })));
const DataPanel = lazy(() => import('./features/settings/DataPanel').then((m) => ({ default: m.DataPanel })));
const AccountPanel = lazy(() =>
  import('./features/settings/AccountPanel').then((m) => ({ default: m.AccountPanel })),
);
const OnboardingPage = lazy(() =>
  import('./features/onboarding/OnboardingPage').then((m) => ({ default: m.OnboardingPage })),
);
const FriendsPage = lazy(() =>
  import('./features/friends/FriendsPage').then((m) => ({ default: m.FriendsPage })),
);
const ProfilePage = lazy(() =>
  import('./features/profile/ProfilePage').then((m) => ({ default: m.ProfilePage })),
);
const SharedDayPage = lazy(() =>
  import('./features/profile/SharedDayPage').then((m) => ({ default: m.SharedDayPage })),
);
const GroupsPage = lazy(() =>
  import('./features/groups/GroupsPage').then((m) => ({ default: m.GroupsPage })),
);
const GroupPage = lazy(() => import('./features/groups/GroupPage').then((m) => ({ default: m.GroupPage })));
const JoinGroupPage = lazy(() =>
  import('./features/groups/JoinGroupPage').then((m) => ({ default: m.JoinGroupPage })),
);
const LeaderboardPage = lazy(() =>
  import('./features/leaderboard/LeaderboardPage').then((m) => ({ default: m.LeaderboardPage })),
);
const CategoryPage = lazy(() =>
  import('./features/sections/CategoryPage').then((m) => ({ default: m.CategoryPage })),
);
const page = (el: ReactNode) => (
  <Suspense fallback={<div className="h-64 animate-pulse rounded-xl bg-line-2" aria-busy="true" />}>
    {el}
  </Suspense>
);

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      gcTime: OFFLINE_MAX_AGE, // must be at least the persisted copy's age, or restored data is dropped
      retry: (count, err) => !(err instanceof HttpError && err.status < 500) && count < 2,
    },
  },
});

export function AppRoutes() {
  return (
    <Routes>
      <Route element={<GuestOnly />}>
        <Route path="/" element={<LandingPage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/signup" element={<SignupPage />} />
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
      </Route>
      <Route path="/reset-password" element={<ResetPasswordPage />} />
      <Route path="/verify-email" element={<VerifyEmailPage />} />
      <Route element={<RequireAuth />}>
        <Route path="/welcome" element={page(<OnboardingPage />)} />
        <Route element={<RequireOnboarded />}>
          <Route
            path="/focus"
            element={
              <Suspense fallback={<div className="min-h-dvh bg-accent" aria-busy="true" />}>
                <FocusPage />
              </Suspense>
            }
          />
          <Route
            element={
              <Suspense fallback={<FullPageSpinner />}>
                <AppShell />
              </Suspense>
            }
          >
            <Route path="/today" element={page(<TodayPage />)} />
            <Route path="/tasks" element={page(<TasksPage />)} />
            <Route path="/c/:id" element={page(<CategoryPage />)} />
            <Route path="/week" element={page(<WeekPage />)} />
            <Route path="/month" element={page(<MonthPage />)} />
            <Route path="/progress" element={page(<ProgressPage />)} />
            <Route path="/leaderboard" element={page(<LeaderboardPage />)} />
            <Route path="/friends" element={page(<FriendsPage />)} />
            <Route path="/u/:username" element={page(<ProfilePage />)} />
            <Route path="/u/:username/day/:date" element={page(<SharedDayPage />)} />
            <Route path="/groups" element={page(<GroupsPage />)} />
            <Route path="/groups/:id" element={page(<GroupPage />)} />
            <Route path="/join/:code" element={page(<JoinGroupPage />)} />
            <Route path="/health" element={page(<HealthLayout />)}>
              <Route index element={<Navigate to="nutrition" replace />} />
              <Route path="nutrition" element={page(<NutritionPage />)} />
              <Route path="workouts" element={page(<WorkoutsPage />)} />
            </Route>
            <Route path="/settings" element={page(<SettingsLayout />)}>
              <Route index element={page(<SettingsIndex />)} />
              <Route
                path="profile"
                element={page(
                  <div className="space-y-5">
                    <LockPanel />
                    <ProfilePanel />
                    <AboutPanel />
                  </div>,
                )}
              />
              <Route path="day" element={page(<DayGoalsPanel />)} />
              <Route path="categories" element={page(<CategoriesPanel />)} />
              <Route path="templates" element={page(<TemplatesPanel />)} />
              <Route path="numbers" element={page(<NumbersPanel />)} />
              <Route path="privacy" element={page(<PrivacyPanel />)} />
              <Route path="data" element={page(<DataPanel />)} />
              <Route path="account" element={page(<AccountPanel />)} />
            </Route>
          </Route>
        </Route>
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export function App() {
  return (
    <PersistQueryClientProvider
      client={queryClient}
      persistOptions={{
        persister: persister!,
        maxAge: OFFLINE_MAX_AGE,
        buster: 'v2', // bump when the shape of saved data changes, so old copies are thrown away
        dehydrateOptions: { shouldDehydrateQuery: shouldPersist },
      }}
    >
      <BrowserRouter>
        <ToastProvider>
          <AuthProvider>
            <AppRoutes />
          </AuthProvider>
          <ServerWakeNotice />
        </ToastProvider>
      </BrowserRouter>
    </PersistQueryClientProvider>
  );
}
