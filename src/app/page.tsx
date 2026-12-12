import { SignInForm } from '@/components/sign-in-form';

export const dynamic = 'force-dynamic';

/** S1 Sign in (US1.1, US1.2). */
export default function SignInPage() {
  return (
    <>
      <h1 className="sr-only">Connect</h1>
      <SignInForm />
    </>
  );
}
