import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';

import { LoginPage } from '../features/auth/LoginPage';
import { AdminLayout } from '../components/layout/AdminLayout';
import { useSession } from '../features/auth/SessionProvider';
import { DashboardPage } from '../features/dashboard/DashboardPage';
import { ProtectedRoute } from './ProtectedRoute';

export function AppRouter() {
  const { status } = useSession();
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={
          status === 'authenticated' ? <Navigate to="/admin" replace /> : <LoginPage />
        } />
        <Route path="/admin" element={<ProtectedRoute />}>
          <Route element={<AdminLayout />}>
            <Route index element={<DashboardPage />} />
          </Route>
        </Route>
        <Route path="*" element={<Navigate to={status === 'authenticated' ? '/admin' : '/login'} replace />} />
      </Routes>
    </BrowserRouter>
  );
}
