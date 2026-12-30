import { ConfigService } from '@nestjs/config';
import { today } from './geo.limits.js';
import { GeoService } from './geo.service.js';

const feature = (name: string, place = '') => ({
  geometry: { coordinates: [-46.6, -23.5] },
  properties: { name, place_formatted: place },
});

function stubMapbox(geocoder: object[], searchBox: object[] = []) {
  const fetch = vi.fn(async (url: URL) => ({
    ok: true,
    json: async () => ({
      features: url.pathname.includes('searchbox') ? searchBox : geocoder,
    }),
  }));
  vi.stubGlobal('fetch', fetch);
  return fetch;
}

describe('GeoService', () => {
  const service = new GeoService(new ConfigService({ MAPBOX_TOKEN: 'token' }));
  afterEach(() => vi.unstubAllGlobals());

  it('calls only the geocoder when it finds enough or the map is far out', async () => {
    const fetch = stubMapbox([
      feature('Salvador', 'Bahia'),
      feature('Salvador', 'Madrid'),
      feature('Salvador do Sul'),
    ]);
    expect(
      await service.search('Salvador', { lng: -38, lat: -13 }),
    ).toHaveLength(3);
    stubMapbox([feature('Pinheiros')]);
    await service.search('Pinheiros', null);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('asks the Search Box for spots near the map when the geocoder finds little', async () => {
    const fetch = stubMapbox(
      [feature('Vila', 'Ilhabela')],
      [feature('Vila Madalena', 'São Paulo'), feature('Vila', 'Ilhabela')],
    );
    const places = await service.search('Vila Madalena', {
      lng: -46.69,
      lat: -23.55,
    });
    expect(fetch).toHaveBeenCalledTimes(2);
    // The geocoder first; the duplicate from the Search Box is dropped.
    expect(places.map((place) => place.name)).toEqual([
      'Vila',
      'Vila Madalena',
    ]);
    expect(String(fetch.mock.calls[0][0])).not.toContain('searchbox');
  });

  it('locates a point by country (with its code), state and city', async () => {
    stubMapbox([
      {
        geometry: { coordinates: [100.5, 13.7] },
        properties: {
          name: 'Rua',
          context: {
            locality: { name: 'Ratchathewi' },
            place: { name: 'Banguecoque' },
            region: { name: 'Banguecoque' },
            country: { name: 'Tailândia', country_code: 'th' },
          },
        },
      },
    ]);
    expect(await service.locate({ lng: 100.5, lat: 13.7 })).toEqual({
      country: 'Tailândia',
      countryCode: 'TH',
      region: 'Banguecoque',
      city: 'Banguecoque',
    });
    stubMapbox([]);
    expect(await service.locate({ lng: -30, lat: 0 })).toBeNull();
  });

  it('counts the day in Brazil', () => {
    // 01:00 UTC on the 17th is still the 16th in São Paulo.
    expect(today(new Date('2026-10-17T01:00:00Z'))).toBe('2026-10-16');
  });
});
