import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Toaster } from 'sonner';
import { Loader2 } from 'lucide-react';
import { AuthProvider, useAuth } from '@/src/services/auth/AuthContext';
import { ErrorBoundary } from '@/src/components/shared/ErrorBoundary';
import { ChatLayout } from '@/src/components/layout/ChatLayout';
import {
  ForgotPasswordPage,
  LoginPage,
  RegisterPage,
  ResetPasswordPage,
  VerifyEmailPage,
} from '@/src/features/authentication/AuthPages';
import { DashboardPage } from '@/src/features/dashboard/DashboardPage';
import { DocumentsPage } from '@/src/features/documents/DocumentsPage';
import { ProcessingDetailsPage } from '@/src/features/processing/ProcessingDetailsPage';
import { JobsPage } from '@/src/features/processing/JobsPage';
import { AssistantPage } from '@/src/features/assistant/AssistantPage';
import { DocumentViewerPage } from '@/src/features/document-viewer/DocumentViewerPage';
import { ComparisonPage } from '@/src/features/comparison/ComparisonPage';
import { SummariesPage } from '@/src/features/summaries/SummariesPage';
import { CollectionsPage } from '@/src/features/collections/CollectionsPage';
import { AnalyticsPage } from '@/src/features/analytics/AnalyticsPage';
import { SettingsPage } from '@/src/features/settings/SettingsPage';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 20_000,
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

function AuthSplash() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-[#f6f8fc]">
      <div className="flex flex-col items-center gap-3 text-slate-600">
        <Loader2 className="h-6 w-6 animate-spin text-indigo-600" />
        <p className="text-xs font-medium">Loading workspace...</p>
      </div>
    </div>
  );
}

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { isAuthenticated, authReady } = useAuth();
  if (!authReady) return <AuthSplash />;
  if (!isAuthenticated) {
    return <Navigate to="/auth/login" replace />;
  }
  return <>{children}</>;
}

function PublicOnlyRoute({ children }: { children: React.ReactNode }) {
  const { isAuthenticated, authReady } = useAuth();
  if (!authReady) return <AuthSplash />;
  if (isAuthenticated) {
    return <Navigate to="/" replace />;
  }
  return <>{children}</>;
}

function AppRoutes() {
  return (
    <Routes>
      {/* Authentication routes */}
      <Route
        path="/auth/login"
        element={
          <PublicOnlyRoute>
            <LoginPage />
          </PublicOnlyRoute>
        }
      />
      <Route
        path="/auth/register"
        element={
          <PublicOnlyRoute>
            <RegisterPage />
          </PublicOnlyRoute>
        }
      />
      <Route path="/auth/forgot-password" element={<ForgotPasswordPage />} />
      <Route path="/auth/reset-password" element={<ResetPasswordPage />} />
      <Route path="/auth/verify-email" element={<VerifyEmailPage />} />

      {/* Chat-first workspace wrapped in compact ChatLayout + NavigationDrawer */}
      <Route
        element={
          <ProtectedRoute>
            <ChatLayout />
          </ProtectedRoute>
        }
      >
        <Route path="/" element={<AssistantPage />} />
        <Route path="/assistant" element={<Navigate to="/" replace />} />
        <Route path="/overview" element={<DashboardPage />} />
        <Route path="/documents" element={<DocumentsPage />} />
        <Route path="/documents/:documentId/processing" element={<ProcessingDetailsPage />} />
        <Route path="/documents/:documentId/viewer" element={<DocumentViewerPage />} />
        <Route path="/collections" element={<CollectionsPage />} />
        <Route path="/comparison" element={<ComparisonPage />} />
        <Route path="/summaries" element={<SummariesPage />} />
        <Route path="/analytics" element={<AnalyticsPage />} />
        <Route path="/jobs" element={<JobsPage />} />
        <Route path="/settings" element={<SettingsPage />} />
      </Route>

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <BrowserRouter>
            <AppRoutes />
          </BrowserRouter>
          <Toaster position="bottom-right" richColors closeButton />
        </AuthProvider>
      </QueryClientProvider>
    </ErrorBoundary>
  );
}
