import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from '@lib/AuthContext'
import DataLoading from '@components/DataLoading'

export default function ProtectedRoute() {
  const { session, sessionLoading } = useAuth()
  const location = useLocation()

  if (sessionLoading) return <DataLoading label="Memeriksa sesi akun..." />
  if (!session) return <Navigate to="/login" replace state={{ from: location }} />

  return <Outlet />
}