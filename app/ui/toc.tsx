'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Icon, type IconName } from './icons';

export interface TocItem { href: string; label: string; icon: IconName; count?: number }

/** Sidebar list. Section links (#id) highlight the section in view; page links use `current`. */
export function Toc({ items, current, label = 'On this page' }: { items: TocItem[]; current?: string; label?: string }) {
  const [active, setActive] = useState(current ?? items[0]?.href);
  const anchors = items.filter((i) => i.href.startsWith('#')).map((i) => i.href.slice(1)).join(',');

  useEffect(() => {
    if (!anchors) return;
    const els = anchors.split(',').map((id) => document.getElementById(id)).filter((e): e is HTMLElement => !!e);
    const obs = new IntersectionObserver((entries) => {
      const first = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
      if (first) setActive(`#${first.target.id}`);
    }, { rootMargin: '-15% 0px -70% 0px' });
    els.forEach((e) => obs.observe(e));
    return () => obs.disconnect();
  }, [anchors]);

  return (
    <nav aria-label={label}>
      {items.map((i) => {
        const body = <><Icon name={i.icon} /><span>{i.label}</span>{i.count != null ? <span className="count">{i.count}</span> : null}</>;
        return i.href.startsWith('#')
          ? <a key={i.href} href={i.href} className={active === i.href ? 'on' : ''} onClick={() => setActive(i.href)}>{body}</a>
          : <Link key={i.href} href={i.href} title={i.label} className={current === i.href ? 'on' : ''} aria-current={current === i.href ? 'page' : undefined}>{body}</Link>;
      })}
    </nav>
  );
}
