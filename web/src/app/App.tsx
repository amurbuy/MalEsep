import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { useState } from 'react'
import { BrowserRouter, Navigate, Route, Routes, useLocation, type Location } from 'react-router'

import { LoginPage } from '@/features/auth/LoginPage'
import { RegisterPage } from '@/features/auth/RegisterPage'
import { useUserId } from '@/features/auth/useUserId'
import { EnterCodePage } from '@/features/farms/EnterCodePage'
import { FarmPage } from '@/features/farms/FarmPage'
import { FarmScope } from '@/features/farms/FarmScope'
import { FarmSettingsPage } from '@/features/farms/FarmSettingsPage'
import { InvitePage } from '@/features/farms/InvitePage'
import { NewFarmPage } from '@/features/farms/NewFarmPage'
import { StartPage } from '@/features/farms/StartPage'
import { SignedInLayout } from './SignedInLayout'

export function App() {
  const userId = useUserId()
  return (
    <BrowserRouter>
      {/* New key = new cache: one user's data never shows up for the next one. */}
      <UserScope key={userId ?? 'guest'}>
        {userId ? <SignedInRoutes userId={userId} /> : <GuestRoutes />}
      </UserScope>
    </BrowserRouter>
  )
}

function UserScope({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        // 'always': offline requests fail with a message instead of loading forever.
        defaultOptions: { queries: { networkMode: 'always', refetchOnReconnect: true } },
      }),
  )
  return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
}

type FromState = { from?: Location } | null

function GuestRoutes() {
  const location = useLocation()
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/register" element={<RegisterPage />} />
      <Route path="*" element={<Navigate to="/login" replace state={{ from: location }} />} />
    </Routes>
  )
}

function SignedInRoutes({ userId }: { userId: string }) {
  const { state } = useLocation()
  const target = (state as FromState)?.from ?? '/'
  return (
    <Routes>
      <Route element={<SignedInLayout userId={userId} />}>
        <Route index element={<StartPage />} />
        <Route path="farms/new" element={<NewFarmPage />} />
        <Route path="farms/:farmId" element={<FarmScope />}>
          <Route index element={<FarmPage />} />
          <Route path="settings" element={<FarmSettingsPage />} />
        </Route>
        <Route path="invite" element={<EnterCodePage />} />
        <Route path="invite/:code" element={<InvitePage />} />
      </Route>
      {['/login', '/register'].map((path) => (
        <Route key={path} path={path} element={<Navigate to={target} replace />} />
      ))}
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
