import InlineText from '@/components/InlineText';
import { plainInlineText } from '@/lib/inline-format';
import { Link, useParams } from 'react-router-dom';
import PageHead from '@/components/PageHead';
import Breadcrumbs from '@/components/Breadcrumbs';
import Navbar from '@/components/Navbar';
import Footer from '@/components/Footer';
import FAQAccordion from '@/components/FAQAccordion';
import { ContentBlock } from '@/components/ContentBlock';
import { getServiceBySlug, type ServicePage } from '@/data/servicePages';
import { SERVICE_PAGES, servicePath } from '@/data/serviceCatalog';
import { SERVICE_GROUPS } from '@/data/serviceCatalog';
import { servicesNavigationReady } from '@/data/serviceNavigation.generated';
import { blogSummaries } from '@/data/blogSummaries';
import BlogCard from '@/components/blog/BlogCard';
import BlogContents from '@/components/blog/BlogContents';
import BlogEnquiry from '@/components/blog/BlogEnquiry';
import BlogShare from '@/components/blog/BlogShare';
import { blogDate, blogHeadings, blogWordCount } from '@/lib/blogPresentation';
import { SITE_URL, ORG_ID } from '@/config/config';
import NotFound from './NotFound';
import '@/styles/blog.css';

const jsonLd = (value: unknown) => JSON.stringify(value).replace(/</g, '\\u003c');

export default function ServiceDetail({ content }: { content?: ServicePage } = {}) {
  const { slug } = useParams<{ slug: string }>();
  const page = content ?? (slug ? getServiceBySlug(slug) : undefined);
  if (!page) return <NotFound />;
  const path = servicePath(page.slug);
  const image = page.thumbnail?.url ?? page.blocks.flatMap(b => b.kind === 'images' ? b.images : [])[0]?.url;
  const author = page.author?.replace(/^\s*by\s+/i, '').trim() || 'WareOnGo';
  const date = blogDate(page.dateModified ?? '');
  const headings = blogHeadings(page.blocks);
  const headingIds = new Map(headings.map(heading => [heading.index, heading.id]));
  const group = SERVICE_GROUPS.find(group => (group.slugs as readonly string[]).includes(page.slug));
  const related = blogSummaries.filter(blog => page.related?.includes(blog.slug));
  const openingImages = !page.thumbnail && page.blocks[0]?.kind === 'images' && page.blocks[0].images.length ? page.blocks[0] : undefined;
  const serviceLd = {
    '@context': 'https://schema.org', '@type': 'Service',
    '@id': `${SITE_URL}${path}#service`,
    name: page.title, serviceType: SERVICE_PAGES[page.slug], description: page.description,
    url: `${SITE_URL}${path}`, provider: { '@id': ORG_ID },
    areaServed: { '@type': 'Country', name: 'India' },
    ...(image ? { image } : {}),
  };
  const webPageLd = {
    '@context': 'https://schema.org', '@type': 'WebPage',
    '@id': `${SITE_URL}${path}#webpage`, url: `${SITE_URL}${path}`,
    name: page.title, description: page.description,
    mainEntity: { '@id': serviceLd['@id'] },
    ...(page.datePublished ? { datePublished: page.datePublished } : {}),
    ...(page.dateModified ? { dateModified: page.dateModified } : {}),
    author: page.author ? { '@type': 'Person', name: author } : { '@id': ORG_ID },
    ...(page.keywords.length ? { keywords: page.keywords.join(', ') } : {}),
  };
  const faqLd = {
    '@context': 'https://schema.org', '@type': 'FAQPage',
    mainEntity: page.faqs.map(({ q, a }) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: plainInlineText(a) } })),
  };
  return <div className="blog-page blog-page--article min-h-screen flex flex-col">
    <PageHead title={page.seoTitle} description={page.description} path={path} image={image}>
      <script type="application/ld+json">{jsonLd(serviceLd)}</script>
      <script type="application/ld+json">{jsonLd(webPageLd)}</script>
      {page.faqs.length > 0 && <script type="application/ld+json">{jsonLd(faqLd)}</script>}
    </PageHead>
    <Navbar />
    <main className="flex-grow" aria-labelledby="service-title">
      <div className="section-container page-content blog-shell">
        <Breadcrumbs items={[{ label: 'Home', path: '/' }, ...(servicesNavigationReady ? [{ label: 'Services', path: '/services' }] : []), { label: page.title }]} />
        <article>
          <header className="blog-article__header" data-analytics-section="hero">
            <span className="blog-tag">{group?.label ?? 'Services'}</span>
            <h1 id="service-title" className="ui-page-title" tabIndex={-1}>{page.title}</h1>
            <p className="blog-article__description">{page.description}</p>
            <div className="blog-article__meta blog-tag">
              <span>By {author}</span>
              {date && <span>Updated <time dateTime={page.dateModified}>{date}</time></span>}
              <span>{Math.max(1, Math.ceil(blogWordCount(page) / 200))} min read</span>
            </div>
          </header>
          {page.thumbnail && <figure className="blog-article__cover">
            <img src={page.thumbnail.url} alt={page.thumbnail.alt} width={page.thumbnail.width} height={page.thumbnail.height}
              decoding="async" onError={event => { event.currentTarget.closest('figure')?.setAttribute('hidden', ''); }} />
          </figure>}
          {openingImages && <div className="blog-article__cover"><ContentBlock block={openingImages} /></div>}
          <div className="blog-article__layout">
            <div className="blog-article__share"><BlogShare key={path} url={`${SITE_URL}${path}`} title={page.title} /></div>
            <aside className="blog-article__sidebar">
              <BlogContents key={page.slug} headings={headings} hasFaq={page.faqs.length > 0} />
              <BlogEnquiry placement="service_sidebar" compact />
            </aside>
            <div className="blog-article__body" data-analytics-section="article_body">
              <div id="blog-summary" className="ui-panel blog-summary mb-8" data-analytics-section="summary" tabIndex={-1}>
                <p className="ui-label">In Short</p><p><InlineText text={page.summary} /></p>
              </div>
              {page.blocks.map((block, i) => i === 0 && openingImages ? null : <ContentBlock key={i} block={block} headingId={headingIds.get(i)} />)}
              {page.faqs.length > 0 && <section aria-labelledby="blog-faq" data-analytics-section="faq" className="blog-section">
                <h2 id="blog-faq" className="ui-section-title mb-6" tabIndex={-1}>Frequently Asked Questions</h2>
                <FAQAccordion items={page.faqs} />
              </section>}
              <div className="blog-article__end">
                <p>Written by {author}</p><a href="#service-title" className="underline underline-offset-4">Back to top</a>
              </div>
            </div>
          </div>
        </article>
        {related.length > 0 && <section aria-label="Related blogs" className="blog-section" data-analytics-section="related_blogs">
          <h2 className="ui-section-title mb-6">Related Guides</h2>
          <ul className="blog-grid">{related.map(blog => <li key={blog.slug}><BlogCard blog={blog} /></li>)}</ul>
        </section>}
        <div className="blog-section" data-analytics-section="request_cta"><BlogEnquiry placement="service_footer" /></div>
      </div>
    </main>
    <Footer />
    <div className="blog-mobile-enquiry" aria-label="Discuss your requirement">
      <span>Find the right solution for your business</span>
      <Link to="/request-warehouse" className="ui-button" data-analytics-placement="service_mobile">Talk to us</Link>
    </div>
  </div>;
}
