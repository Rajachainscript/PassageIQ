import React from 'react';
import { LoginForm } from './LoginForm';

export function SignUpForm() {
  return (
    <div className="space-y-3">
      <p className="text-xs text-[#74748C] leading-relaxed text-center">
        PassageIQ provisions a private workspace automatically on your first Google sign-in.
      </p>
      <LoginForm />
    </div>
  );
}
