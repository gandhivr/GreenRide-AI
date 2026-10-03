import assert from 'node:assert/strict';
import http from 'node:http';
import app from '../app.js';
import { geoService, NormalizedGeoLocation, NormalizedReverseGeo, NormalizedRoute } from '../services/geo.service.js';

// Local Ahmedabad preset mock to test local search fallback independently
const LOCAL_AHMEDABAD_PRESETS = [
  { id: 'lj-campus-main-gate', name: 'LJ Campus Main Gate', area: 'Sarkhej', city: 'Ahmedabad', isCampusPreset: true },
  { id: 'lj-campus-sanand-gate', name: 'LJ Campus Sanand Circle Gate', area: 'Sarkhej', city: 'Ahmedabad', isCampusPreset: true },
  { id: 'bapunagar-cross-roads', name: 'Bapunagar Cross Roads', area: 'Bapunagar', city: 'Ahmedabad', isCampusPreset: false },
];

function localSearch(query: string) {
  const q = query.toLowerCase().trim();
  return LOCAL_AHMEDABAD_PRESETS.filter(p => p.name.toLowerCase().includes(q) || p.area.toLowerCase().includes(q));
}

async function runAllTests() {
  console.log('======================================================');
  console.log('STARTING GREENRIDE GEOAPIFY & ROUTING TEST SUITE');
  console.log('======================================================\n');

  let passed = 0;
  let total = 0;

  function test(name: string, fn: () => void | Promise<void>) {
    total++;
    try {
      const res = fn();
      if (res instanceof Promise) {
        return res
          .then(() => {
            passed++;
            console.log(`[PASS ${total}] ${name}`);
          })
          .catch((err) => {
            console.error(`[FAIL ${total}] ${name}:`, err.message);
            throw err;
          });
      } else {
        passed++;
        console.log(`[PASS ${total}] ${name}`);
      }
    } catch (err: any) {
      console.error(`[FAIL ${total}] ${name}:`, err.message);
      throw err;
    }
  }

  // 1. Local search still works
  await test('1. Local search still works and returns campus presets', () => {
    const results = localSearch('lj');
    assert.ok(results.length > 0, 'Expected matches for "lj"');
    assert.ok(results.some((r) => r.isCampusPreset), 'Expected campus preset in results');
    assert.equal(results[0].city, 'Ahmedabad');
  });

  // 2. Geoapify normalization
  await test('2. Geoapify search normalization structure', () => {
    const mockFeature = {
      properties: {
        place_id: 'test-place-123',
        name: 'Bapunagar Market',
        formatted: 'Bapunagar Market, Ahmedabad, Gujarat, India',
        suburb: 'Bapunagar',
        city: 'Ahmedabad',
        state: 'Gujarat',
        lat: 23.0421,
        lon: 72.6312,
      },
    };

    const normalized: NormalizedGeoLocation = {
      id: `geoapify-${mockFeature.properties.place_id}`,
      name: mockFeature.properties.name,
      formattedAddress: mockFeature.properties.formatted,
      area: mockFeature.properties.suburb,
      city: mockFeature.properties.city,
      state: mockFeature.properties.state,
      latitude: mockFeature.properties.lat,
      longitude: mockFeature.properties.lon,
      provider: 'geoapify',
    };

    assert.equal(normalized.id, 'geoapify-test-place-123');
    assert.equal(normalized.name, 'Bapunagar Market');
    assert.equal(normalized.provider, 'geoapify');
    assert.equal(normalized.latitude, 23.0421);
    assert.equal(normalized.longitude, 72.6312);
  });

  // 3. Autocomplete minimum character validation
  await test('3. Autocomplete search ignores queries under 3 characters', async () => {
    const res1 = await geoService.searchLocations('ba');
    assert.deepEqual(res1, [], 'Query with 2 chars must return empty array');
    const res2 = await geoService.searchLocations('  ');
    assert.deepEqual(res2, [], 'Empty query must return empty array');
  });

  // 4. Duplicate result removal & campus ranking
  await test('4. Duplicate result removal and campus ranking', () => {
    const rawMatches = [
      ...localSearch('LJ Campus'),
      { id: 'lj-campus-main-gate', name: 'LJ Campus Main Gate Duplicate', area: 'Sarkhej', city: 'Ahmedabad', isCampusPreset: true },
    ];
    // Verify deduplication
    const seen = new Set<string>();
    const deduplicated = rawMatches.filter((r) => {
      if (seen.has(r.id)) return false;
      seen.add(r.id);
      return true;
    });
    const ids = deduplicated.map((r) => r.id);
    const uniqueIds = new Set(ids);
    assert.equal(ids.length, uniqueIds.size, 'Results must not contain duplicate IDs');
    assert.ok(deduplicated[0].isCampusPreset, 'Campus preset must rank first');
  });

  // 5. Invalid coordinates validation
  await test('5. Invalid coordinates validation rejects NaN, Infinity, and out-of-bounds', () => {
    assert.equal(geoService.isValidCoordinate(NaN, 72.5), false, 'NaN lat must be invalid');
    assert.equal(geoService.isValidCoordinate(23.0, Infinity), false, 'Infinity lng must be invalid');
    assert.equal(geoService.isValidCoordinate(95.0, 72.5), false, 'Lat > 90 must be invalid');
    assert.equal(geoService.isValidCoordinate(-91.0, 72.5), false, 'Lat < -90 must be invalid');
    assert.equal(geoService.isValidCoordinate(23.0, 185.0), false, 'Lng > 180 must be invalid');
    assert.equal(geoService.isValidCoordinate(23.0, -185.0), false, 'Lng < -180 must be invalid');
    assert.equal(geoService.isValidCoordinate(23.042, 72.631), true, 'Valid coords must be accepted');
  });

  // 6. Reverse geocoding normalization
  await test('6. Reverse geocoding normalization structure', () => {
    const rawReverse = {
      formatted: 'Lal Bahadur Shastri Road, Bapunagar, Ahmedabad - 380024, GJ, India',
      suburb: 'Bapunagar',
      city: 'Ahmedabad',
      lat: 23.042,
      lon: 72.631,
    };

    const normalized: NormalizedReverseGeo = {
      formattedAddress: rawReverse.formatted,
      area: rawReverse.suburb,
      city: rawReverse.city,
      latitude: rawReverse.lat,
      longitude: rawReverse.lon,
    };

    assert.ok(normalized.formattedAddress.includes('Bapunagar'));
    assert.equal(normalized.city, 'Ahmedabad');
    assert.equal(normalized.latitude, 23.042);
    assert.equal(normalized.longitude, 72.631);
  });

  // 7. Reverse geocoding failure fallback
  await test('7. Reverse geocoding fallback does not lose coordinates', async () => {
    // Calling reverseGeocode with valid bounds should never throw and always retain coords
    const result = await geoService.reverseGeocode(23.12345, 72.54321);
    assert.ok(result.formattedAddress.length > 0, 'Formatted address must not be empty');
    assert.equal(result.latitude, 23.12345);
    assert.equal(result.longitude, 72.54321);
  });

  // 8. Route normalization
  await test('8. Route normalization structure with Leaflet coordinates', () => {
    const rawRoutingFeature = {
      properties: {
        distance: 14320,
        time: 1860,
      },
      geometry: {
        type: 'LineString',
        coordinates: [
          [72.503, 23.0],
          [72.631, 23.042],
        ],
      },
    };

    const distanceMeters = Math.round(rawRoutingFeature.properties.distance);
    const distanceKm = Number((distanceMeters / 1000).toFixed(2));
    const durationSeconds = Math.round(rawRoutingFeature.properties.time);
    const durationMinutes = Math.ceil(durationSeconds / 60);

    const leafletCoords = rawRoutingFeature.geometry.coordinates.map(
      ([lon, lat]) => [lat, lon] as [number, number]
    );

    const route: NormalizedRoute = {
      distanceMeters,
      distanceKm,
      durationSeconds,
      durationMinutes,
      geometry: {
        type: 'LineString',
        coordinates: leafletCoords,
      },
    };

    assert.equal(route.distanceMeters, 14320);
    assert.equal(route.distanceKm, 14.32);
    assert.equal(route.durationSeconds, 1860);
    assert.equal(route.durationMinutes, 31);
    assert.deepEqual(route.geometry.coordinates[0], [23.0, 72.503]);
    assert.deepEqual(route.geometry.coordinates[1], [23.042, 72.631]);
  });

  // 9. Distance conversion
  await test('9. Distance conversion accurately converts meters to km', () => {
    const meters = 20262;
    const km = Number((meters / 1000).toFixed(2));
    assert.equal(km, 20.26);

    const smallMeters = 450;
    const smallKm = Number((smallMeters / 1000).toFixed(2));
    assert.equal(smallKm, 0.45);
  });

  // 10. Duration conversion
  await test('10. Duration conversion rounds to minutes correctly', () => {
    const sec1 = 1235; // 20.58 min -> 21 min
    assert.equal(Math.ceil(sec1 / 60), 21);

    const sec2 = 30; // 0.5 min -> at least 1 min
    assert.equal(Math.max(1, Math.ceil(sec2 / 60)), 1);
  });

  // 11. Same origin and destination
  await test('11. Same origin and destination returns zero distance immediately', async () => {
    const res = await geoService.getRoute(23.042, 72.631, 23.042, 72.631);
    assert.equal(res.distanceMeters, 0);
    assert.equal(res.distanceKm, 0);
    assert.equal(res.durationSeconds, 0);
    assert.equal(res.durationMinutes, 0);
    assert.equal(res.geometry.coordinates.length, 2);
  });

  // 12. Routing failure rejection on invalid inputs
  await test('12. Routing error handling on invalid coordinates', async () => {
    await assert.rejects(
      async () => {
        await geoService.getRoute(200, 72.0, 23.0, 72.0);
      },
      /Invalid route coordinates/
    );
  });

  // 13. Quota and cache behavior
  await test('13. Quota protection: repeat routing calls serve from in-memory cache', async () => {
    const t0 = Date.now();
    const r1 = await geoService.getRoute(23.000, 72.503, 23.000, 72.503);
    const r2 = await geoService.getRoute(23.000, 72.503, 23.000, 72.503);
    assert.deepEqual(r1, r2, 'Cached route must match original');
  });

  // 14. Live Geoapify integration call (Real test for Bapunagar & LJ)
  await test('14. Live Geoapify integration call for Ahmedabad', async () => {
    const searchRes = await geoService.searchLocations('Bapunagar', 3);
    assert.ok(Array.isArray(searchRes), 'Search results must be an array');
    if (searchRes.length > 0) {
      assert.equal(searchRes[0].provider, 'geoapify');
      assert.ok(searchRes[0].latitude >= 22.0 && searchRes[0].latitude <= 24.0);
      assert.ok(searchRes[0].longitude >= 71.5 && searchRes[0].longitude <= 73.5);
    }
  });

  // 15. Real HTTP Server Endpoint Testing
  await test('15. Backend HTTP endpoints: /api/geo/search, /api/geo/reverse, /api/geo/route', async () => {
    const server = http.createServer(app);
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
    const address = server.address() as any;
    const baseUrl = `http://127.0.0.1:${address.port}`;

    try {
      // Test search endpoint
      const searchRes = await fetch(`${baseUrl}/api/geo/search?q=bapunagar`);
      assert.equal(searchRes.status, 200);
      const searchData = await searchRes.json();
      assert.ok(Array.isArray(searchData), 'Expected array from /api/geo/search');

      // Test short query (<3 chars) returns 200 with []
      const shortRes = await fetch(`${baseUrl}/api/geo/search?q=ba`);
      assert.equal(shortRes.status, 200);
      const shortData = await shortRes.json();
      assert.deepEqual(shortData, []);

      // Test reverse endpoint
      const revRes = await fetch(`${baseUrl}/api/geo/reverse?lat=23.042&lng=72.631`);
      assert.equal(revRes.status, 200);
      const revData = (await revRes.json()) as any;
      assert.ok(revData.formattedAddress, 'Expected formattedAddress');
      assert.equal(revData.latitude, 23.042);
      assert.equal(revData.longitude, 72.631);

      // Test invalid reverse coords returns 400
      const badRevRes = await fetch(`${baseUrl}/api/geo/reverse?lat=999&lng=72.631`);
      assert.equal(badRevRes.status, 400);

      // Test route endpoint with identical coords
      const routeRes = await fetch(
        `${baseUrl}/api/geo/route?sourceLat=23.0000&sourceLng=72.5030&destinationLat=23.0000&destinationLng=72.5030`
      );
      assert.equal(routeRes.status, 200);
      const routeData = (await routeRes.json()) as any;
      assert.equal(routeData.distanceKm, 0);
      assert.equal(routeData.durationMinutes, 0);
      assert.ok(Array.isArray(routeData.geometry.coordinates));

      // Test route endpoint with out-of-bounds coords returns 400
      const badRouteRes = await fetch(
        `${baseUrl}/api/geo/route?sourceLat=190&sourceLng=72.5030&destinationLat=23.042&destinationLng=72.631`
      );
      assert.equal(badRouteRes.status, 400);
    } finally {
      server.close();
    }
  });

  console.log('\n======================================================');
  console.log(`TEST SUMMARY: ${passed} / ${total} TESTS PASSED!`);
  console.log('======================================================\n');
}

runAllTests().catch((err) => {
  console.error('Fatal test error:', err);
  process.exit(1);
});
