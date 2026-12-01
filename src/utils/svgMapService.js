import * as topojson from 'topojson-client';
import { geoMercator, geoNaturalEarth1, geoPath } from 'd3-geo';

// Cache GeoJSON feature collections & dynamic point lists
let cachedIndiaFeatures = null;
let cachedWorldFeatures = null;
let cachedPhysFeatures = null;
let cachedIndianCities = null;
let cachedIndianTouristPlaces = null;

const pendingPackLoads = {};

async function loadIndiaFeatures() {
  if (cachedIndiaFeatures) return cachedIndiaFeatures;
  if (!pendingPackLoads.india) {
    pendingPackLoads.india = import('../data/maps/maps_india.js').then((mod) => {
      const topo = mod.default || mod;
      cachedIndiaFeatures = topojson.feature(topo, topo.objects.f).features.map((f, i) => ({
        ...f,
        id: `india-${i}`
      }));
      return cachedIndiaFeatures;
    });
  }
  return pendingPackLoads.india;
}

async function loadWorldFeatures() {
  if (cachedWorldFeatures) return cachedWorldFeatures;
  if (!pendingPackLoads.world) {
    pendingPackLoads.world = import('../data/maps/maps_world.js').then((mod) => {
      const topo = mod.default || mod;
      cachedWorldFeatures = topojson.feature(topo, topo.objects.f).features.map((f, i) => ({
        ...f,
        id: `world-${i}`
      }));
      return cachedWorldFeatures;
    });
  }
  return pendingPackLoads.world;
}

async function loadPhysFeatures() {
  if (cachedPhysFeatures) return cachedPhysFeatures;
  if (!pendingPackLoads.phys) {
    pendingPackLoads.phys = import('../data/maps/maps_phys.js').then((mod) => {
      const topo = mod.default || mod;
      cachedPhysFeatures = topojson.feature(topo, topo.objects.f).features.map((f, i) => ({
        ...f,
        id: `phys-${i}`
      }));
      return cachedPhysFeatures;
    });
  }
  return pendingPackLoads.phys;
}

async function loadIndianCities() {
  if (cachedIndianCities) return cachedIndianCities;
  if (!pendingPackLoads.cities) {
    pendingPackLoads.cities = import('../data/maps/indian_cities_data.js').then((mod) => {
      cachedIndianCities = mod.INDIAN_CITIES || [];
      return cachedIndianCities;
    });
  }
  return pendingPackLoads.cities;
}

async function loadIndianTouristPlaces() {
  if (cachedIndianTouristPlaces) return cachedIndianTouristPlaces;
  if (!pendingPackLoads.tourist) {
    pendingPackLoads.tourist = import('../data/maps/indian_tourist_places_data.js').then((mod) => {
      cachedIndianTouristPlaces = mod.INDIAN_TOURIST_PLACES || [];
      return cachedIndianTouristPlaces;
    });
  }
  return pendingPackLoads.tourist;
}

export const CATEGORY_DEFINITIONS = [
  {
    id: 'india-states',
    pack: 'india',
    name: 'India: states and union territories',
    singular: 'state or union territory',
    icon: '🇮🇳'
  },
  {
    id: 'india-cities',
    pack: 'india-cities',
    name: 'India: Major Cities (60+)',
    singular: 'city',
    icon: '🏙️'
  },
  {
    id: 'india-tourist',
    pack: 'india-tourist',
    name: 'India: Famous Tourist Places (60+)',
    singular: 'tourist place or heritage site',
    icon: '🏛️'
  },
  {
    id: 'countries-world',
    pack: 'world',
    name: 'Countries of the world',
    singular: 'country',
    icon: '🌍'
  },
  {
    id: 'mountain-ranges',
    pack: 'mountains',
    name: 'Mountain ranges',
    singular: 'mountain range',
    icon: '🏔️'
  },
  {
    id: 'oceans-seas-lakes',
    pack: 'water',
    name: 'Oceans, seas and lakes',
    singular: 'ocean, sea or lake',
    icon: '🌊'
  },
  {
    id: 'deserts',
    pack: 'deserts',
    name: 'Deserts',
    singular: 'desert',
    icon: '🏜️'
  },
  {
    id: 'grasslands-plains',
    pack: 'grasslands',
    name: 'Grasslands and plains',
    singular: 'grassland or plain',
    icon: '🌾'
  },
  {
    id: 'plateaus-basins',
    pack: 'plateaus',
    name: 'Plateaus and basins',
    singular: 'plateau or basin',
    icon: '⛰️'
  }
];

export function getCategoryDefinition(catId) {
  const norm = (catId || '').toLowerCase().trim();

  // India Cities
  if (norm.includes('cit') || norm === 'india-cities' || norm === 'indian-cities') {
    return CATEGORY_DEFINITIONS.find(c => c.id === 'india-cities');
  }

  // India Tourist Places & Landmarks
  if (norm.includes('tourist') || norm.includes('heritage') || norm === 'india-tourist') {
    return CATEGORY_DEFINITIONS.find(c => c.id === 'india-tourist');
  }

  // World Countries / Capitals / Wonders / World
  if (
    norm.includes('countr') ||
    norm.includes('world') ||
    norm.includes('capital') ||
    norm.includes('wonder') ||
    norm === 'countries' ||
    norm === 'countries-world' ||
    norm === 'global'
  ) {
    return CATEGORY_DEFINITIONS.find(c => c.id === 'countries-world');
  }

  // Mountain Ranges
  if (norm.includes('mount') || norm === 'mountains' || norm === 'mountain-ranges') {
    return CATEGORY_DEFINITIONS.find(c => c.id === 'mountain-ranges');
  }

  // Oceans, Seas & Lakes
  if (
    norm.includes('ocean') ||
    norm.includes('sea') ||
    norm.includes('lake') ||
    norm.includes('water') ||
    norm === 'oceans-seas' ||
    norm === 'oceans-seas-lakes'
  ) {
    return CATEGORY_DEFINITIONS.find(c => c.id === 'oceans-seas-lakes');
  }

  // Deserts
  if (norm.includes('desert') || norm === 'deserts') {
    return CATEGORY_DEFINITIONS.find(c => c.id === 'deserts');
  }

  // Grasslands and Plains
  if (norm.includes('grass') || norm.includes('plain') || norm === 'grasslands' || norm === 'grasslands-plains') {
    return CATEGORY_DEFINITIONS.find(c => c.id === 'grasslands-plains');
  }

  // Plateaus and Basins
  if (norm.includes('plateau') || norm.includes('basin') || norm === 'plateaus' || norm === 'plateaus-basins') {
    return CATEGORY_DEFINITIONS.find(c => c.id === 'plateaus-basins');
  }

  // India States
  if (norm.includes('india') || norm.includes('state') || norm === 'india-states') {
    return CATEGORY_DEFINITIONS.find(c => c.id === 'india-states');
  }

  return (
    CATEGORY_DEFINITIONS.find(
      c => c.id === norm || c.pack === norm || norm.includes(c.pack)
    ) || CATEGORY_DEFINITIONS[0]
  );
}

export async function ensureMapPackLoaded(catId) {
  const cat = getCategoryDefinition(catId);
  if (cat.pack === 'india') {
    await loadIndiaFeatures();
  } else if (cat.pack === 'india-cities') {
    await Promise.all([loadIndiaFeatures(), loadIndianCities()]);
  } else if (cat.pack === 'india-tourist') {
    await Promise.all([loadIndiaFeatures(), loadIndianTouristPlaces()]);
  } else if (cat.pack === 'world') {
    await loadWorldFeatures();
  } else {
    await Promise.all([loadWorldFeatures(), loadPhysFeatures()]);
  }
}

export async function loadMapData(catId) {
  await ensureMapPackLoaded(catId);
  return getMapData(catId);
}

export async function loadRandomQuestionsForCategory(catId, count = 10) {
  await ensureMapPackLoaded(catId);
  return getRandomQuestionsForCategory(catId, count);
}

export async function detectIndiaCategoryFromLocations(locs = []) {
  const [cities, touristPlaces] = await Promise.all([
    loadIndianCities(),
    loadIndianTouristPlaces()
  ]);
  const isCities = locs.some(l =>
    cities.some(c => c.name.toLowerCase() === (l.name || l.prompt || '').toLowerCase())
  );
  if (isCities) return 'india-cities';
  const isTourist = locs.some(l =>
    touristPlaces.some(tp => tp.name.toLowerCase() === (l.name || l.prompt || '').toLowerCase())
  );
  return isTourist ? 'india-tourist' : 'india-states';
}

export function getMapData(catId) {
  const cat = getCategoryDefinition(catId);
  const indiaFeatures = cachedIndiaFeatures || [];
  const worldFeatures = cachedWorldFeatures || [];
  const physFeatures = cachedPhysFeatures || [];
  const cities = cachedIndianCities || [];
  const touristPlaces = cachedIndianTouristPlaces || [];

  // 1. India States and Union Territories (Polygon regions)
  if (cat.pack === 'india') {
    const width = 540;
    const height = 580;
    const projection = indiaFeatures.length > 0
      ? geoMercator().fitExtent([[20, 20], [width - 20, height - 20]], { type: 'FeatureCollection', features: indiaFeatures })
      : geoMercator();
    const pathGen = geoPath(projection);

    return {
      def: cat,
      kind: 'india',
      base: indiaFeatures,
      targets: indiaFeatures,
      width,
      height,
      projection,
      pathGen
    };
  }

  // 2. India: 60+ Major Cities (Point targets on India map)
  if (cat.pack === 'india-cities') {
    const width = 540;
    const height = 580;
    const projection = indiaFeatures.length > 0
      ? geoMercator().fitExtent([[20, 20], [width - 20, height - 20]], { type: 'FeatureCollection', features: indiaFeatures })
      : geoMercator();
    const pathGen = geoPath(projection);

    const cityTargets = cities.map(c => ({
      type: 'Feature',
      id: c.id,
      geometry: {
        type: 'Point',
        coordinates: c.coordinates
      },
      properties: {
        ...c,
        subtitle: `${c.state} • ${c.region} India`
      }
    }));

    return {
      def: cat,
      kind: 'india-points',
      subType: 'cities',
      base: indiaFeatures,
      targets: cityTargets,
      width,
      height,
      projection,
      pathGen
    };
  }

  // 3. India: 60 Famous Tourist Places (Point targets on India map)
  if (cat.pack === 'india-tourist') {
    const width = 540;
    const height = 580;
    const projection = indiaFeatures.length > 0
      ? geoMercator().fitExtent([[20, 20], [width - 20, height - 20]], { type: 'FeatureCollection', features: indiaFeatures })
      : geoMercator();
    const pathGen = geoPath(projection);

    const touristTargets = touristPlaces.map(t => ({
      type: 'Feature',
      id: t.id,
      geometry: {
        type: 'Point',
        coordinates: t.coordinates
      },
      properties: {
        ...t,
        subtitle: `${t.location} • ${t.type}`
      }
    }));

    return {
      def: cat,
      kind: 'india-points',
      subType: 'tourist',
      base: indiaFeatures,
      targets: touristTargets,
      width,
      height,
      projection,
      pathGen
    };
  }

  // 4. World countries
  if (cat.pack === 'world') {
    const width = 960;
    const height = 500;
    const projection = geoNaturalEarth1().fitExtent(
      [[10, 10], [width - 10, height - 10]],
      { type: 'Sphere' }
    );
    const pathGen = geoPath(projection);

    return {
      def: cat,
      kind: 'world',
      base: worldFeatures,
      targets: worldFeatures,
      width,
      height,
      projection,
      pathGen
    };
  }

  // 5. Physical categories: mountains, water, deserts, grasslands, plateaus
  const physicalTargets = physFeatures.filter(f => f.properties.pack === cat.pack);
  const width = 960;
  const height = 500;
  const projection = geoNaturalEarth1().fitExtent(
    [[10, 10], [width - 10, height - 10]],
    { type: 'Sphere' }
  );
  const pathGen = geoPath(projection);

  return {
    def: cat,
    kind: 'phys',
    base: worldFeatures,
    targets: physicalTargets,
    width,
    height,
    projection,
    pathGen
  };
}

export function getRandomQuestionsForCategory(catId, count = 10) {
  const mapData = getMapData(catId);
  const pool = [...mapData.targets];
  // Shuffle
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, count);
}

export function generateMultipleChoiceOptions(targetFeature, pool, count = 4) {
  if (!targetFeature) return [];
  const targetName = targetFeature.properties?.name || 'Target';
  const targetRegion = targetFeature.properties?.region || targetFeature.properties?.continent;
  const targetType = targetFeature.properties?.type;

  let candidates = pool.filter(f => f.properties?.name !== targetName);

  // Smart distractor selection: prioritize same region or type
  if (targetRegion) {
    const sameRegion = candidates.filter(
      f => (f.properties?.region === targetRegion || f.properties?.continent === targetRegion)
    );
    if (sameRegion.length >= count - 1) {
      candidates = sameRegion;
    }
  } else if (targetType) {
    const sameType = candidates.filter(f => f.properties?.type === targetType);
    if (sameType.length >= count - 1) {
      candidates = sameType;
    }
  }

  // Shuffle candidates
  const shuffled = [...candidates].sort(() => Math.random() - 0.5);
  const distractors = shuffled.slice(0, count - 1).map(f => f.properties.name);

  // Combine and shuffle options
  const options = [targetName, ...distractors].sort(() => Math.random() - 0.5);
  return options.map(name => ({
    id: name,
    name,
    isCorrect: name === targetName
  }));
}
