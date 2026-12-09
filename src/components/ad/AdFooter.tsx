import { Link } from 'react-router-dom';
import { Mail, Phone } from 'lucide-react';
import { trackEvent } from '@/lib/analytics';
import './AdFooter.css';

const LINKS = [
  { label: 'Privacy Policy', href: '/privacy-policy' },
  { label: 'Terms of Service', href: '/terms-of-service' },
  { label: 'Login', href: '/login' },
];

/** Compact footer shared by city and micromarket ad pages. */
export default function AdFooter() {
  return (
    <footer className="ad-footer" data-analytics-section="footer">
      <div className="ad-footer__inner">
        <div className="ad-footer__brand">
          <p className="ad-footer__name">WareOnGo</p>
        </div>
        <section className="ad-footer__contact" aria-labelledby="ad-footer-contact">
          <h2 id="ad-footer-contact">Contact Us</h2>
          <ul>
            <li><a href="tel:+917400184225" onClick={() => trackEvent('contact_click', { contact_method: 'phone', contact_target: 'sales_phone', placement: 'footer' })}><Phone size={18} aria-hidden="true" />(+91) 74001-84225</a></li>
            <li><a href="mailto:sales@wareongo.com" onClick={() => trackEvent('contact_click', { contact_method: 'email', contact_target: 'sales_email', placement: 'footer' })}><Mail size={18} aria-hidden="true" />sales@wareongo.com</a></li>
          </ul>
        </section>
        <nav aria-label="Footer">
          <ul className="ad-footer__links">
            {LINKS.map(({ label, href }) => (
              <li key={href}>
                <Link to={href} onClick={() => trackEvent('nav_click', { label, destination: href, position: 'footer' })}>
                  {label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <p className="ad-footer__copyright">
          <span>© {new Date().getFullYear()} Neuroware Technologies Private Limited.</span>{' '}
          <span>All rights reserved.</span>
        </p>
      </div>
    </footer>
  );
}
