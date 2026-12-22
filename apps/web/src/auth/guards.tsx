import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from './AuthProvider';
import { FullPageSpinner } from '../components/ui/Spinner';

export function RequireAuth() {
  const { status } = useAuth();
  const location = useLocation();
  if (status === 'loading') return <FullPageSpinner />;
  if (status === 'signed-out') return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  return <Outlet />;
}

/** Login/signup pages: bounce signed-in users into the app. */
export function GuestOnly() {
  const { status } = useAuth();
  if (status === 'loading') return <FullPageSpinner />;
  if (status === 'signed-in') return <Navigate to="/today" replace />;
  return <Outlet />;
}

/** New accounts go through the short setup at /welcome before the app. */
export function RequireOnboarded() {
  const { user } = useAuth();
  const location = useLocation();
  // Remember where they were heading (e.g. a group invite link) so setup can send them on afterwards.
  if (user && !user.onboarded)
    return <Navigate to="/welcome" replace state={{ from: location.pathname + location.search }} />;
  return <Outlet />;
}
