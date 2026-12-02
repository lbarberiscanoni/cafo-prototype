#!/usr/bin/env node

/**
 * merge.js
 * 
 * FINAL STEP: Merges all parsed and enriched JSON files into real-data.json
 * 
 * Reads:
 * - afcars.json: State/national metrics (ADR-006)
 * - sources.json: Dates and definitions per state (ADR-004)
 * - metrics.json: County-level metrics (ADR-005, ADR-006)
 * - orgs-and-networks.json: Organizations and networks (ADR-001, ADR-008)
 * - org-descriptions.json: Generated org descriptions (optional)
 * - county-coordinates.json: County GPS coordinates (optional)
 * 
 * Output: real-data.json
 * 
 * Usage: node merge.js [data_dir] [output_file]
 */

const fs = require('fs');
const path = require('path');

// Default paths
const DEFAULT_DATA_DIR = './';
const DEFAULT_OUTPUT = './real-data.json';

// State abbreviation to full name mapping
const STATE_NAMES = {
  'AL': 'Alabama', 'AK': 'Alaska', 'AZ': 'Arizona', 'AR': 'Arkansas',
  'CA': 'California', 'CO': 'Colorado', 'CT': 'Connecticut', 'DE': 'Delaware',
  'DC': 'Washington DC', 'FL': 'Florida', 'GA': 'Georgia', 'HI': 'Hawaii',
  'ID': 'Idaho', 'IL': 'Illinois', 'IN': 'Indiana', 'IA': 'Iowa',
  'KS': 'Kansas', 'KY': 'Kentucky', 'LA': 'Louisiana', 'ME': 'Maine',
  'MD': 'Maryland', 'MA': 'Massachusetts', 'MI': 'Michigan', 'MN': 'Minnesota',
  'MS': 'Mississippi', 'MO': 'Missouri', 'MT': 'Montana', 'NE': 'Nebraska',
  'NV': 'Nevada', 'NH': 'New Hampshire', 'NJ': 'New Jersey', 'NM': 'New Mexico',
  'NY': 'New York', 'NC': 'North Carolina', 'ND': 'North Dakota', 'OH': 'Ohio',
  'OK': 'Oklahoma', 'OR': 'Oregon', 'PA': 'Pennsylvania', 'RI': 'Rhode Island',
  'SC': 'South Carolina', 'SD': 'South Dakota', 'TN': 'Tennessee', 'TX': 'Texas',
  'UT': 'Utah', 'VT': 'Vermont', 'VA': 'Virginia', 'WA': 'Washington',
  'WV': 'West Virginia', 'WI': 'Wisconsin', 'WY': 'Wyoming', 'PR': 'Puerto Rico'
};

// Full name to abbreviation (reverse lookup)
const STATE_ABBREVS = Object.fromEntries(
  Object.entries(STATE_NAMES).map(([abbr, name]) => [name, abbr])
);

// Load JSON file (required)
function loadJSON(dataDir, filename) {
  const filepath = path.join(dataDir, filename);
  if (!fs.existsSync(filepath)) {
    console.error(`❌ Error: ${filename} not found (required)`);
    process.exit(1);
  }
  return JSON.parse(fs.readFileSync(filepath, 'utf8'));
}

// Load JSON file (optional)
function loadJSONOptional(dataDir, filename) {
  const filepath = path.join(dataDir, filename);
  if (!fs.existsSync(filepath)) {
    return null;
  }
  return JSON.parse(fs.readFileSync(filepath, 'utf8'));
}

// Normalize county name for coordinate lookup
function normalizeCountyName(name) {
  return name
    .toLowerCase()
    .replace(/\s+county$/i, '')
    .replace(/\s+parish$/i, '')
    .replace(/\s+borough$/i, '')
    .replace(/\s+census area$/i, '')
    .replace(/\s+municipality$/i, '')
    .replace(/['']/g, "'")
    .replace(/[-.]/g, ' ')
    .trim();
}

// Calculate national totals from AFCARS
function calculateNationalTotals(afcarsData) {
  const byYear = {};
  
  for (const record of afcarsData) {
    // Exclude Puerto Rico from US totals
    if (record.state === 'PR') continue;
    
    const year = record.year;
    if (!byYear[year]) {
      byYear[year] = {
        year,
        childrenInCare: 0,
        childrenInFosterCare: 0,
        childrenInKinshipCare: 0,
        childrenWaitingForAdoption: 0,
        childrenAdopted: 0,
        familyPreservationCases: 0,
        licensedHomes: 0,
        stateCount: 0
      };
    }
    
    byYear[year].childrenInCare += record.childrenInCare || 0;
    byYear[year].childrenInFosterCare += record.childrenInFosterCare || 0;
    byYear[year].childrenInKinshipCare += record.childrenInKinshipCare || 0;
    byYear[year].childrenWaitingForAdoption += record.childrenWaitingForAdoption || 0;
    byYear[year].childrenAdopted += record.childrenAdopted || 0;
    byYear[year].familyPreservationCases += record.familyPreservationCases || 0;
    byYear[year].licensedHomes += record.licensedHomes || 0;
    byYear[year].stateCount++;
  }
  
  return byYear;
}

// Build state data structure
function buildStates(afcarsData, sourcesData, metricsData, coordsData, countyToRegionMappings = {}) {
  const states = {};
  
  // Initialize states from AFCARS
  for (const record of afcarsData) {
    const abbrev = record.state;
    if (!states[abbrev]) {
      states[abbrev] = {
        abbreviation: abbrev,
        name: STATE_NAMES[abbrev] || abbrev,
        source: null,
        afcars: {},
        counties: {}
      };
    }
    
    // Add AFCARS data by year
    states[abbrev].afcars[record.year] = {
      childrenInCare: record.childrenInCare,
      childrenInFosterCare: record.childrenInFosterCare,
      childrenInKinshipCare: record.childrenInKinshipCare,
      childrenWaitingForAdoption: record.childrenWaitingForAdoption,
      childrenAdopted: record.childrenAdopted,
      reunificationRate: record.reunificationRate,
      familyPreservationCases: record.familyPreservationCases,
      licensedHomes: record.licensedHomes
    };
  }
  
  // Add source info from Sources & Definitions
  for (const source of sourcesData) {
    const abbrev = STATE_ABBREVS[source.state];
    if (!abbrev) continue;
    
    if (!states[abbrev]) {
      states[abbrev] = {
        abbreviation: abbrev,
        name: source.state,
        source: null,
        afcars: {},
        counties: {}
      };
    }
    
    states[abbrev].source = {
      dataDate: source.dataDate,
      dataYear: source.dataYear,
      sourceAgency: source.sourceAgency,
      sourceUrl: source.sourceUrl,
      definitions: source.definitions
    };
  }
  
  // Add county/region data from Metrics
  for (const record of metricsData) {
    const abbrev = record.state;
    if (!states[abbrev]) {
      states[abbrev] = {
        abbreviation: abbrev,
        name: STATE_NAMES[abbrev] || record.stateName,
        source: null,
        afcars: {},
        counties: {}
      };
    }
    
    // Rename DC's geography from "District of Columbia" to "Washington DC"
    const geoName = (abbrev === 'DC' && record.geography === 'District of Columbia')
      ? 'Washington DC' : record.geography;
    const geoKey = `${geoName}_${record.year}`;
    const county = {
      name: geoName,
      geographyType: record.geographyType,
      year: record.year,
      population: record.population,
      childrenInCare: record.childrenInCare,
      childrenInFosterCare: record.childrenInFosterCare,
      childrenInKinshipCare: record.childrenInKinshipCare,
      childrenPlacedOutOfCounty: record.childrenPlacedOutOfCounty,
      fosterKinshipHomes: record.fosterKinshipHomes,
      fosterHomes: record.fosterHomes,
      kinshipHomes: record.kinshipHomes,
      childrenWaitingForAdoption: record.childrenWaitingForAdoption,
      reunificationRate: record.reunificationRate,
      familyPreservationCases: record.familyPreservationCases,
      churches: record.churches,
      childrenAdopted: record.childrenAdopted,
      monthsToAdoption: record.monthsToAdoption
    };
    
    // Add coordinates if available
    if (coordsData) {
      const geoType = record.geographyType || 'county';
      
      if (geoType === 'county') {
        // Look up in counties
        const key = `${abbrev}_${normalizeCountyName(record.geography)}`;
        const coords = coordsData.coordinates?.counties?.[key];
        if (coords) {
          county.coordinates = { lat: coords.lat, lng: coords.lng };
          if (!county.population && coords.population) {
            county.population = coords.population;
          }
        }
      } else {
        // Look up in non-county regions
        const nonCountyCoords = coordsData.coordinates?.nonCounty?.[abbrev]?.[record.geography];
        if (nonCountyCoords) {
          county.coordinates = nonCountyCoords;
        }
      }
    }
    
    states[abbrev].counties[geoKey] = county;
  }
  
  // Convert counties object to array for each state
  for (const abbrev of Object.keys(states)) {
    const countiesObj = states[abbrev].counties;
    states[abbrev].counties = Object.values(countiesObj);

    // Attach county-to-region mapping if one exists for this state
    if (countyToRegionMappings[abbrev]) {
      states[abbrev].countyToRegionMapping = countyToRegionMappings[abbrev];
    }
  }

  return states;
}

// Loose county-name key for joining the church sheet to metrics geographies:
// "Saint Louis" = "St. Louis", "DeSoto" = "De Soto", "Prince Georges" = "Prince George's".
function churchMatchKey(name) {
  return normalizeCountyName(String(name)).replace(/^saint\b/, 'st').replace(/[^a-z0-9]/g, '');
}

// Attach church engagement counts (churches per puzzle piece) to county/region records.
// Church data is reported by county; in states whose metrics use regions, county counts
// are summed into their region via countyToRegionMappings. Returns match stats.
function mergeChurchEngagement(states, churchData, countyToRegionMappings = {}) {
  const stats = { matchedRecords: 0, unmatched: [] };
  if (!churchData || !churchData.counties) return stats;

  for (const [abbrev, churchCounties] of Object.entries(churchData.counties)) {
    const state = states[abbrev];
    if (!state) {
      stats.unmatched.push(...Object.keys(churchCounties).map(c => `${c}, ${abbrev}`));
      continue;
    }
    const mapping = countyToRegionMappings[abbrev] || {};
    const mappingByKey = Object.fromEntries(
      Object.entries(mapping).map(([county, region]) => [churchMatchKey(county), region])
    );
    const recordsByKey = {};
    for (const rec of state.counties) {
      const key = churchMatchKey(rec.name);
      (recordsByKey[key] = recordsByKey[key] || []).push(rec);
    }
    // DC is a single geography ("Washington DC"), whatever the church sheet calls it.
    const dcKey = abbrev === 'DC' && Object.keys(recordsByKey).length === 1 ? Object.keys(recordsByKey)[0] : null;

    // Resolve each church county to a geography record, then sum per geography.
    // A county's churches count toward its own record and, where the state reports by
    // region (in some or all years), toward that region's record too.
    const resolve = (key) => {
      const targets = [];
      if (recordsByKey[key]) targets.push(key);
      const regionKey = mappingByKey[key] ? churchMatchKey(mappingByKey[key]) : null;
      if (regionKey && regionKey !== key && recordsByKey[regionKey]) targets.push(regionKey);
      return targets;
    };
    const byGeo = {};
    const providersByGeo = {}; // { geo: { piece: [provider, ...] } }
    const countyProviders = churchData.providers?.[abbrev] || {};
    for (const [countyName, pieces] of Object.entries(churchCounties)) {
      const key = churchMatchKey(countyName);
      // Virginia-style independent cities: "Lynchburg City" is "Lynchburg" in the metrics.
      let targets = dcKey ? [dcKey] : resolve(key);
      if (!targets.length && key.endsWith('city')) targets = resolve(key.slice(0, -4));
      if (!targets.length) {
        stats.unmatched.push(`${countyName}, ${abbrev}`);
        continue;
      }
      for (const target of targets) {
        byGeo[target] = byGeo[target] || {};
        for (const [piece, count] of Object.entries(pieces)) {
          byGeo[target][piece] = (byGeo[target][piece] || 0) + count;
        }
        for (const [piece, names] of Object.entries(countyProviders[countyName] || {})) {
          providersByGeo[target] = providersByGeo[target] || {};
          const list = (providersByGeo[target][piece] = providersByGeo[target][piece] || []);
          for (const name of names) if (!list.includes(name)) list.push(name);
        }
      }
    }

    for (const [norm, pieces] of Object.entries(byGeo)) {
      for (const rec of recordsByKey[norm]) {
        rec.churchEngagement = pieces;
        if (providersByGeo[norm]) rec.churchEngagementProviders = providersByGeo[norm];
        stats.matchedRecords++;
      }
    }
  }
  return stats;
}

// Merge descriptions into organizations
function mergeDescriptions(organizations, descriptionsData) {
  if (!descriptionsData || !descriptionsData.descriptions) {
    return 0;
  }
  
  let merged = 0;
  for (const org of organizations) {
    const desc = descriptionsData.descriptions[org.name];
    if (desc && desc.description) {
      org.generatedDescription = desc.description;
      merged++;
    }
  }
  
  return merged;
}

function merge(dataDir, outputPath) {
  console.log('🔄 MTE Data Merge');
  console.log('═'.repeat(50));
  console.log(`Data directory: ${dataDir}`);
  console.log(`Output: ${outputPath}`);
  console.log('');
  
  // Load required input files
  console.log('📖 Loading required files...');
  const afcars = loadJSON(dataDir, 'afcars.json');
  const sources = loadJSON(dataDir, 'sources.json');
  const metrics = loadJSON(dataDir, 'metrics.json');
  const orgs = loadJSON(dataDir, 'orgs-and-networks.json');
  
  console.log(`   ✓ afcars.json: ${afcars.data.length} records`);
  console.log(`   ✓ sources.json: ${sources.data.length} states`);
  console.log(`   ✓ metrics.json: ${metrics.data.length} records`);
  console.log(`   ✓ orgs-and-networks.json: ${orgs.organizations.length} orgs, ${orgs.networks.length} networks`);
  
  // Load optional enrichment files
  console.log('');
  console.log('📖 Loading enrichment files (optional)...');
  
  const descriptions = loadJSONOptional(dataDir, 'org-descriptions.json');
  if (descriptions) {
    const withDesc = Object.values(descriptions.descriptions || {}).filter(d => d.description).length;
    console.log(`   ✓ org-descriptions.json: ${withDesc} descriptions`);
  } else {
    console.log(`   ⚠️  org-descriptions.json: not found (skipping)`);
  }
  
  const coords = loadJSONOptional(dataDir, 'county-coordinates.json');
  if (coords) {
    console.log(`   ✓ county-coordinates.json: ${coords.metadata?.countyCount || 0} counties`);
  } else {
    console.log(`   ⚠️  county-coordinates.json: not found (skipping)`);
  }
  
  // Build merged structure
  console.log('');
  console.log('🔄 Merging data...');
  
  // Calculate national totals
  const national = calculateNationalTotals(afcars.data);
  console.log(`   ✓ National totals: ${Object.keys(national).length} years`);
  
  // Build state data (includes coordinates if available)
  const countyToRegionMappings = metrics.countyToRegionMappings || {};
  const states = buildStates(afcars.data, sources.data, metrics.data, coords, countyToRegionMappings);
  const stateCount = Object.keys(states).length;
  const totalCounties = Object.values(states).reduce((sum, s) => sum + s.counties.length, 0);
  console.log(`   ✓ States: ${stateCount}`);
  console.log(`   ✓ Total county records: ${totalCounties}`);
  
  // Count coordinates added
  let withCoords = 0;
  for (const state of Object.values(states)) {
    for (const county of state.counties) {
      if (county.coordinates) withCoords++;
    }
  }
  if (coords) {
    console.log(`   ✓ Counties with coordinates: ${withCoords}`);
  }
  
  // Attach church engagement (optional input)
  const churchEngagement = loadJSONOptional(dataDir, 'church-engagement.json');
  const churchStats = mergeChurchEngagement(states, churchEngagement, countyToRegionMappings);
  if (churchEngagement) {
    console.log(`   ✓ County records with church engagement: ${churchStats.matchedRecords}`);
    if (churchStats.unmatched.length) {
      console.log(`   ⚠️  Church engagement counties with no matching county record (${churchStats.unmatched.length}): ${churchStats.unmatched.join('; ')}`);
    }
  } else {
    console.log(`   ⚠️  church-engagement.json: not found (skipping)`);
  }

  // Merge descriptions into organizations
  const descMerged = mergeDescriptions(orgs.organizations, descriptions);
  if (descriptions) {
    console.log(`   ✓ Organizations with descriptions: ${descMerged}`);
  }
  
  // Build output
  const output = {
    metadata: {
      generated: new Date().toISOString(),
      sources: {
        afcars: afcars.metadata,
        sources: sources.metadata,
        metrics: metrics.metadata,
        organizations: orgs.metadata
      },
      enrichment: {
        descriptions: descriptions ? {
          source: 'org-descriptions.json',
          merged: descMerged
        } : null,
        coordinates: coords ? {
          source: 'county-coordinates.json',
          merged: withCoords
        } : null,
        churchEngagement: churchEngagement ? {
          source: 'church-engagement.json',
          year: churchEngagement.metadata?.year || null,
          puzzlePieces: churchEngagement.metadata?.puzzlePieces || [],
          matchedRecords: churchStats.matchedRecords,
          unmatched: churchStats.unmatched
        } : null
      },
      counts: {
        states: stateCount,
        countyRecords: totalCounties,
        countiesWithCoordinates: withCoords,
        organizations: orgs.organizations.length,
        organizationsWithDescriptions: descMerged,
        networks: orgs.networks.length
      }
    },
    national: national,
    states: states,
    organizations: orgs.organizations,
    networks: orgs.networks
  };
  
  // Statistics
  console.log('');
  console.log('📋 Summary:');
  console.log(`   National years: ${Object.keys(national).join(', ')}`);
  console.log(`   States: ${stateCount}`);
  console.log(`   County/region records: ${totalCounties}`);
  console.log(`   Organizations: ${orgs.organizations.length}`);
  console.log(`   Networks: ${orgs.networks.length}`);
  
  // Sample verification
  const tx = states['TX'];
  if (tx) {
    console.log('');
    console.log('✅ Verification (Texas):');
    console.log(`   AFCARS 2023 children in care: ${tx.afcars[2023]?.childrenInCare?.toLocaleString() || 'N/A'}`);
    console.log(`   AFCARS 2023 licensed homes: ${tx.afcars[2023]?.licensedHomes?.toLocaleString() || 'N/A'}`);
    console.log(`   County records: ${tx.counties.length}`);
    console.log(`   Source date: ${tx.source?.dataDate || 'N/A'}`);
    const txWithCoords = tx.counties.filter(c => c.coordinates).length;
    console.log(`   Counties with coordinates: ${txWithCoords}`);
  }
  
  // National verification
  const nat2023 = national[2023];
  if (nat2023) {
    console.log('');
    console.log('✅ Verification (National 2023):');
    console.log(`   Children in care: ${nat2023.childrenInCare?.toLocaleString() || 'N/A'}`);
    console.log(`   Licensed homes: ${nat2023.licensedHomes?.toLocaleString() || 'N/A'}`);
  }
  
  // Write output
  console.log('');
  console.log('💾 Writing output...');
  fs.writeFileSync(outputPath, JSON.stringify(output, null, 2));
  
  const stats = fs.statSync(outputPath);
  const sizeMB = (stats.size / 1024 / 1024).toFixed(2);
  console.log(`   ✓ Saved: ${outputPath} (${sizeMB} MB)`);
  
  console.log('');
  console.log('═'.repeat(50));
  console.log('✅ Merge complete!');
}

// Main
const dataDir = process.argv[2] || DEFAULT_DATA_DIR;
const outputPath = process.argv[3] || DEFAULT_OUTPUT;

merge(dataDir, outputPath);