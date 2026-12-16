import { StrictMode, Suspense, lazy, type ComponentType, type LazyExoticComponent } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import './index.css'
import { createBrowserRouter, RouterProvider } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'

const Dashboard2 = lazy(() => import('./pages/dashboard_v2.tsx'))
const LoginPage = lazy(() => import('./pages/loginPage.tsx'))
const AuthorityPage = lazy(() => import('./pages/authority.tsx'))
const ResetPasswordPage = lazy(() => import('./pages/resetPassword.tsx'))
const TestUpload = lazy(() => import('./pages/TestUpload.tsx'))
const Rekapitulasi = lazy(() => import('./pages/rekapitulasi.tsx'))
const AdminLogbookPage = lazy(() => import('./pages/adminLogbookPage.tsx'))
const Profile = lazy(() => import('./pages/profile.tsx'))
const ImportJson = lazy(() => import('./pages/importjson.tsx'))
const RekapPendanaan = lazy(() => import('./pages/Rekappendanaan.tsx'))
const KelompokRiset = lazy(() => import('./pages/kelompokriset.tsx'))
const DaftarPeristPage = lazy(() => import('./pages/daftarPeriset.tsx'))
const Formbaru = lazy(() => import('./pages/Formbaru.tsx'))
const BulkActivityEditor = lazy(() => import('./pages/bulkActivityEditor.tsx'))
const LogbookRoute = lazy(() => import('./routes/LogbookRoute.tsx'))
const LogbookPlaygroundRoute = lazy(() => import('./routes/LogbookPlaygroundRoute.tsx'))
const AuthorityPage2 = lazy(() => import('./pages/art.tsx')) 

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
      // { path: '/', element: renderPage(Dashboard2) },
      { path: '/', element: renderPage(AuthorityPage2) },
      // { path: '/dashboard', element: renderPage(Dashboard2) },
      { path: '/dashboard', element: renderPage(AuthorityPage2) },
      { path: '/daftar-periset', element: renderPage(DaftarPeristPage) },
      { path: '/authority', element: renderPage(AuthorityPage) },

      {
        element: <ProtectedRoute />,
        children: [
          { path: '/logbook', element: renderPage(LogbookRoute) },
          { path: '/profile', element: renderPage(Profile) },
          { path: '/test-upload', element: renderPage(TestUpload) },

          // Grup khusus admin: wajib login DAN role === 'admin'
          {
            element: <AdminRoute />,
            children: [
              { path: '/admin/logbook', element: renderPage(AdminLogbookPage) },
              { path: '/rekapitulasi', element: renderPage(Rekapitulasi) },
              { path: '/importjson', element: renderPage(ImportJson) },
              { path: '/rekappendanaan', element: renderPage(RekapPendanaan) },
              { path: '/kelompokriset', element: renderPage(KelompokRiset) },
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
  <StrictMode>
    <App />
  </StrictMode>,
)
