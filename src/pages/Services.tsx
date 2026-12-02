import { Link } from 'react-router-dom';
import Navbar from '@/components/Navbar';
import Footer from '@/components/Footer';
import PageHead from '@/components/PageHead';
import Breadcrumbs from '@/components/Breadcrumbs';
import { SERVICE_GROUPS, servicePath } from '@/data/serviceCatalog';
import { getServiceBySlug } from '@/data/servicePages';
import { servicesNavigationReady } from '@/data/serviceNavigation.generated';
import NotFound from './NotFound';

export default function Services() {
  if (!servicesNavigationReady) return <NotFound />;
  return <div className="min-h-screen flex flex-col bg-ui-paper">
    <PageHead title="Our Services | WareOnGo" description="Explore WareOnGo’s warehouse and industrial property services for businesses, industries and owners." path="/services" />
    <Navbar />
    <main className="flex-grow" aria-labelledby="services-title">
      <div className="section-container page-content">
        <Breadcrumbs items={[{ label: 'Home', path: '/' }, { label: 'Services' }]} />
        <header className="my-8 sm:my-12 max-w-3xl">
          <h1 id="services-title" className="ui-page-title mb-4">Our Services</h1>
          <p className="ui-prose">Whether you need space or have space to fill, start here.</p>
        </header>
        {SERVICE_GROUPS.map(group => <section key={group.key} aria-labelledby={group.key} className="mb-12 sm:mb-16">
          <h2 id={group.key} className="ui-section-title mb-6">{group.label}</h2>
          <ul className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {group.slugs.map(getServiceBySlug).filter(Boolean).sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0)).map(page => <li key={page.slug} className="min-w-0">
              <Link to={servicePath(page.slug)} className="ui-card ui-card--action block h-full overflow-hidden">
                {page.thumbnail && <img src={page.thumbnail.url} alt={page.thumbnail.alt} width={page.thumbnail.width} height={page.thumbnail.height} loading="lazy" decoding="async" className="aspect-[4/3] w-full object-cover" />}
                <div className="p-6"><h3 className="ui-card-title mb-3">{page.title}</h3><p className="ui-prose">{page.description}</p></div>
              </Link>
            </li>)}
          </ul>
        </section>)}
      </div>
    </main>
    <Footer />
  </div>;
}
