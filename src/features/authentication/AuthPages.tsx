import React from 'react';
import { Link } from 'react-router-dom';
import { AuthLayout } from './components/AuthLayout';
import { LoginForm } from './components/LoginForm';
import { SignUpForm } from './components/SignUpForm';
import { Button } from '@/src/components/ui/Button';
import { cn } from '@/src/utils/cn';

function AuthModeTabs({ mode }: { mode: 'login' | 'signup' }) {
  return (
    <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-slate-100 mb-6" role="tablist">
      <Link
        to="/auth/login"
        role="tab"
        aria-selected={mode === 'login'}
        className={cn(
          'py-2 text-center text-xs font-medium rounded-md transition-colors',
          mode === 'login' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500 hover:text-slate-800'
        )}
      >
        Log In
      </Link>
      <Link
        to="/auth/register"
        role="tab"
        aria-selected={mode === 'signup'}
        className={cn(
          'py-2 text-center text-xs font-medium rounded-md transition-colors',
          mode === 'signup' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500 hover:text-slate-800'
        )}
      >
        Sign Up
      </Link>
    </div>
  );
}

export function LoginPage() {
  return (
    <AuthLayout
      title="Welcome back"
      subtitle="Sign in to PassageIQ to upload, search, and chat with your documents."
      footer={
        <p className="text-xs text-[#74748C]">
          New to PassageIQ?{' '}
          <Link to="/auth/register" className="font-medium text-[#6538E8] hover:text-[#4938C8]">
            Create your workspace
          </Link>
        </p>
      }
    >
      <AuthModeTabs mode="login" />
      <LoginForm />
    </AuthLayout>
  );
}

export function RegisterPage() {
  return (
    <AuthLayout
      title="Create your workspace"
      subtitle="Start querying your PDFs, DOCX files, and notes with verified page-level citations."
      footer={
        <p className="text-xs text-slate-600">
          Already have an account?{' '}
          <Link to="/auth/login" className="font-medium text-indigo-600 hover:text-indigo-800">
            Log in
          </Link>
        </p>
      }
    >
      <AuthModeTabs mode="signup" />
      <SignUpForm />
    </AuthLayout>
  );
}

export function ForgotPasswordPage() {
  return (
    <AuthLayout
      title="Google account sign-in"
      subtitle="Authentication is managed securely by your Google account."
      footer={
        <Link to="/auth/login" className="text-xs font-medium text-indigo-600 hover:text-indigo-800">
          Back to log in
        </Link>
      }
    >
      <div className="space-y-4">
        <p className="text-xs text-slate-600 leading-relaxed">
          To recover access or reset your password, update your Google account credentials and return to PassageIQ.
        </p>
        <Link to="/auth/login">
          <Button size="lg" className="w-full rounded-lg">
            Return to sign in
          </Button>
        </Link>
      </div>
    </AuthLayout>
  );
}

export function ResetPasswordPage() {
  return <ForgotPasswordPage />;
}

export function VerifyEmailPage() {
  return <ForgotPasswordPage />;
}
