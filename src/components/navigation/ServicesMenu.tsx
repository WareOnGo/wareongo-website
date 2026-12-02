import { useId } from 'react';
import { ShieldCheck } from 'lucide-react';
import { SERVICE_GROUPS, SERVICE_PAGES, servicePath } from '@/data/serviceCatalog';
import { HeaderLink, type NavigateFromHeader } from './NavigationLinks';

export default function ServicesMenu({ onNavigate, onContact, mobile = false }: {
  onNavigate: NavigateFromHeader;
  onContact: () => void;
  mobile?: boolean;
}) {
  const id = useId();
  return <div className={`wog-nav-services${mobile ? ' wog-nav-services--mobile' : ' wog-nav-mega'}`}>
    <div className="wog-nav-mega-heading">
      <div><h2>Our Services</h2><p>Whether you need space or have space to fill, start here.</p></div>
      <HeaderLink label="View all services" href="/services" className="wog-nav-text-action" onNavigate={onNavigate} />
    </div>
    <div className="wog-nav-services-grid">
      {SERVICE_GROUPS.map(group => <section key={group.key} aria-labelledby={`${id}-${group.key}`}>
        <h3 id={`${id}-${group.key}`} className="wog-nav-column-title">{group.label}</h3>
        <ul className="wog-nav-places">
          {group.slugs.map(slug => <li key={slug}>
            <HeaderLink label={SERVICE_PAGES[slug]} href={servicePath(slug)} className="wog-nav-place" onNavigate={onNavigate} />
          </li>)}
        </ul>
      </section>)}
    </div>
    <div className="wog-nav-services-help">
      <span className="ui-icon"><ShieldCheck aria-hidden="true" /></span>
      <div><p className="wog-nav-services-help-title">Not Sure Where You Fit?</p>
        <p>Share your requirement and we’ll work out the rest.</p></div>
      <button type="button" className="ui-button ui-button--secondary ui-button--compact" onClick={onContact}>Talk to us</button>
    </div>
  </div>;
}
