import type { ImageSourcePropType } from 'react-native';

const VENUE_IMAGES: ImageSourcePropType[] = [
  require('../../../assets/home-demo/tan-binh.jpg'),
  require('../../../assets/home-demo/phu-nhuan.jpg'),
  require('../../../assets/onboarding-hero.jpg'),
];

export function venueImageFor(venueId: string): ImageSourcePropType {
  if (venueId.includes('tan-binh')) return VENUE_IMAGES[0];
  if (venueId.includes('phu-nhuan')) return VENUE_IMAGES[1];
  let hash = 0;
  for (let i = 0; i < venueId.length; i += 1) {
    hash = (hash * 31 + venueId.charCodeAt(i)) % VENUE_IMAGES.length;
  }
  return VENUE_IMAGES[Math.abs(hash) % VENUE_IMAGES.length];
}
