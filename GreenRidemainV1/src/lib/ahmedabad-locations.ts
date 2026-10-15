/**
 * Ahmedabad Comprehensive Location Dataset
 * Provides rich location intelligence with accurate coordinates, areas, and aliases
 * for campus commuting and city-wide ride sharing.
 */

export interface AhmedabadLocation {
  id: string;
  name: string;
  area: string;
  city: string;
  state: string;
  latitude: number;
  longitude: number;
  aliases: string[];
  isCampusPreset?: boolean;
}

export const AHMEDABAD_LOCATIONS: AhmedabadLocation[] = [
  // Campus & Educational Hubs
  {
    id: "lj-university",
    name: "LJ University",
    area: "L.J. College Road, Sarkhej-Sanand Circle",
    city: "Ahmedabad",
    state: "Gujarat",
    latitude: 22.9975,
    longitude: 72.4888,
    aliases: ["LJ Campus", "LJU", "LJ Institute", "Lok Jagruti Kendra", "LJ"],
    isCampusPreset: true,
  },
  {
    id: "lj-main-gate",
    name: "LJ Campus Main Gate",
    area: "L.J. College Road / Near Saket 2",
    city: "Ahmedabad",
    state: "Gujarat",
    latitude: 22.9975,
    longitude: 72.4888,
    aliases: ["LJ Gate 1", "Main Gate LJ", "Campus Entry", "LJ North Gate"],
    isCampusPreset: true,
  },
  {
    id: "lj-canteen",
    name: "LJ Canteen & Central Hub",
    area: "Central Campus",
    city: "Ahmedabad",
    state: "Gujarat",
    latitude: 22.9965,
    longitude: 72.4895,
    aliases: ["LJ Canteen", "Food Court LJ", "Central Canteen"],
    isCampusPreset: true,
  },
  {
    id: "lj-sanand-gate",
    name: "LJ Campus Sanand Circle Gate",
    area: "Sarkhej - Sanand Road",
    city: "Ahmedabad",
    state: "Gujarat",
    latitude: 22.9875,
    longitude: 72.4887,
    aliases: ["LJ South Gate", "Sanand Gate LJ", "Highway Gate"],
    isCampusPreset: true,
  },
  {
    id: "gujarat-university",
    name: "Gujarat University",
    area: "Navrangpura",
    city: "Ahmedabad",
    state: "Gujarat",
    latitude: 23.0360,
    longitude: 72.5450,
    aliases: ["GU Tower", "GU Campus", "University Tower"],
    isCampusPreset: true,
  },
  {
    id: "university-area",
    name: "University Area",
    area: "Navrangpura",
    city: "Ahmedabad",
    state: "Gujarat",
    latitude: 23.0350,
    longitude: 72.5460,
    aliases: ["Gujarat University Area", "Navrangpura University Zone"],
  },
  {
    id: "hl-college",
    name: "HL College",
    area: "Navrangpura",
    city: "Ahmedabad",
    state: "Gujarat",
    latitude: 23.0370,
    longitude: 72.5500,
    aliases: ["HL College of Commerce", "HLIC", "H.L."],
    isCampusPreset: true,
  },
  {
    id: "cept-university",
    name: "CEPT University",
    area: "Navrangpura",
    city: "Ahmedabad",
    state: "Gujarat",
    latitude: 23.0380,
    longitude: 72.5480,
    aliases: ["CEPT", "Centre for Environmental Planning and Technology"],
    isCampusPreset: true,
  },
  {
    id: "iim-ahmedabad",
    name: "IIM Ahmedabad",
    area: "Vastrapur",
    city: "Ahmedabad",
    state: "Gujarat",
    latitude: 23.0310,
    longitude: 72.5310,
    aliases: ["IIMA", "Indian Institute of Management Ahmedabad", "IIM Old Campus", "IIM New Campus"],
    isCampusPreset: true,
  },

  // Western Corridor & SG Highway
  {
    id: "sg-highway",
    name: "SG Highway",
    area: "Bodakdev",
    city: "Ahmedabad",
    state: "Gujarat",
    latitude: 23.0373,
    longitude: 72.5074,
    aliases: ["Sarkhej Gandhinagar Highway", "SG Road"],
  },
  {
    id: "iscon",
    name: "Iscon Cross Roads",
    area: "SG Highway",
    city: "Ahmedabad",
    state: "Gujarat",
    latitude: 23.0270,
    longitude: 72.5120,
    aliases: ["Iscon Circle", "Iscon Mega Mall", "Iscon Temple SG Highway"],
    isCampusPreset: true,
  },
  {
    id: "pakwan",
    name: "Pakwan Cross Roads",
    area: "Bodakdev / SG Highway",
    city: "Ahmedabad",
    state: "Gujarat",
    latitude: 23.0380,
    longitude: 72.5180,
    aliases: ["Pakwan Circle", "Pakwan Dining Hall", "Sindhu Bhavan Entry"],
    isCampusPreset: true,
  },
  {
    id: "prahlad-nagar",
    name: "Prahlad Nagar",
    area: "Vejalpur",
    city: "Ahmedabad",
    state: "Gujarat",
    latitude: 23.0120,
    longitude: 72.5090,
    aliases: ["Prahladnagar", "Prahlad Nagar Corporate Road", "PN Garden"],
    isCampusPreset: true,
  },
  {
    id: "prahlad-nagar-garden",
    name: "Prahlad Nagar Garden",
    area: "Prahlad Nagar",
    city: "Ahmedabad",
    state: "Gujarat",
    latitude: 23.0120,
    longitude: 72.5090,
    aliases: ["PN Garden Circle", "AUDA Garden Prahlad Nagar"],
    isCampusPreset: true,
  },
  {
    id: "satellite",
    name: "Satellite",
    area: "Satellite",
    city: "Ahmedabad",
    state: "Gujarat",
    latitude: 23.0240,
    longitude: 72.5320,
    aliases: ["Satellite Area", "Ramdevnagar", "Star Bazaar Satellite"],
    isCampusPreset: true,
  },
  {
    id: "shivranjani",
    name: "Shivranjani",
    area: "Satellite",
    city: "Ahmedabad",
    state: "Gujarat",
    latitude: 23.0240,
    longitude: 72.5320,
    aliases: ["Shivranjani Cross Roads", "Shivranjani Circle", "Satellite Shivranjani"],
    isCampusPreset: true,
  },
  {
    id: "vastrapur",
    name: "Vastrapur",
    area: "Vastrapur",
    city: "Ahmedabad",
    state: "Gujarat",
    latitude: 23.0350,
    longitude: 72.5290,
    aliases: ["Vastrapur Lake", "Alpha One Mall", "Ahmedabad One Mall", "Vastrapur Gam"],
  },
  {
    id: "bodakdev",
    name: "Bodakdev",
    area: "Bodakdev",
    city: "Ahmedabad",
    state: "Gujarat",
    latitude: 23.0390,
    longitude: 72.5150,
    aliases: ["Judges Bungalow", "Bodakdev Circle"],
  },
  {
    id: "thaltej",
    name: "Thaltej",
    area: "Thaltej",
    city: "Ahmedabad",
    state: "Gujarat",
    latitude: 23.0500,
    longitude: 72.5170,
    aliases: ["Thaltej Cross Roads", "Thaltej Metro", "Acropolis Mall Thaltej"],
  },
  {
    id: "science-city",
    name: "Science City",
    area: "Sola / Science City Road",
    city: "Ahmedabad",
    state: "Gujarat",
    latitude: 23.0780,
    longitude: 72.4980,
    aliases: ["Science City Road", "Gujarat Science City", "Science City Circle"],
  },
  {
    id: "sola",
    name: "Sola",
    area: "Sola",
    city: "Ahmedabad",
    state: "Gujarat",
    latitude: 23.0720,
    longitude: 72.5250,
    aliases: ["Sola Civil Hospital", "Sola Bridge", "Sola Bhagwat"],
  },
  {
    id: "bopal",
    name: "Bopal",
    area: "Bopal",
    city: "Ahmedabad",
    state: "Gujarat",
    latitude: 23.0340,
    longitude: 72.4640,
    aliases: ["Bopal Circle", "Bopal Ring Road", "TRP Mall Bopal"],
  },
  {
    id: "south-bopal",
    name: "South Bopal",
    area: "South Bopal",
    city: "Ahmedabad",
    state: "Gujarat",
    latitude: 23.0180,
    longitude: 72.4700,
    aliases: ["SoBo", "South Bopal Garden", "Gala Gymkhana Road"],
  },
  {
    id: "jodhpur",
    name: "Jodhpur",
    area: "Satellite / Jodhpur",
    city: "Ahmedabad",
    state: "Gujarat",
    latitude: 23.0200,
    longitude: 72.5200,
    aliases: ["Jodhpur Village", "Jodhpur Gam", "Jodhpur Cross Roads"],
  },
  {
    id: "gurukul",
    name: "Gurukul",
    area: "Memnagar",
    city: "Ahmedabad",
    state: "Gujarat",
    latitude: 23.0470,
    longitude: 72.5300,
    aliases: ["Gurukul Road", "Swaminarayan Gurukul", "Nilkanth Mahadev Gurukul"],
  },

  // Northern Ahmedabad
  {
    id: "gota",
    name: "Gota",
    area: "Gota",
    city: "Ahmedabad",
    state: "Gujarat",
    latitude: 23.1020,
    longitude: 72.5380,
    aliases: ["Gota Cross Roads", "Gota Bridge", "Gota SG Highway"],
    isCampusPreset: true,
  },
  {
    id: "gota-vasantnagar",
    name: "Gota / Vasant Nagar Township",
    area: "Gota",
    city: "Ahmedabad",
    state: "Gujarat",
    latitude: 23.1050,
    longitude: 72.5360,
    aliases: ["Vasant Nagar", "Vasantnagar Gota"],
    isCampusPreset: true,
  },
  {
    id: "chandkheda",
    name: "Chandkheda",
    area: "Chandkheda",
    city: "Ahmedabad",
    state: "Gujarat",
    latitude: 23.1150,
    longitude: 72.5850,
    aliases: ["Chandkheda Gam", "Chandkheda Railway Station", "Visat Circle"],
  },
  {
    id: "motera",
    name: "Motera",
    area: "Motera",
    city: "Ahmedabad",
    state: "Gujarat",
    latitude: 23.0910,
    longitude: 72.5970,
    aliases: ["Narendra Modi Stadium", "Motera Stadium", "Motera Gam"],
  },
  {
    id: "sabarmati",
    name: "Sabarmati",
    area: "Sabarmati",
    city: "Ahmedabad",
    state: "Gujarat",
    latitude: 23.0850,
    longitude: 72.5860,
    aliases: ["Sabarmati Railway Station", "Sabarmati Ashram", "D-Cabin"],
  },
  {
    id: "ranip",
    name: "Ranip",
    area: "Ranip",
    city: "Ahmedabad",
    state: "Gujarat",
    latitude: 23.0760,
    longitude: 72.5750,
    aliases: ["Ranip Bus Terminal", "Ranip Cross Roads", "RTO Circle Ranip"],
  },
  {
    id: "chandlodia",
    name: "Chandlodia",
    area: "Chandlodia",
    city: "Ahmedabad",
    state: "Gujarat",
    latitude: 23.0760,
    longitude: 72.5400,
    aliases: ["Chandlodiya", "Chandlodia Railway Station"],
  },

  // Central Ahmedabad & Institutional
  {
    id: "navrangpura",
    name: "Navrangpura",
    area: "Navrangpura",
    city: "Ahmedabad",
    state: "Gujarat",
    latitude: 23.0370,
    longitude: 72.5520,
    aliases: ["Navrangpura Bus Stand", "Mithakhali", "St. Xavier's Corner"],
  },
  {
    id: "commerce-six",
    name: "Commerce Six Roads",
    area: "Navrangpura",
    city: "Ahmedabad",
    state: "Gujarat",
    latitude: 23.0370,
    longitude: 72.5520,
    aliases: ["Commerce Six Roads / Navrangpura", "Commerce Char Rasta"],
    isCampusPreset: true,
  },
  {
    id: "cg-road",
    name: "CG Road",
    area: "Navrangpura / Ellis Bridge",
    city: "Ahmedabad",
    state: "Gujarat",
    latitude: 23.0300,
    longitude: 72.5570,
    aliases: ["C.G. Road", "Chimanlal Girdharlal Road", "Swastik Cross Road"],
  },
  {
    id: "ashram-road",
    name: "Ashram Road",
    area: "Usmanpura / Ellis Bridge",
    city: "Ahmedabad",
    state: "Gujarat",
    latitude: 23.0320,
    longitude: 72.5710,
    aliases: ["Ashram Rd", "Town Hall Ashram Road", "Income Tax Ashram Road"],
  },
  {
    id: "income-tax",
    name: "Income Tax",
    area: "Ashram Road",
    city: "Ahmedabad",
    state: "Gujarat",
    latitude: 23.0410,
    longitude: 72.5720,
    aliases: ["Income Tax Circle", "Income Tax Office", "Gandhi Bridge Income Tax"],
  },
  {
    id: "naranpura",
    name: "Naranpura",
    area: "Naranpura",
    city: "Ahmedabad",
    state: "Gujarat",
    latitude: 23.0520,
    longitude: 72.5540,
    aliases: ["Naranpura Cross Roads", "Ankur Cross Roads", "Naranpura Gam"],
  },
  {
    id: "memnagar",
    name: "Memnagar",
    area: "Memnagar",
    city: "Ahmedabad",
    state: "Gujarat",
    latitude: 23.0510,
    longitude: 72.5350,
    aliases: ["Memnagar Subhash Chowk", "Subhash Chowk", "Sterling Hospital"],
  },
  {
    id: "ambawadi",
    name: "Ambawadi",
    area: "Ambawadi",
    city: "Ahmedabad",
    state: "Gujarat",
    latitude: 23.0200,
    longitude: 72.5500,
    aliases: ["Ambawadi Circle", "Polytechnic Ambawadi", "Panjrapole"],
  },
  {
    id: "paldi",
    name: "Paldi",
    area: "Paldi",
    city: "Ahmedabad",
    state: "Gujarat",
    latitude: 23.0150,
    longitude: 72.5660,
    aliases: ["Paldi Cross Roads", "NID Paldi", "Mahalaxmi Cross Road"],
  },
  {
    id: "ellis-bridge",
    name: "Ellis Bridge",
    area: "Ellis Bridge",
    city: "Ahmedabad",
    state: "Gujarat",
    latitude: 23.0230,
    longitude: 72.5720,
    aliases: ["Ellisbridge", "Town Hall", "VS Hospital"],
  },
  {
    id: "law-garden",
    name: "Law Garden",
    area: "Ellis Bridge",
    city: "Ahmedabad",
    state: "Gujarat",
    latitude: 23.0250,
    longitude: 72.5600,
    aliases: ["Law Garden Market", "Happy Street Law Garden"],
  },

  // Walled City & Historic Core
  {
    id: "kalupur",
    name: "Kalupur",
    area: "Old City",
    city: "Ahmedabad",
    state: "Gujarat",
    latitude: 23.0260,
    longitude: 72.5990,
    aliases: ["Kalupur Railway Station", "Ahmedabad Junction", "Kalupur Circle"],
  },
  {
    id: "ahmedabad-railway-station",
    name: "Ahmedabad Railway Station",
    area: "Kalupur",
    city: "Ahmedabad",
    state: "Gujarat",
    latitude: 23.0260,
    longitude: 72.5990,
    aliases: ["ADI Station", "Kalupur Central Station", "Ahmedabad Junction"],
  },
  {
    id: "geeta-mandir",
    name: "Geeta Mandir",
    area: "Geeta Mandir",
    city: "Ahmedabad",
    state: "Gujarat",
    latitude: 23.0130,
    longitude: 72.5880,
    aliases: ["Geeta Mandir Bus Station", "Central Bus Stand GSRTC", "Gita Mandir"],
  },
  {
    id: "lal-darwaja",
    name: "Lal Darwaja",
    area: "Old City",
    city: "Ahmedabad",
    state: "Gujarat",
    latitude: 23.0240,
    longitude: 72.5810,
    aliases: ["Lal Darwaza", "Lal Darwaja AMTS Terminal", "Bhadra Plaza"],
  },
  {
    id: "relief-road",
    name: "Relief Road",
    area: "Old City",
    city: "Ahmedabad",
    state: "Gujarat",
    latitude: 23.0280,
    longitude: 72.5850,
    aliases: ["Relief Cinema", "Tilak Road"],
  },
  {
    id: "dariapur",
    name: "Dariapur",
    area: "Old City",
    city: "Ahmedabad",
    state: "Gujarat",
    latitude: 23.0320,
    longitude: 72.5900,
    aliases: ["Dariyapur Gate", "Dariapur Char Rasta"],
  },
  {
    id: "shahibaug",
    name: "Shahibaug",
    area: "Shahibaug",
    city: "Ahmedabad",
    state: "Gujarat",
    latitude: 23.0560,
    longitude: 72.5950,
    aliases: ["Shahibaug Underpass", "Cantonment Shahibaug", "Camp Ahmedabad"],
  },

  // Eastern Ahmedabad
  {
    id: "bapunagar",
    name: "Bapunagar",
    area: "Bapunagar",
    city: "Ahmedabad",
    state: "Gujarat",
    latitude: 23.0420,
    longitude: 72.6310,
    aliases: ["Bapunagar Cross Roads", "India Colony Bapunagar", "Bapunagar BRTS"],
  },
  {
    id: "maninagar",
    name: "Maninagar",
    area: "Maninagar",
    city: "Ahmedabad",
    state: "Gujarat",
    latitude: 22.9980,
    longitude: 72.6020,
    aliases: ["Maninagar Railway Station", "Maninagar Cross Roads", "Rambaug Maninagar"],
    isCampusPreset: true,
  },
  {
    id: "naroda",
    name: "Naroda",
    area: "Naroda",
    city: "Ahmedabad",
    state: "Gujarat",
    latitude: 23.0670,
    longitude: 72.6580,
    aliases: ["Naroda Patiya", "Naroda GIDC", "Naroda Bethak"],
  },
  {
    id: "nikol",
    name: "Nikol",
    area: "Nikol",
    city: "Ahmedabad",
    state: "Gujarat",
    latitude: 23.0450,
    longitude: 72.6680,
    aliases: ["Nikol Gam", "Nikol Ring Road", "Raspan Cross Roads"],
  },
  {
    id: "vastral",
    name: "Vastral",
    area: "Vastral",
    city: "Ahmedabad",
    state: "Gujarat",
    latitude: 23.0040,
    longitude: 72.6580,
    aliases: ["Vastral Gam", "Vastral Metro Station", "Vastral Ring Road"],
  },
  {
    id: "odhav",
    name: "Odhav",
    area: "Odhav",
    city: "Ahmedabad",
    state: "Gujarat",
    latitude: 23.0220,
    longitude: 72.6650,
    aliases: ["Odhav Ring Road", "Odhav GIDC", "Odhav Circle"],
  },
  {
    id: "rakhial",
    name: "Rakhial",
    area: "Rakhial",
    city: "Ahmedabad",
    state: "Gujarat",
    latitude: 23.0250,
    longitude: 72.6230,
    aliases: ["Rakhial Cross Roads", "Rakhial Metro Station", "Ajit Mill"],
  },
  {
    id: "saraspur",
    name: "Saraspur",
    area: "Saraspur",
    city: "Ahmedabad",
    state: "Gujarat",
    latitude: 23.0300,
    longitude: 72.6150,
    aliases: ["Saraspur Char Rasta", "Shardaben Hospital"],
  },

  // Southern & Industrial Zones
  {
    id: "sarkhej",
    name: "Sarkhej",
    area: "Sarkhej",
    city: "Ahmedabad",
    state: "Gujarat",
    latitude: 22.9850,
    longitude: 72.4980,
    aliases: ["Sarkhej Roza", "Sanand Cross Roads", "Ujala Circle"],
  },
  {
    id: "narol",
    name: "Narol",
    area: "Narol",
    city: "Ahmedabad",
    state: "Gujarat",
    latitude: 22.9750,
    longitude: 72.6010,
    aliases: ["Narol Circle", "Narol Cross Roads", "Narol Highway"],
  },
  {
    id: "vatva",
    name: "Vatva",
    area: "Vatva",
    city: "Ahmedabad",
    state: "Gujarat",
    latitude: 22.9650,
    longitude: 72.6250,
    aliases: ["Vatva GIDC", "Vatva Railway Station", "Vatva Gam"],
  },
  {
    id: "kankaria",
    name: "Kankaria",
    area: "Maninagar",
    city: "Ahmedabad",
    state: "Gujarat",
    latitude: 23.0060,
    longitude: 72.6000,
    aliases: ["Kankaria Lake", "Kankaria Gate 1", "Balvatika Kankaria"],
  },
  {
    id: "ctm",
    name: "CTM",
    area: "Amraiwadi",
    city: "Ahmedabad",
    state: "Gujarat",
    latitude: 22.9920,
    longitude: 72.6320,
    aliases: ["CTM Cross Roads", "Expressway Start CTM", "CTM BRTS"],
  },

  // Airport & Transit
  {
    id: "airport",
    name: "Ahmedabad Airport",
    area: "Hansol",
    city: "Ahmedabad",
    state: "Gujarat",
    latitude: 23.0770,
    longitude: 72.6270,
    aliases: ["SVPI Airport", "Sardar Vallabhbhai Patel International Airport", "Airport Terminal 1", "Airport Terminal 2"],
    isCampusPreset: true,
  },
];

/**
 * Searches Ahmedabad locations using fuzzy/substring ranking.
 */
export function searchAhmedabadLocations(
  query: string,
  limit = 8
): AhmedabadLocation[] {
  if (!query || !query.trim()) {
    // Return top campus presets when query is blank
    return AHMEDABAD_LOCATIONS.filter((l) => l.isCampusPreset).slice(0, limit);
  }

  const q = query.toLowerCase().trim();
  const scored: Array<{ location: AhmedabadLocation; score: number }> = [];

  for (const loc of AHMEDABAD_LOCATIONS) {
    const nameLower = loc.name.toLowerCase();
    const areaLower = loc.area.toLowerCase();
    const idLower = loc.id.toLowerCase();
    let score = 0;

    if (nameLower === q) {
      score += 120;
    } else if (nameLower.startsWith(q)) {
      score += 90;
    } else if (nameLower.includes(` ${q}`)) {
      score += 70;
    } else if (nameLower.includes(q)) {
      score += 50;
    }

    if (idLower === q || idLower.startsWith(q)) {
      score += 40;
    }

    if (areaLower.startsWith(q)) {
      score += 35;
    } else if (areaLower.includes(q)) {
      score += 25;
    }

    for (const alias of loc.aliases) {
      const aliasLower = alias.toLowerCase();
      if (aliasLower === q) {
        score = Math.max(score, 100);
      } else if (aliasLower.startsWith(q)) {
        score = Math.max(score, 80);
      } else if (aliasLower.includes(q)) {
        score = Math.max(score, 45);
      }
    }

    // Special cases like "lj" or "sg"
    if (q === "lj" && (loc.id.includes("lj") || nameLower.includes("lj"))) {
      score += 60;
    }
    if (q === "sg" && (loc.id.includes("sg") || nameLower.includes("sg"))) {
      score += 60;
    }

    if (loc.isCampusPreset) {
      score += 5;
    }

    if (score > 0) {
      scored.push({ location: loc, score });
    }
  }

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, limit).map((s) => s.location);
}

/**
 * Returns nearest Ahmedabad location to coordinates.
 */
export function getNearestAhmedabadLocation(
  lat: number,
  lng: number
): { location: AhmedabadLocation; distanceMeters: number } | null {
  if (isNaN(lat) || isNaN(lng)) return null;

  let nearest: AhmedabadLocation = AHMEDABAD_LOCATIONS[0];
  let minDistance = Infinity;

  for (const loc of AHMEDABAD_LOCATIONS) {
    const dist = calculateHaversineDistanceMeters(lat, lng, loc.latitude, loc.longitude);
    if (dist < minDistance) {
      minDistance = dist;
      nearest = loc;
    }
  }

  return { location: nearest, distanceMeters: minDistance };
}

/**
 * Great-circle distance between two coordinate pairs in meters.
 */
export function calculateHaversineDistanceMeters(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const R = 6371000; // Earth radius in meters
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

/**
 * Snaps GPS coordinates to a known landmark if within radius, otherwise formats generic label.
 */
export function snapOrFormatGpsLocation(
  lat: number,
  lng: number,
  maxSnapMeters = 400
): { label: string; latitude: number; longitude: number; isSnapped: boolean } {
  const nearest = getNearestAhmedabadLocation(lat, lng);
  if (nearest && nearest.distanceMeters <= maxSnapMeters) {
    return {
      label: `${nearest.location.name}, Ahmedabad`,
      latitude: Number(lat.toFixed(6)),
      longitude: Number(lng.toFixed(6)),
      isSnapped: true,
    };
  }

  return {
    label: `Current Location (${lat.toFixed(5)}, ${lng.toFixed(5)})`,
    latitude: Number(lat.toFixed(6)),
    longitude: Number(lng.toFixed(6)),
    isSnapped: false,
  };
}

/**
 * Looks up a location by exact or fuzzy string match in the dataset.
 */
export function findMatchingAhmedabadLocation(
  text: string
): (AhmedabadLocation & { fullAddress: string }) | null {
  if (!text || !text.trim()) return null;
  const results = searchAhmedabadLocations(text, 1);
  if (!results.length) return null;
  const loc = results[0];
  return {
    ...loc,
    fullAddress: `${loc.name}, ${loc.area ? loc.area + ", " : ""}${loc.city}`,
  };
}
