export const AVAILABILITY_REGIONS = [
  { code: 'BD', label: 'Bangladesh' },
  { code: 'US', label: 'United States' },
  { code: 'GB', label: 'United Kingdom' },
  { code: 'IN', label: 'India' },
  { code: 'CA', label: 'Canada' },
] as const;

export type AvailabilityRegionCode =
  (typeof AVAILABILITY_REGIONS)[number]['code'];

export type WatchProvider = {
  id: number;
  name: string;
  logoPath: string | null;
};

export type MovieAvailability = {
  region: string;
  hasData: boolean;
  link: string | null;
  flatrate: WatchProvider[];
  rent: WatchProvider[];
  buy: WatchProvider[];
};

export const STREAMING_ATTRIBUTION =
  'Streaming data provided by JustWatch via TMDB.';
