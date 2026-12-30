import {
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { t } from '../i18n/locale.js';

const GEOCODE = 'https://api.mapbox.com/search/geocode/v6';
const SEARCH_BOX = 'https://api.mapbox.com/search/searchbox/v1/forward';
const PLACE_TYPES = 'country,region,place,district,locality,neighborhood';
/** Below this many geocoder results, the Search Box (pricier) looks for spots around the map. */
const ENOUGH_RESULTS = 3;
const MAX_RESULTS = 7;

/** A city, neighborhood, region, country or spot found by the search. */
export type Place = {
  id: string;
  name: string;
  /** Where it is ("São Paulo, Brasil"). */
  description: string;
  center: [number, number];
  bbox?: [number, number, number, number];
};

type Feature = {
  id?: string;
  geometry: { coordinates: [number, number] };
  properties: {
    name: string;
    place_formatted?: string;
    bbox?: [number, number, number, number];
    context?: Partial<
      Record<
        'country' | 'region' | 'place' | 'locality',
        { name: string; country_code?: string }
      >
    >;
  };
};

/** Where a point is, for the player's place banner. */
export type Location = {
  country: string;
  countryCode: string | null;
  region: string | null;
  city: string | null;
};

/**
 * Mapbox's geocoding, called from here with the server's token (`MAPBOX_TOKEN`) so searches can
 * be counted and capped (`GeoLimits`). Results aren't stored: the temporary geocoding terms
 * don't allow it.
 */
@Injectable()
export class GeoService {
  private readonly logger = new Logger(GeoService.name);
  private readonly token: string | undefined;

  constructor(config: ConfigService) {
    this.token =
      config.get<string>('MAPBOX_TOKEN') ??
      config.get<string>('VITE_MAPBOX_TOKEN');
  }

  /**
   * Cities, regions and neighborhoods matching `query`; when the map is zoomed in on a city
   * (`near`) and the geocoder finds little, spots around it from the Search Box too (Mapbox knows
   * "Vila Madalena" or "Pelourinho" only as places of interest). Cities come first.
   */
  async search(
    query: string,
    near: { lng: number; lat: number } | null,
  ): Promise<Place[]> {
    const proximity: Record<string, string> = near
      ? { proximity: `${near.lng},${near.lat}` }
      : {};
    const regions = await this.call(`${GEOCODE}/forward`, {
      q: query,
      types: PLACE_TYPES,
      autocomplete: 'true',
      limit: '5',
      ...proximity,
    });
    const spots =
      near && regions.length < ENOUGH_RESULTS
        ? await this.call(SEARCH_BOX, {
            q: query,
            types: 'poi,neighborhood,locality',
            limit: '4',
            ...proximity,
          }).catch(() => [])
        : [];
    const seen = new Set<string>();
    return [...regions, ...spots]
      .map(toPlace)
      .filter((place) => {
        const key = `${place.name}|${place.description}`.toLowerCase();
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      })
      .slice(0, MAX_RESULTS);
  }

  /** The country, state and city at a point, in Portuguese; null when Mapbox knows none. */
  async locate(point: { lng: number; lat: number }): Promise<Location | null> {
    const [feature] = await this.call(`${GEOCODE}/reverse`, {
      longitude: String(point.lng),
      latitude: String(point.lat),
      limit: '1',
      // Stored with the slide and shown to every viewer: always Portuguese.
      language: 'pt',
    });
    const context = feature?.properties.context;
    if (!context?.country) return null;
    return {
      country: context.country.name.slice(0, 80),
      countryCode:
        context.country.country_code?.toUpperCase().slice(0, 2) ?? null,
      region: context.region?.name.slice(0, 80) ?? null,
      city: (context.place ?? context.locality)?.name.slice(0, 80) ?? null,
    };
  }

  /** The neighborhood or city at a point, or null when unknown. */
  async placeName(point: { lng: number; lat: number }): Promise<string | null> {
    const features = await this.call(`${GEOCODE}/reverse`, {
      longitude: String(point.lng),
      latitude: String(point.lat),
      types: 'neighborhood,locality,place',
    });
    return features[0]?.properties.name ?? null;
  }

  private async call(
    endpoint: string,
    params: Record<string, string>,
  ): Promise<Feature[]> {
    if (!this.token)
      throw new ServiceUnavailableException(
        'A busca de lugares não está configurada.',
      );
    const url = new URL(endpoint);
    for (const [key, value] of Object.entries({
      // Places in the adventurer's language, unless the call asks for one.
      language: t('pt', 'en'),
      ...params,
      access_token: this.token,
    }))
      url.searchParams.set(key, value);
    let response: Response;
    try {
      response = await fetch(url, { signal: AbortSignal.timeout(8000) });
    } catch (error) {
      this.logger.warn(`Mapbox: ${(error as Error).message}`);
      throw new ServiceUnavailableException(
        'Não foi possível buscar o lugar. Tente de novo.',
      );
    }
    if (!response.ok) {
      this.logger.warn(`Mapbox answered ${response.status} for ${endpoint}`);
      throw new ServiceUnavailableException(
        'Não foi possível buscar o lugar. Tente de novo.',
      );
    }
    return ((await response.json()) as { features?: Feature[] }).features ?? [];
  }
}

function toPlace(feature: Feature): Place {
  return {
    id: feature.id ?? feature.geometry.coordinates.join(','),
    name: feature.properties.name,
    description: feature.properties.place_formatted ?? '',
    center: feature.geometry.coordinates,
    bbox: feature.properties.bbox,
  };
}
