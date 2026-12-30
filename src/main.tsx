import { Suspense, lazy, type ComponentType, type LazyExoticComponent } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import './index.css'
import { createBrowserRouter, RouterProvider } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'

const DashboardV2 = lazy(() => import('./pages/DashboardV2.tsx'))
const LoginPage = lazy(() => import('./pages/LoginPage.tsx'))
const AuthorityPage = lazy(() => import('./pages/AuthorityPage.tsx'))
const ResetPasswordPage = lazy(() => import('./pages/ResetPasswordPage.tsx'))
const TestUpload = lazy(() => import('./pages/TestUpload.tsx'))
const Rekapitulasi = lazy(() => import('./pages/Rekapitulasi.tsx'))
const AdminLogbookPage = lazy(() => import('./pages/AdminLogbookPage.tsx'))
const PiProdukMonitoringPage = lazy(() => import('./pages/PiProdukMonitoringPage.tsx'))
const Profile = lazy(() => import('./pages/Profile.tsx'))
const ImportJson = lazy(() => import('./pages/ImportJson.tsx'))
const RekapPendanaanPage = lazy(() => import('./pages/RekapPendanaanPage.tsx'))
const KelompokRisetPage = lazy(() => import('./pages/KelompokRisetPage.tsx'))
const DaftarPerisetPage = lazy(() => import('./pages/DaftarPerisetPage.tsx'))
const Formbaru = lazy(() => import('./pages/Formbaru.tsx'))
const BulkActivityEditor = lazy(() => import('./pages/BulkActivityEditor.tsx'))
const LogbookRoute = lazy(() => import('./routes/LogbookRoute.tsx'))
const LogbookPlaygroundRoute = lazy(() => import('./routes/LogbookPlaygroundRoute.tsx'))
// const AuthorityPage2 = lazy(() => import('./pages/art.tsx')) 

import MainLayout from './components/mainLayout.tsx'
import ProtectedRoute from './components/protectedRoute.tsx'
import AdminRoute from './components/AdminRoute.tsx'
import { AuthProvider } from './lib/AuthContext.tsx'
import { YearProvider } from './lib/YearContext.tsx'

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      gcTime: 5 * 60_000,
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
})

function PageLoading() {
  return (
    <div role="status" className="flex min-h-48 items-center justify-center p-6 text-sm text-brand-muted">
      Memuat halaman…
    </div>
  )
}

function renderPage(Page: LazyExoticComponent<ComponentType>) {
  return (
    <Suspense fallback={<PageLoading />}>
      <Page />
    </Suspense>
  )
}

const router = createBrowserRouter([
  { path: '/login', element: renderPage(LoginPage) },
  { path: '/reset-password', element: renderPage(ResetPasswordPage) },
  {
    element: <MainLayout />,
    children: [
      { path: '/', element: renderPage(DashboardV2) },
      { path: '/dashboard', element: renderPage(DashboardV2) },
      { path: '/daftar-periset', element: renderPage(DaftarPerisetPage) },
      { path: '/authority', element: renderPage(AuthorityPage) },

      {
        element: <ProtectedRoute />,
        children: [
          { path: '/logbook', element: renderPage(LogbookRoute) },
          { path: '/monitoring', element: renderPage(PiProdukMonitoringPage) },
          { path: '/profile', element: renderPage(Profile) },
          { path: '/test-upload', element: renderPage(TestUpload) },

          // Grup khusus admin: wajib login DAN role === 'admin'
          {
            element: <AdminRoute />,
            children: [
              { path: '/admin/logbook', element: renderPage(AdminLogbookPage) },
              { path: '/rekapitulasi', element: renderPage(Rekapitulasi) },
              { path: '/importjson', element: renderPage(ImportJson) },
              { path: '/rekappendanaan', element: renderPage(RekapPendanaanPage) },
              { path: '/kelompokriset', element: renderPage(KelompokRisetPage) },
              { path: '/formbaru', element: renderPage(Formbaru) },
              { path: '/admin/bulk-activity-editor', element: renderPage(BulkActivityEditor) },
              { path: '/admin/logbook-playground', element: renderPage(LogbookPlaygroundRoute) },
            ],
          },
        ],
      },
    ],
  },
])

// Urutan provider penting: AuthProvider -> YearProvider (membaca role dari Auth).
export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <YearProvider>
          <RouterProvider router={router} />
        </YearProvider>
      </AuthProvider>
    </QueryClientProvider>
  )
}

const rootElement = document.getElementById('root')!
const root = (import.meta.hot?.data.root as Root | undefined) ?? createRoot(rootElement)
if (import.meta.hot) import.meta.hot.data.root = root

root.render(
  <App />,
)
