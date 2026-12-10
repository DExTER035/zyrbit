import React, { useEffect, useState, lazy, Suspense } from 'react'
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom'
import SplashScreen from './screens/SplashScreen.jsx'
import WelcomeScreen from './screens/WelcomeScreen.jsx'
import LoginScreen from './screens/LoginScreen.jsx'
import WelcomeAnimation from './screens/WelcomeAnimation.jsx'
import supabase from './lib/supabase/index.js'
import { ensureProfile } from './lib/friendTag.js'
import AppLayout from './components/layout/AppLayout.jsx'
import Logo from './components/ui/Logo.jsx'
import InstallBanner from './components/layout/InstallBanner.jsx'
import GoalSetupScreen from './screens/GoalSetupScreen.jsx'

import { SubscriptionProvider } from './context/SubscriptionContext.jsx'
import PaywallOverlay from './components/ui/PaywallOverlay.jsx'
import { useHabitReminders } from './hooks/useHabitReminders.js'
import { trackPageView, recordMilestone } from './lib/analytics/index.js'
import { useOfflineDetector } from './hooks/useOfflineDetector.js'
import ErrorBoundary from './components/common/ErrorBoundary.jsx'
import { isModuleEnabled } from './config/features.js'

const Zenith = lazy(() => import('./pages/Zenith/index.jsx'))
const Growth = lazy(() => import('./pages/Growth/index.jsx'))
const Health = lazy(() => import('./pages/Health/index.jsx'))
const Food = lazy(() => import('./pages/Food/index.jsx'))
const Wealth = lazy(() => import('./pages/Wealth/index.jsx'))
const Profile = lazy(() => import('./pages/Profile/index.jsx'))
const Track = lazy(() => import('./pages/Track/index.jsx'))
const Insights = lazy(() => import('./pages/Insights/index.jsx'))
// Internal design inspector: hidden in v1 (see src/config/features.js)
const Showcase5Tabs = lazy(() => import('./pages/Showcase5Tabs.jsx'))

const requestNotificationPermission = async () => {
  if (!('Notification' in window)) return
  if (Notification.permission === 'default') {
    await Notification.requestPermission()
  }
}

const LoadingScreen = () => (
  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100vh', background: '#0B0D0F', flexDirection: 'column', gap: '20px' }}>
    <Logo size={56} />
    <div style={{ width: '32px', height: '2px', background: '#1FA36F', borderRadius: '2px', opacity: 0.8 }}/>
  </div>
)

function ProtectedRoute({ children, onSignOut }) {
  const [session, setSession] = useState(undefined)

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session)
      if (session?.user) ensureProfile(session.user)
    })
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setSession(session)
      if (session?.user) ensureProfile(session.user)
      if (!session && onSignOut) onSignOut()
    })
    
    requestNotificationPermission()
    return () => subscription.unsubscribe()
  }, [onSignOut])



  if (session === undefined) return <LoadingScreen />
  // If no session, the App logic handles routing them to LoginScreen, but just in case:
  if (!session) return null 

  return (
    <AppLayout userId={session?.user?.id}>
      <Suspense fallback={<LoadingScreen />}>
        {children}
      </Suspense>
    </AppLayout>
  )
}

// Inner component placed inside BrowserRouter so it can use useLocation
function AppPageTracker({ userId }) {
  const location = useLocation()
  useEffect(() => {
    if (userId) {
      trackPageView(userId, location.pathname)
    }
  }, [location.pathname, userId])
  return null
}

function RedirectToLogin({ onSignOut }) {
  useEffect(() => {
    supabase.auth.signOut().then(() => {
      if (onSignOut) onSignOut()
    })
  }, [onSignOut])
  return null
}

function MainApp({ handleSignOut, currentUserId }) {
  return (
    <BrowserRouter>
      <AppPageTracker userId={currentUserId} />
      <Routes>
        <Route path="/zenith" element={<ProtectedRoute onSignOut={handleSignOut}><Zenith /></ProtectedRoute>} />
        <Route path="/growth" element={<ProtectedRoute onSignOut={handleSignOut}><Growth /></ProtectedRoute>} />
        <Route path="/profile" element={<ProtectedRoute onSignOut={handleSignOut}><Profile /></ProtectedRoute>} />
        {/* v1 scope: hidden modules redirect home (see src/config/features.js) */}
        <Route path="/track" element={isModuleEnabled('track') ? <ProtectedRoute onSignOut={handleSignOut}><Track /></ProtectedRoute> : <Navigate to="/growth" replace />} />
        <Route path="/insights" element={isModuleEnabled('insights') ? <ProtectedRoute onSignOut={handleSignOut}><Insights /></ProtectedRoute> : <Navigate to="/zenith" replace />} />
        <Route path="/health" element={isModuleEnabled('health') ? <ProtectedRoute onSignOut={handleSignOut}><Health /></ProtectedRoute> : <Navigate to="/zenith" replace />} />
        <Route path="/wealth" element={isModuleEnabled('wealth') ? <ProtectedRoute onSignOut={handleSignOut}><Wealth /></ProtectedRoute> : <Navigate to="/zenith" replace />} />
        <Route path="/food" element={isModuleEnabled('food') ? <ProtectedRoute onSignOut={handleSignOut}><Food /></ProtectedRoute> : <Navigate to="/zenith" replace />} />
        <Route path="/dex" element={<Navigate to="/zenith?openDex=true" replace />} />
        <Route path="/challenge" element={<Navigate to="/growth" replace />} />
        <Route path="/stats" element={<Navigate to="/zenith" replace />} />
        <Route path="/space" element={<Navigate to="/profile" replace />} />
        {isModuleEnabled('showcase') && <Route path="/showcase" element={<Suspense fallback={<LoadingScreen />}><Showcase5Tabs /></Suspense>} />}
        <Route path="/login" element={<RedirectToLogin onSignOut={handleSignOut} />} />
        <Route path="/" element={
          (isModuleEnabled('showcase') && typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('screen') === 'showcase')
            ? <Suspense fallback={<LoadingScreen />}><Showcase5Tabs /></Suspense>
            : <Navigate to="/zenith" replace />
        } />
        <Route path="*" element={<Navigate to="/zenith" replace />} />
      </Routes>
    </BrowserRouter>
  )
}

const OfflineBanner = () => (
  <div style={{
    position: 'fixed',
    bottom: '90px',
    left: '50%',
    transform: 'translateX(-50%)',
    background: 'rgba(239, 68, 68, 0.95)',
    color: '#FFFFFF',
    padding: '8px 16px',
    borderRadius: '20px',
    fontSize: '11px',
    fontWeight: 700,
    letterSpacing: '1.2px',
    textTransform: 'uppercase',
    boxShadow: '0 4px 12px rgba(239, 68, 68, 0.3)',
    zIndex: 1000,
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    fontFamily: "'Inter', sans-serif",
    backdropFilter: 'blur(8px)',
  }}>
    <span style={{ fontSize: '12px' }}>📡</span> Offline Mode
  </div>
)

export default function App() {
  const showcaseAllowed = isModuleEnabled('showcase')
  const isShowcaseRequested = showcaseAllowed && typeof window !== 'undefined' && (
    new URLSearchParams(window.location.search).get('screen') === 'showcase' ||
    window.location.pathname === '/showcase'
  )

  const [screen, setScreen] = useState(() => isShowcaseRequested ? 'showcase' : 'splash') // 'splash' | 'welcome' | 'login' | 'goal-setup' | 'app' | 'showcase'
  const [loginInitialMode, setLoginInitialMode] = useState('login')
  const [isInitializing, setIsInitializing] = useState(!isShowcaseRequested)
  const [currentUserId, setCurrentUserId] = useState(null)
  const [_currentUserName, setCurrentUserName] = useState('Builder')



  const isOffline = useOfflineDetector()

  useHabitReminders(currentUserId)

  useEffect(() => {
    const checkAuthStatus = async () => {
      const urlParams = new URLSearchParams(window.location.search)
      const paramScreen = urlParams.get('screen')
      if (paramScreen && (paramScreen !== 'showcase' || showcaseAllowed)) {
        setScreen(paramScreen)
        const paramMode = urlParams.get('mode')
        if (paramMode) setLoginInitialMode(paramMode)
        setIsInitializing(false)
        const htmlSplash = document.getElementById('splash')
        if (htmlSplash) htmlSplash.remove()
        return
      }

      if (showcaseAllowed && window.location.pathname === '/showcase') {
        setScreen('showcase')
        setIsInitializing(false)
        const htmlSplash = document.getElementById('splash')
        if (htmlSplash) htmlSplash.remove()
        return
      }

      const launched = localStorage.getItem('zyrbit_launched')

      // Add a 5s timeout — if Supabase hangs, fall through gracefully
      let session = null
      try {
        const result = await Promise.race([
          supabase.auth.getSession(),
          new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), 5000))
        ])
        session = result?.data?.session ?? null
      } catch {
        // Supabase timed out or failed — treat as logged out
      }

      if (session) {
        localStorage.setItem('zyrbit_launched', 'true')
        setCurrentUserId(session.user.id)
        setScreen('app')
        // Record first login milestone (non-blocking)
        recordMilestone(session.user.id, 'first_login')
      } else if (launched) {
        setScreen('welcome')
      } else {
        setScreen('splash')
      }
      setIsInitializing(false)

      // Instantly remove HTML loader once React is ready to take over
      const htmlSplash = document.getElementById('splash')
      if (htmlSplash) {
        htmlSplash.style.opacity = '0'
        setTimeout(() => htmlSplash.remove(), 400)
      }
    }
    checkAuthStatus()

    const { data: { subscription } } = supabase.auth.onAuthStateChange(async (_event, session) => {
      const urlParams = new URLSearchParams(window.location.search)
      if (showcaseAllowed && (urlParams.get('screen') === 'showcase' || window.location.pathname === '/showcase')) {
        return
      }
      if (session) {
        localStorage.setItem('zyrbit_launched', 'true')
        setCurrentUserId(session.user.id)
        setScreen('app')
        recordMilestone(session.user.id, 'first_login')
      }
    })

    return () => subscription.unsubscribe()
  }, [showcaseAllowed])

  const handleLoginSuccess = (userId, userName, isNewUser = false) => {
    localStorage.setItem('zyrbit_launched', 'true')
    setCurrentUserId(userId)
    setCurrentUserName(userName || 'Builder')
    if (isNewUser) {
      setScreen('goal-setup')
    } else {
      setScreen('app')
    }
  }

  const handleSignOut = () => {
    try { sessionStorage.removeItem('dexos_session_chat'); } catch { /* ignore */ }
    setLoginInitialMode('login')
    setScreen('welcome')
  }

  // Showcase preview bypasses auth loading states completely
  if (screen === 'showcase' || isShowcaseRequested) {
    return (
      <SubscriptionProvider>
        <ErrorBoundary>
          <div className="app-container">
            <Suspense fallback={<LoadingScreen />}>
              <Showcase5Tabs />
            </Suspense>
          </div>
        </ErrorBoundary>
      </SubscriptionProvider>
    )
  }

  if (isInitializing) return <LoadingScreen />

  return (
    <SubscriptionProvider>
      <ErrorBoundary>
        <div className="app-container">
          {isOffline && <OfflineBanner />}
          {screen === 'app' && <InstallBanner />}
          {screen === 'splash' && (
            <SplashScreen
              onGetStarted={() => setScreen('welcome')}
              onLogin={() => {
                setLoginInitialMode('login')
                setScreen('login')
              }}
            />
          )}
          {screen === 'welcome' && (
            <WelcomeScreen
              onGetStarted={() => {
                setLoginInitialMode('signup')
                setScreen('login')
              }}
              onSignIn={() => {
                setLoginInitialMode('login')
                setScreen('login')
              }}
              onGuest={async () => {
                try {
                  const { data, error: authErr } = await supabase.auth.signInAnonymously({
                    options: { data: { full_name: 'Guest' } }
                  })
                  if (authErr) {
                    setLoginInitialMode('signup')
                    setScreen('login')
                  } else if (data?.user) {
                    handleLoginSuccess(data.user.id, 'Guest', true)
                  }
                } catch {
                  setLoginInitialMode('signup')
                  setScreen('login')
                }
              }}
            />
          )}
          {screen === 'login' && (
            <LoginScreen
              initialMode={loginInitialMode}
              onSuccess={handleLoginSuccess}
              onBack={() => setScreen('welcome')}
            />
          )}
          {screen === 'goal-setup' && (
            <GoalSetupScreen
              userId={currentUserId}
              onBack={() => setScreen('welcome')}
              onComplete={() => {
                setScreen('app')
                setTimeout(() => {
                  window.dispatchEvent(new CustomEvent('dexos:open-dex'))
                }, 500)
              }}
            />
          )}
          {screen === 'showcase' && showcaseAllowed && <Suspense fallback={<LoadingScreen />}><Showcase5Tabs /></Suspense>}
          {screen === 'app' && <MainApp handleSignOut={handleSignOut} currentUserId={currentUserId} />}
          <PaywallOverlay />
        </div>
      </ErrorBoundary>
    </SubscriptionProvider>
  )
}
