import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import { createPortal } from 'react-dom';
import type { GalleryUi, Poster } from '../../types/poster';
import { absoluteMediaUrl, pinterestPinUrl, posterPageUrl } from '../../lib/share';
import PosterImage from './PosterImage';
import { ArrowUpRightIcon, CloseIcon, PinIcon } from './icons';

interface Props {
  item: Poster;
  ui: GalleryUi;
  siteUrl: string;
  onClose: () => void;
}

function MetaRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-start justify-between gap-6 py-3">
      <dt className="font-mono text-[9px] uppercase tracking-[0.16em] text-muted">{label}</dt>
      <dd className="text-right text-sm leading-snug">{value}</dd>
    </div>
  );
}

export default function QuickView({ item, ui, siteUrl, onClose }: Props) {
  const [mounted, setMounted] = useState(false);
  const closeRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const descriptionId = useId();

  const pageUrl = posterPageUrl(siteUrl, item.id);
  const mediaUrl = absoluteMediaUrl(siteUrl, item.fullImage);
  const pinDescription = `${item.title}${item.year ? ` (${item.year})` : ''} · Vintage poster from ${item.country}`;
  const pinUrl = pinterestPinUrl({ pageUrl, mediaUrl, description: pinDescription });
  const detailHref = `/poster/${item.id}/`;

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!mounted) return;
    const previous = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();
    return () => previous?.focus();
  }, [mounted]);

  useEffect(() => {
    const original = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = original;
    };
  }, []);

  useEffect(() => {
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  function trapFocus(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key !== 'Tab') return;
    const nodes = dialogRef.current?.querySelectorAll<HTMLElement>(
      'a[href], button:not([disabled]), select, input, textarea, [tabindex]:not([tabindex="-1"])',
    );
    if (!nodes || nodes.length === 0) return;
    const first = nodes[0];
    const last = nodes[nodes.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  if (!mounted) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 backdrop-blur-sm sm:items-center sm:p-6"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={item.description ? descriptionId : undefined}
        onKeyDown={trapFocus}
        className="relative max-h-[92vh] w-full max-w-5xl overflow-y-auto border border-line bg-paper shadow-2xl"
      >
        <button
          ref={closeRef}
          type="button"
          onClick={onClose}
          className="absolute right-3 top-3 z-10 flex h-9 w-9 items-center justify-center border border-line bg-paper/90 text-ink backdrop-blur-sm transition-colors hover:border-accent hover:text-accent"
          aria-label={ui.close}
        >
          <CloseIcon className="h-4 w-4" />
        </button>

        <div className="grid md:grid-cols-[1.08fr_1fr]">
          <div className="flex items-center justify-center bg-paper-deep p-5 sm:p-8">
            <PosterImage
              src={item.fullImage}
              fallbackSrc={item.thumbnail}
              alt={`${item.title}${item.year ? `, ${item.year}` : ''} — vintage poster`}
              loading="eager"
              className="mx-auto max-h-[68vh] w-auto max-w-full object-contain shadow-[0_24px_60px_-30px_rgba(0,0,0,0.65)]"
              data-pin-media={mediaUrl}
              data-pin-description={pinDescription}
              data-pin-url={pageUrl}
            />
          </div>

          <div className="p-6 sm:p-8">
            <p className="eyebrow">Archive record · {item.decade}</p>
            <h2 id={titleId} className="mt-3 font-display text-3xl font-semibold leading-[1.05] tracking-tight">
              {item.title}
            </h2>
            <p className="mt-2 font-mono text-[10px] uppercase tracking-[0.14em] text-muted">
              {item.year ?? 'Undated'} · {item.country}
            </p>

            {item.description && (
              <p id={descriptionId} className="mt-5 text-sm leading-relaxed text-muted">
                {item.description}
              </p>
            )}

            <dl className="mt-6 divide-y divide-line border-y border-line">
              <MetaRow label="Year" value={item.year ? String(item.year) : 'Undated'} />
              <MetaRow label="Era" value={item.decade} />
              <MetaRow label="Country" value={item.country} />
              <MetaRow label="Institution" value={item.provider} />
              <div className="flex items-start justify-between gap-6 py-3">
                <dt className="font-mono text-[9px] uppercase tracking-[0.16em] text-muted">License</dt>
                <dd className="text-right text-sm leading-snug">
                  <a
                    href={item.rights.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="underline decoration-line-strong underline-offset-4 transition-colors hover:text-accent"
                  >
                    {item.rights.label}
                  </a>
                </dd>
              </div>
            </dl>

            <div className="mt-5 flex flex-wrap gap-1.5">
              {item.tags.map((tag) => (
                <span key={tag} className="chip">
                  {tag}
                </span>
              ))}
            </div>

            <p className="mt-5 font-mono text-[9px] uppercase tracking-[0.12em] text-muted">Record {item.id}</p>

            <div className="mt-6 flex flex-wrap gap-2">
              <a href={detailHref} className="btn btn-primary">
                {ui.viewDetails}
                <ArrowUpRightIcon className="h-3.5 w-3.5" />
              </a>
              <a
                href={pinUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="btn"
                data-pin-do="buttonPin"
                data-pin-media={mediaUrl}
                data-pin-description={pinDescription}
                data-pin-url={pageUrl}
              >
                <PinIcon className="h-3.5 w-3.5" />
                {ui.save}
              </a>
              <a href={item.sourceUrl} target="_blank" rel="noopener noreferrer" className="btn">
                {ui.openSource}
                <ArrowUpRightIcon className="h-3.5 w-3.5" />
              </a>
            </div>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
