import { useEffect, useLayoutEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { recordAnalyticsPage } from '@/lib/analytics';
import { Head } from 'vite-react-ssg';
import { SITE_URL } from '@/config/config';
import { catalogueSeo } from '@/lib/catalogueSeo';

interface PageHeadProps {
  title: string;
  description: string;
  path: string;
  /** A different page's path for rel=canonical (no pagination is appended). */
  canonical?: string | null;
  image?: string;
  noindex?: boolean;
  /** OG type — defaults to "website". Use "article" for case studies / blog-style pages. */
  ogType?: 'website' | 'article';
  children?: React.ReactNode;
}

const useBrowserLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect;

const PageHead = ({ title, description, path, canonical, image, noindex, ogType = 'website', children }: PageHeadProps) => {
  const location = useLocation();
  useBrowserLayoutEffect(() => { recordAnalyticsPage(title); }, [title, location.pathname, location.search]);
  const catalogue = /^(\/listings(?:\/|$)|\/overview\/)/.test(path)
    ? catalogueSeo(path, location.search) : { path, noindex: false };
  const url = `${SITE_URL}${canonical ?? catalogue.path}`;
  const ogImage = image ?? `${SITE_URL}/og-image.jpg`;
  return (
    <Head>
      <title>{title}</title>
      <meta name="description" content={description} />
      <link rel="canonical" href={url} />
      {(noindex || catalogue.noindex || location.pathname.startsWith('/preview/')) && <meta name="robots" content="noindex,follow" />}
      <meta property="og:type" content={ogType} />
      <meta property="og:title" content={title} />
      <meta property="og:description" content={description} />
      <meta property="og:url" content={url} />
      <meta property="og:image" content={ogImage} />
      <meta name="twitter:card" content="summary_large_image" />
      <meta name="twitter:title" content={title} />
      <meta name="twitter:description" content={description} />
      <meta name="twitter:image" content={ogImage} />
      {children}
    </Head>
  );
};

export default PageHead;
