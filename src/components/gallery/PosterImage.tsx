import { useState, type ImgHTMLAttributes } from 'react';
import { ImageOffIcon } from './icons';

interface PinDataAttributes {
  'data-pin-media'?: string;
  'data-pin-description'?: string;
  'data-pin-url'?: string;
  'data-pin-do'?: string;
  'data-pin-nopin'?: string;
}

interface Props extends Omit<ImgHTMLAttributes<HTMLImageElement>, 'src' | 'alt'>, PinDataAttributes {
  src: string;
  alt: string;
  fallbackClassName?: string;
}

/** Lazy image with a graceful archive-style fallback for broken remote URLs. */
export default function PosterImage({
  src,
  alt,
  className,
  fallbackClassName = '',
  loading = 'lazy',
  decoding = 'async',
  ...rest
}: Props) {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <div
        className={`flex aspect-[3/4] w-full flex-col items-center justify-center gap-2 bg-paper-deep p-4 text-center text-muted ${fallbackClassName}`}
        role="img"
        aria-label={`${alt} (image unavailable)`}
      >
        <ImageOffIcon className="h-6 w-6" />
        <span className="font-mono text-[9px] uppercase tracking-[0.14em]">Image unavailable</span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      className={className}
      loading={loading}
      decoding={decoding}
      onError={() => setFailed(true)}
      {...rest}
    />
  );
}
