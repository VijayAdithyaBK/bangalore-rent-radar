import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { matchLocality, verifyBangaloreLocation } from '../src/bangalore/locations.js';

describe('Bangalore geo-filter and locality taxonomy', () => {
  it('matches canonical localities and aliases', () => {
    assert.equal(matchLocality('2BHK near 100ft Road, Indira Nagar')?.name, 'Indiranagar');
    assert.equal(matchLocality('Single room in HSR Sector 2')?.name, 'HSR Layout');
    assert.equal(matchLocality('Flat near Manyata Tech Park')?.name, 'Nagavara');
    assert.equal(matchLocality('Close to Ecospace Bellandur')?.name, 'Bellandur');
  });

  it('accepts valid Bengaluru listings by locality, pincode, or coordinates', () => {
    const res1 = verifyBangaloreLocation({
      title: '2BHK in Koramangala 4th Block',
      description: 'Semi-furnished flat available',
    });
    assert.equal(res1.isBangalore, true);
    assert.equal(res1.locality, 'Koramangala');
    assert.equal(res1.zone, 'South-East');

    const res2 = verifyBangaloreLocation({
      title: '1BHK flat for rent 560038',
      description: 'Close to metro',
    });
    assert.equal(res2.isBangalore, true);
    assert.equal(res2.pincode, '560038');

    const res3 = verifyBangaloreLocation({
      title: 'Furnished apartment',
      lat: 12.9716,
      lng: 77.5946,
    });
    assert.equal(res3.isBangalore, true);
  });

  it('rejects listings from other Indian cities or outside Bengaluru coordinates', () => {
    const mumbai = verifyBangaloreLocation({
      city: 'Mumbai',
      title: '2BHK in Bandra West',
      assumedBangaloreSource: true,
    });
    assert.equal(mumbai.isBangalore, false);

    const hyderabad = verifyBangaloreLocation({
      title: '2BHK in Gachibowli, Hyderabad',
      description: 'Near HITEC City',
    });
    assert.equal(hyderabad.isBangalore, false);

    const badCoords = verifyBangaloreLocation({
      title: '2BHK in Indiranagar',
      city: 'Bangalore',
      lat: 19.076,
      lng: 72.8777,
    });
    assert.equal(badCoords.isBangalore, false);
  });
});
