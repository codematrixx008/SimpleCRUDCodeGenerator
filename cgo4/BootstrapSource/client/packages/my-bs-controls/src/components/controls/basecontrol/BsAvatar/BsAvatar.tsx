import { useState } from 'react';
import clsx from 'clsx';
import type { BsControlType } from '../../shared/BsControlType';
import { isBsPreviewImage, useBsBlobUrl, type BsBlobLoader } from '../../shared/useBsBlobUrl';
import type { BsSize } from '../BsCommon';
import './BsAvatar.css';

export interface BsAvatarProps {
  controlType?: Extract<BsControlType, 'AVT'>;
  name: string;
  src?: string;
  loadImage?: BsBlobLoader;
  size?: BsSize;
  className?: string;
  /** Use when the same name is already visible next to the avatar. */
  decorative?: boolean;
}

export function BsAvatar({ name, src, loadImage, size = 'md', className, decorative }: BsAvatarProps) {
  const { url } = useBsBlobUrl(src ? undefined : loadImage, isBsPreviewImage);
  const photo = src || url;
  const [failedPhoto, setFailedPhoto] = useState<string>();
  const words = name.trim().split(/\s+/).filter(Boolean);
  const first = Array.from(words[0] ?? '')[0] ?? '';
  const last = words.length > 1 ? Array.from(words[words.length - 1])[0] : '';
  const initials = (first + last).toLocaleUpperCase() || '—';
  const hidden = decorative || !name.trim();
  return (
    <span className={clsx('bs-avatar', `bs-avatar-${size}`, className)}
      role={hidden ? undefined : 'img'} aria-label={hidden ? undefined : name} aria-hidden={hidden || undefined}>
      {photo && photo !== failedPhoto
        ? <img src={photo} alt="" onError={() => setFailedPhoto(photo)} />
        : <span aria-hidden="true">{initials}</span>}
    </span>
  );
}
