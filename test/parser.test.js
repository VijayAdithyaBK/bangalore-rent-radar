import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  detectScamSignals,
  extractAreaSqft,
  extractDeposit,
  extractIntent,
  extractPropertyType,
  extractRent,
  parseListingText,
  parseMoneyINR,
} from '../src/core/parser.js';

describe('Rental listing text parser', () => {
  it('parses Indian money notations accurately', () => {
    assert.equal(parseMoneyINR('25k'), 25000);
    assert.equal(parseMoneyINR('1.5L'), 150000);
    assert.equal(parseMoneyINR('32,500'), 32500);
  });

  it('extracts rent, deposit, property type, furnishing, and preference', () => {
    const text =
      'Female flatmate needed in semi-furnished 3BHK in Indiranagar. Rent: ₹22.5k, Security Deposit: 75k. No brokerage, direct owner.';
    const parsed = parseListingText(text, 'reddit');

    assert.equal(parsed.rent, 22500);
    assert.equal(parsed.deposit, 75000);
    assert.equal(parsed.propertyType, 'Flatmate / Shared');
    assert.equal(parsed.furnishing, 'Semi-Furnished');
    assert.equal(parsed.tenantPreference, 'Female');
    assert.equal(parsed.brokerage, 'No Brokerage / Owner');
    assert.equal(parsed.intent, 'available');
  });

  it('distinguishes seeking posts from available listings', () => {
    assert.equal(extractIntent('Looking for a 2BHK in HSR Layout under 35k'), 'seeking');
    assert.equal(extractIntent('2BHK available for rent in Whitefield from 1st Dec, rent 30k'), 'available');
  });

  it('extracts rent, deposit, and areaSqft edge cases', () => {
    assert.equal(extractRent('Monthly rent Rs. 42,000 per month'), 42000);
    assert.equal(extractDeposit('Deposit: 2 Lakhs'), 200000);
    assert.equal(extractAreaSqft('Spacious 1,250 sq.ft flat'), 1250);
    assert.equal(extractPropertyType('Spacious 2 BHK apartment'), '2 BHK');
    assert.equal(extractPropertyType('1RK studio near metro'), '1 RK / Studio');
  });

  it('flags common Bangalore rental scam patterns', () => {
    const flags1 = detectScamSignals({
      title: '2BHK Indiranagar',
      description: 'Pay visiting fee Rs 1000 for gate pass before seeing flat',
      rent: 20000,
    });
    assert.ok(flags1.length > 0);

    const flags2 = detectScamSignals({
      title: '3BHK Koramangala furnished',
      description: 'Available immediately',
      rent: 4000,
    });
    assert.ok(flags2.length > 0);
  });
});
