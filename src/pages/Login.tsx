import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { GoogleOAuthProvider } from '@react-oauth/google';
import PageHead from '@/components/PageHead';
import LoginButton from '@/components/LoginButton';
import { useAuth } from '@/context/AuthContext';
import { config } from '@/config/config';

const Login = () => {
  const { isAuthenticated } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    if (isAuthenticated) {
      navigate('/');
    }
  }, [isAuthenticated, navigate]);

  return (
    <GoogleOAuthProvider clientId={config.googleClientId}>
      <main className="min-h-screen flex items-center justify-center bg-wareongo-ivory px-4">
        <PageHead title="Login | WareOnGo" description="Sign in to WareOnGo." path="/login" noindex />
        <div className="bg-ui-surface shadow-none rounded-xl p-8 max-w-sm w-full text-center" data-analytics-section="login">
          <h1 className="ui-page-title text-wareongo-blue mb-2">Login</h1>
          <p className="text-sm text-wareongo-slate mb-6">
            Sign in to your WareOnGo account.
          </p>
          <div className="flex justify-center">
            <LoginButton />
          </div>
        </div>
      </main>
    </GoogleOAuthProvider>
  );
};

export default Login;
