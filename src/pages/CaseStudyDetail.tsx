import { trackEvent } from '@/lib/analytics';
import React, { useEffect, useState } from 'react';
import { Link, Navigate, useParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, BookOpen, LayoutGrid } from 'lucide-react';
import PageHead from '@/components/PageHead';
import Breadcrumbs from '@/components/Breadcrumbs';
import Navbar from '@/components/Navbar';
import Footer from '@/components/Footer';
import FAQAccordion from '@/components/FAQAccordion';
import StoryView from '@/components/CaseStudyStoryView';
import { caseStudies, getCaseStudyIndex, type Bullet, type CaseStudy } from '@/data/caseStudies';
import { SITE_URL, ORG_ID, WEBSITE_ID } from '@/config/config';

// Plain-text length of the story (summary + sections + FAQs) for the Article wordCount.
const countWords = (cs: CaseStudy): number => {
  const texts: string[] = [cs.story.title, cs.story.summary];
  for (const sec of cs.story.sections) {
    if (sec.heading) texts.push(sec.heading);
    if (sec.prose) texts.push(...sec.prose);
    if (sec.proseAfter) texts.push(...sec.proseAfter);
    if (sec.bullets) texts.push(...sec.bullets);
    if (sec.steps) texts.push(...sec.steps.flatMap((s) => [s.title, s.text]));
    if (sec.table) {
      if (sec.table.headers) texts.push(...sec.table.headers);
      texts.push(...sec.table.rows.flatMap((r) => [r.label, r.value]));
    }
  }
  for (const f of cs.story.faqs) texts.push(f.q, f.a);
  return texts.join(' ').split(/\s+/).filter(Boolean).length;
};

const BulletList: React.FC<{ items: Bullet[] }> = ({ items }) => (
  <ul className="divide-y divide-wareongo-blue/10">
    {items.map((b, i) => (
      <li
        key={i}
        className="flex items-start gap-2.5 py-2 text-sm leading-relaxed text-wareongo-slate"
      >
        <span className="mt-[7px] h-1.5 w-1.5 flex-shrink-0 rounded-full bg-wareongo-blue/30" />
        <span>
          {b.strong && <strong className="font-medium text-wareongo-charcoal">{b.strong}</strong>}
          {b.text}
        </span>
      </li>
    ))}
  </ul>
);

const CaseStudyDetail: React.FC = () => {
  const { slug } = useParams<{ slug: string }>();
  const [view, setView] = useState<'card' | 'story'>('story');

  const idx = slug ? getCaseStudyIndex(slug) : -1;

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [slug]);

  if (idx === -1) {
    return <Navigate to="/casestudies" replace />;
  }

  const cs = caseStudies[idx];
  const c = cs.card;
  const prev = idx > 0 ? caseStudies[idx - 1] : null;
  const next = idx < caseStudies.length - 1 ? caseStudies[idx + 1] : null;

  const csTitle = cs.seoTitle;
  const csDescription = cs.metaDescription;
  const csPath = `/casestudies/${cs.slug}`;
  const articleLd = {
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline: cs.story.title,
    description: csDescription,
    url: `${SITE_URL}${csPath}`,
    mainEntityOfPage: `${SITE_URL}${csPath}`,
    datePublished: cs.published,
    dateModified: cs.updated ?? cs.published,
    articleSection: 'Warehouse Case Studies',
    wordCount: countWords(cs),
    image: `${SITE_URL}/og-image.jpg`,
    keywords: cs.story.tags.join(', '),
    // GEO marking: points answer engines at the "In short" direct-answer block.
    speakable: {
      '@type': 'SpeakableSpecification',
      cssSelector: ['#case-study-summary'],
    },
    isPartOf: { '@id': WEBSITE_ID },
    author: { '@id': ORG_ID },
    publisher: { '@id': ORG_ID },
    inLanguage: 'en',
    isAccessibleForFree: true,
  };

  // Answers stay in the DOM when the accordion is collapsed (see FAQAccordion),
  // so the SSG'd HTML always matches this FAQPage JSON-LD.
  const faqLd = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: cs.story.faqs.map(({ q, a }) => ({
      '@type': 'Question',
      name: q,
      acceptedAnswer: { '@type': 'Answer', text: a },
    })),
  };

  return (
    <div className="min-h-screen flex flex-col bg-wareongo-ivory">
      <PageHead
        title={csTitle}
        description={csDescription}
        path={csPath}
        ogType="article"
      >
        <script type="application/ld+json">{JSON.stringify(articleLd)}</script>
        <script type="application/ld+json">{JSON.stringify(faqLd)}</script>
      </PageHead>
      <Navbar />

      <main className="page-content flex-1 pb-16">
        <div className="container mx-auto max-w-6xl">
          {/* Breadcrumb */}
          <Breadcrumbs className="mb-6" items={[
            { label: 'Home', path: '/' },
            { label: 'Case Studies', path: '/casestudies' },
            { label: c.tabLabel, path: csPath },
          ]} />

          {/* View Toggle */}
          <div className="flex flex-col items-center gap-4 mb-6">
            <div className="inline-flex border border-ui-outline rounded-xl overflow-hidden bg-transparent w-fit">
              <button
                onClick={() => { if (view !== 'story') trackEvent('content_view_change', { content_type: 'case_study', content_id: csPath, view_mode: 'story' }); setView('story'); }}
                className={`inline-flex items-center gap-1.5 px-5 py-2.5 text-sm font-semibold transition-colors ${
                  view === 'story'
                    ? 'bg-wareongo-blue text-wareongo-ivory'
                    : 'text-wareongo-slate hover:bg-ui-tint hover:text-wareongo-blue'
                }`}
              >
                <BookOpen className="w-3.5 h-3.5" /> Full Story
              </button>
              <button
                onClick={() => { if (view !== 'card') trackEvent('content_view_change', { content_type: 'case_study', content_id: csPath, view_mode: 'card' }); setView('card'); }}
                className={`inline-flex items-center gap-1.5 px-5 py-2.5 text-sm font-semibold transition-colors ${
                  view === 'card'
                    ? 'bg-wareongo-blue text-wareongo-ivory'
                    : 'text-wareongo-slate hover:bg-ui-tint hover:text-wareongo-blue'
                }`}
              >
                <LayoutGrid className="w-3.5 h-3.5" /> Deal Card
              </button>
            </div>
          </div>

          {/* Tab nav across the 5 case studies */}
          <div className="flex flex-wrap justify-center gap-2 mb-8">
            {caseStudies.map((other, i) => (
              <Link
                key={other.slug}
                to={`/casestudies/${other.slug}`}
                className={`text-xs font-medium px-4 py-2 rounded-full border transition-colors ${
                  i === idx
                    ? 'bg-wareongo-blue text-ui-surface border-ui-outline'
                    : 'bg-transparent text-wareongo-slate border-ui-line hover:border-ui-outline/60 hover:text-wareongo-blue'
                }`}
              >
                {other.card.tabLabel}
              </Link>
            ))}
          </div>

          {/* Story view */}
          {view === 'story' && <StoryView story={cs.story} />}

          {/* Card view */}
          {view === 'card' && (
            <>
              {/* Header (navy) */}
              <div className="border border-ui-outline rounded-t-2xl bg-wareongo-blue overflow-hidden" data-analytics-section="hero">
                <div className="px-6 sm:px-9 pt-7 sm:pt-9 pb-6">
                  <span className="inline-block text-xs sm:text-xs font-medium tracking-[0.18em] uppercase text-ui-line mb-3">
                    {c.badge}
                  </span>
                  <h1 className="ui-page-title text-ui-surface mb-2">
                    {c.title}
                  </h1>
                  <p className="text-sm text-ui-line leading-relaxed max-w-3xl">{c.sub}</p>
                </div>

                {/* Metrics strip */}
                <div className="grid grid-cols-2 md:grid-cols-4 border-t border-white/10">
                  {c.metrics.map((m, i) => (
                    <div
                      key={i}
                      className={`text-center px-5 py-4 ${
                        i < 3 ? 'border-r border-white/10' : ''
                      } ${i >= 2 ? 'border-t border-white/10 md:border-t-0' : ''}`}
                    >
                      <div className="text-xl sm:text-2xl font-bold text-wareongo-ivory leading-none mb-1">
                        {m.n}
                      </div>
                      <div className="text-xs text-ui-line leading-snug">{m.l}</div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Body — 4 columns */}
              <div data-analytics-section="deal_card" className="border border-ui-outline border-t-0 rounded-b-2xl bg-transparent grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4">
                {[
                  { label: 'The Brief', content: <BulletList items={c.brief} /> },
                  { label: 'The Challenge', content: <BulletList items={c.challenge} /> },
                  { label: 'What WareOnGo Did', content: <BulletList items={c.did} /> },
                  {
                    label: 'Outcomes',
                    content: (
                      <div className="space-y-2">
                        {c.outcomes.map((o, i) => (
                          <div
                            key={i}
                            className="border border-ui-outline rounded-xl px-3 py-2"
                          >
                            <div className="text-base font-bold text-wareongo-blue leading-tight mb-0.5">
                              {o.n}
                            </div>
                            <div className="text-xs text-wareongo-slate leading-snug">{o.l}</div>
                          </div>
                        ))}
                      </div>
                    ),
                  },
                ].map((col, i) => (
                  <div
                    key={col.label}
                    className={`px-5 sm:px-6 py-6 ${
                      i < 3 ? 'xl:border-r xl:border-ui-outline' : ''
                    } ${i === 0 ? 'md:border-r md:border-ui-outline' : ''} ${
                      i === 2 ? 'md:border-r md:border-ui-outline' : ''
                    }`}
                  >
                    <span className="text-xs font-semibold tracking-[0.18em] uppercase text-wareongo-charcoal block mb-4">
                      {col.label}
                    </span>
                    {col.content}
                  </div>
                ))}
              </div>

              {/* Footer attribution bar */}
              <div className="border border-ui-outline border-t-0 rounded-b-2xl px-6 sm:px-9 py-3.5 mt-[-1px] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 flex-wrap bg-wareongo-blue/[0.03]">
                <span className="text-[12px] text-wareongo-slate">{c.attribution}</span>
                <span className="text-[12px] font-semibold text-wareongo-blue border border-ui-outline px-3 py-1 rounded-full whitespace-nowrap">
                  {c.follow}
                </span>
              </div>
            </>
          )}

          {/* FAQs — rendered in both views so the FAQPage JSON-LD always matches
              the page, and kept in the DOM when collapsed. */}
          <section aria-labelledby="case-study-faq" data-analytics-section="faq" className="mt-12">
            <h2
              id="case-study-faq"
              className="ui-section-title text-wareongo-blue mb-4"
            >
              FAQs
            </h2>
            <FAQAccordion items={cs.story.faqs.map(({ q, a }) => ({ q, a }))} />
          </section>

          {/* Prev / Next navigation */}
          <div className="mt-12 grid grid-cols-1 sm:grid-cols-2 gap-3" data-analytics-section="case_study_nav">
            {prev ? (
              <Link
                to={`/casestudies/${prev.slug}`}
                className="ui-card ui-card--action group block p-5"
              >
                <div className="flex items-center gap-1.5 ui-eyebrow text-wareongo-slate mb-1.5">
                  <ArrowLeft className="w-3 h-3" /> Previous
                </div>
                <div className="text-sm font-semibold text-wareongo-blue leading-snug">
                  {prev.card.tabLabel}
                </div>
                <div className="text-[12px] text-wareongo-slate mt-1 line-clamp-2">
                  {prev.previewTitle}
                </div>
              </Link>
            ) : (
              <div />
            )}
            {next ? (
              <Link
                to={`/casestudies/${next.slug}`}
                className="ui-card ui-card--action group block p-5 sm:text-right"
              >
                <div className="flex items-center sm:justify-end gap-1.5 ui-eyebrow text-wareongo-slate mb-1.5">
                  Next <ArrowRight className="w-3 h-3" />
                </div>
                <div className="text-sm font-semibold text-wareongo-blue leading-snug">
                  {next.card.tabLabel}
                </div>
                <div className="text-[12px] text-wareongo-slate mt-1 line-clamp-2">
                  {next.previewTitle}
                </div>
              </Link>
            ) : (
              <div />
            )}
          </div>

          {/* Internal links — city listings, related blogs, adjacent case studies */}
          <section aria-label="Related links" data-analytics-section="related_links" className="mt-8">
            <h2 className="ui-section-title text-wareongo-charcoal mb-3">Internal Links</h2>
            <ul className="space-y-2">
              {cs.story.internalLinks.map((l) => (
                <li key={l.to + l.label}>
                  <Link
                    to={l.to}
                    className="inline-flex items-center gap-1.5 text-sm font-medium text-wareongo-blue underline underline-offset-2"
                  >
                    {l.label}
                    <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        </div>

        {/* Bottom CTA */}
        <div className="container mx-auto max-w-6xl mt-16" data-analytics-section="request_cta">
          <div className="border border-ui-outline rounded-xl bg-wareongo-blue px-6 sm:px-10 py-10 sm:py-14 text-center">
            <h2 className="ui-section-title text-ui-surface mb-3">
              The Hard Ones Are<br />
              <span className="italic font-normal text-ui-line">Our Speciality.</span>
            </h2>
            <p className="text-sm sm:text-base text-ui-line leading-relaxed mb-7 max-w-xl mx-auto">
              {cs.story.cta.text}
            </p>
            <div className="flex flex-wrap justify-center gap-3">
              {cs.story.cta.links.map((l, i) => (
                <Link
                  key={l.to}
                  to={l.to}
                  className={`inline-flex items-center gap-2 px-7 py-3 rounded-xl text-sm font-semibold transition-colors border ${
                    i === 0
                      ? 'bg-wareongo-ivory text-wareongo-blue hover:bg-ui-surface border-wareongo-ivory'
                      : 'text-wareongo-ivory border-wareongo-ivory/40 hover:bg-white/10'
                  }`}
                >
                  {l.label} →
                </Link>
              ))}
            </div>
            <div className="flex flex-wrap justify-center gap-5 mt-6">
              {['No broker spam', '100% legal checks', '₹2 to 4/sqft savings', 'Hard markets covered'].map(t => (
                <span key={t} className="text-xs text-ui-line flex items-center gap-1.5">
                  <span className="text-wareongo-ivory text-xs">✓</span> {t}
                </span>
              ))}
            </div>
          </div>
        </div>
      </main>

      <Footer />
    </div>
  );
};

export default CaseStudyDetail;
