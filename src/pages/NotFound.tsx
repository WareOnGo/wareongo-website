import { trackEvent } from '@/lib/analytics';

import React, { useEffect } from 'react';
import PageHead from '@/components/PageHead';
import Navbar from '@/components/Navbar';
import Footer from '@/components/Footer';
import { Button } from '@/components/ui/button';
import { useNavigate } from 'react-router-dom';

const NotFound = () => {
  const navigate = useNavigate();

  useEffect(() => {
    trackEvent('content_load_error', { error_code: 'not_found' });
    window.scrollTo(0, 0);
  }, []);

  return (
    <div className="min-h-screen flex flex-col">
      <PageHead title="Page Not Found | WareOnGo" description="The page you're looking for doesn't exist." path="/404" noindex />
      <Navbar />
      <div className="flex-grow flex flex-col items-center justify-center text-center px-4 py-12" data-analytics-section="not_found">
        <h1 className="ui-page-title text-wareongo-blue mb-4">404</h1>
        <p className="text-xl mb-8">Page not found</p>
        <Button onClick={() => navigate('/')} className="btn-primary">
          Back to Home
        </Button>
      </div>
      <Footer />
    </div>
  );
};

export default NotFound;
