import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from '@lib/AuthContext'
import DataLoading from '@components/DataLoading'

export default function AdminRoute() {
  const { session, sessionLoading, role, roleLoading } = useAuth()
  const location = useLocation()

  if (sessionLoading || roleLoading) {
    return <DataLoading label="Memeriksa akses administrator..." />
  }

  if (!session) {
    return <Navigate to="/login" replace state={{ from: location }} />
  }

  if (role !== 'admin') {
    return <Navigate to="/dashboard" replace />
  }

  return <Outlet />
}