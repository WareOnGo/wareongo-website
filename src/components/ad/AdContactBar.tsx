import { useEffect, useState } from 'react';
import { MessageCircle, Phone } from 'lucide-react';
import { trackEvent, type AnalyticsParams } from '@/lib/analytics';
import './AdContactBar.css';

// Marketing confirmed the current Contact Us number for campaign calls.
export const AD_CALL_NUMBER = '+917400184225';
export const AD_WHATSAPP_NUMBER = '919180327074';

export default function AdContactBar({ message, analytics }: { message: string; analytics: AnalyticsParams }) {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const mobile = window.matchMedia('(max-width: 767px)');
    let frame = 0;
    const update = () => {
      frame = 0;
      const height = window.innerHeight;
      const footer = document.querySelector('.ad-footer')?.getBoundingClientRect();
      const editing = document.activeElement?.matches('input, textarea, select');
      // Leave form submission and footer navigation unobstructed at every scroll position.
      const submitCovered = [...document.querySelectorAll('.bangalore-landing button[type="submit"]')]
        .some(button => { const rect = button.getBoundingClientRect(); return rect.height > 0 && rect.bottom > height - 100 && rect.top < height; });
      setVisible(mobile.matches && window.scrollY >= height && !editing && !submitCovered && !(footer && footer.top < height));
    };
    const schedule = () => { if (!frame) frame = window.requestAnimationFrame(update); };
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule);
    document.addEventListener('focusin', schedule);
    document.addEventListener('focusout', schedule);
    mobile.addEventListener('change', schedule);
    const observer = new ResizeObserver(schedule);
    const main = document.querySelector('.bangalore-landing__main');
    if (main) observer.observe(main);
    update();
    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
      document.removeEventListener('focusin', schedule);
      document.removeEventListener('focusout', schedule);
      mobile.removeEventListener('change', schedule);
      observer.disconnect();
    };
  }, []);

  if (!visible) return null;
  return <nav className="ad-contact-bar" aria-label="Contact WareOnGo">
    <a className="ad-contact-bar__call" href={`tel:${AD_CALL_NUMBER}`} onClick={() => trackEvent('contact_click', {
      ...analytics, placement: 'ad_sticky_call', contact_method: 'phone', contact_target: 'sales_phone',
    })}><Phone size={20} aria-hidden="true" />Call</a>
    <a className="ad-contact-bar__whatsapp" href={`https://wa.me/${AD_WHATSAPP_NUMBER}?text=${encodeURIComponent(message)}`}
      target="_blank" rel="noopener noreferrer" onClick={() => trackEvent('contact_click', {
        ...analytics, contact_method: 'whatsapp', contact_target: 'sales_whatsapp',
      })}><MessageCircle size={20} aria-hidden="true" />WhatsApp</a>
  </nav>;
}
