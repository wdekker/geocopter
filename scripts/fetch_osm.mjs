import fs from 'fs';
import path from 'path';

const args = process.argv.slice(2);
const dryRun = args.includes('--dry-run');
const fileArg = args.find((arg) => !arg.startsWith('--'));
if (!fileArg) {
    console.error('Usage: node scripts/fetch_osm.mjs [--dry-run] <path/to/region.ts>');
    process.exit(1);
}

const filePath = path.resolve(fileArg);
if (!fs.existsSync(filePath)) {
    console.error(`File not found: ${filePath}`);
    process.exit(1);
}

let content = fs.readFileSync(filePath, 'utf-8');

const delay = (ms) => new Promise((res) => setTimeout(res, ms));
const USER_AGENT = 'GeoCopter-DataPipeline/1.0 (https://github.com/wdekker/geocopter)';

async function fetchWithRetry(url, options, maxRetries = 3) {
    for (let attempt = 0; attempt <= maxRetries; attempt++) {
        const res = await fetch(url, options);
        if (res.ok) return res;

        const retryable = res.status === 429 || (res.status >= 500 && res.status < 600);
        if (!retryable || attempt === maxRetries) {
            throw new Error(`HTTP ${res.status} ${res.statusText}`);
        }

        const retryAfterHeader = res.headers.get('retry-after');
        const retryAfterSec = retryAfterHeader ? Number(retryAfterHeader) : NaN;
        const waitMs =
            Number.isFinite(retryAfterSec) && retryAfterSec > 0 ? retryAfterSec * 1000 : 1500 * Math.pow(2, attempt);
        console.warn(`  -> HTTP ${res.status}, retrying in ${Math.round(waitMs)}ms (${attempt + 1}/${maxRetries})...`);
        await delay(waitMs);
    }
    throw new Error('Exhausted retries');
}

// Haversine distance in kilometers
function getDistanceKm(lat1, lon1, lat2, lon2) {
    const R = 6371; // Earth's radius in km
    const dLat = ((lat2 - lat1) * Math.PI) / 180;
    const dLon = ((lon2 - lon1) * Math.PI) / 180;
    const a =
        Math.sin(dLat / 2) * Math.sin(dLat / 2) +
        Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c;
}

// Douglas-Peucker simplification
function getSqSegDist(p, p1, p2) {
    let x = p1[0],
        y = p1[1];
    let dx = p2[0] - x,
        dy = p2[1] - y;
    if (dx !== 0 || dy !== 0) {
        let t = ((p[0] - x) * dx + (p[1] - y) * dy) / (dx * dx + dy * dy);
        if (t > 1) {
            x = p2[0];
            y = p2[1];
        } else if (t > 0) {
            x += dx * t;
            y += dy * t;
        }
    }
    dx = p[0] - x;
    dy = p[1] - y;
    return dx * dx + dy * dy;
}
function simplifyDPStep(points, first, last, sqTolerance, simplified) {
    let maxSqDist = sqTolerance,
        index = -1;
    for (let i = first + 1; i < last; i++) {
        let sqDist = getSqSegDist(points[i], points[first], points[last]);
        if (sqDist > maxSqDist) {
            index = i;
            maxSqDist = sqDist;
        }
    }
    if (maxSqDist > sqTolerance) {
        if (index - first > 1) simplifyDPStep(points, first, index, sqTolerance, simplified);
        simplified.push(points[index]);
        if (last - index > 1) simplifyDPStep(points, index, last, sqTolerance, simplified);
    }
}
function simplify(points, tolerance) {
    if (points.length <= 2) return points;
    const sqTolerance = tolerance * tolerance;
    const last = points.length - 1;
    const simplified = [points[0]];
    simplifyDPStep(points, 0, last, sqTolerance, simplified);
    simplified.push(points[last]);
    return simplified;
}
function processCoords(arr) {
    if (!arr || arr.length === 0) return arr;

    // Check if it's an array of segments (MultiLineString)
    if (Array.isArray(arr[0][0])) {
        return arr.map((segment) => processCoords(segment)); // Recursive
    }

    if (arr.length > 500) {
        arr = simplify(arr, 0.005);
    } else if (arr.length > 200) {
        arr = simplify(arr, 0.002);
    }
    // Swap [lon, lat] to [lat, lon] for Leaflet
    return arr.map((coord) => [coord[1], coord[0]]);
}

function formatCoordsArray(arr) {
    if (!arr || arr.length === 0) return '[]';

    // Check if it's MultiLineString (array of array of [lat, lng])
    if (Array.isArray(arr[0][0])) {
        let formatted = '[\n';
        for (let j = 0; j < arr.length; j++) {
            formatted += '            [\n';
            let sub = arr[j];
            let subStr = '                ';
            for (let i = 0; i < sub.length; i++) {
                subStr += `[${sub[i][0].toFixed(4)}, ${sub[i][1].toFixed(4)}]`;
                if (i !== sub.length - 1) {
                    subStr += ', ';
                    if ((i + 1) % 4 === 0) subStr += '\n                ';
                }
            }
            formatted += subStr + '\n            ]';
            if (j !== arr.length - 1) formatted += ',\n';
        }
        formatted += '\n        ]';
        return formatted;
    }

    // Existing logic for single array of coords
    let formatted = '[\n            ';
    for (let i = 0; i < arr.length; i++) {
        formatted += `[${arr[i][0].toFixed(4)}, ${arr[i][1].toFixed(4)}]`;
        if (i !== arr.length - 1) {
            formatted += ', ';
            if ((i + 1) % 4 === 0) formatted += '\n            ';
        }
    }
    formatted += '\n        ]';
    return formatted;
}

// Regex matching everything from "{ name" to the very first "}"
const featureRegex = /\{\s*name:\s*"([^"]+)",([^}]*)type:\s*"([^"]+)"[^}]*\}/g;

async function run() {
    let newContent = content;
    let matches = [...content.matchAll(featureRegex)];

    for (const match of matches) {
        const fullStr = match[0];
        const name = match[1];
        const middle = match[2];
        const type = match[3];

        let origLat = 0;
        let origLng = 0;
        const latMatch = middle.match(/lat:\s*([0-9.-]+)/);
        const lngMatch = middle.match(/lng:\s*([0-9.-]+)/);
        if (latMatch) origLat = parseFloat(latMatch[1]);
        if (lngMatch) origLng = parseFloat(lngMatch[1]);

        if (type === 'city') continue;

        console.log(`Fetching ${name}...`);

        // Remove existing arrays from fullStr.
        // We need a robust multiline regex since the previous script might have added massive arrays.
        // The arrays always start with `area: [` or `line: [` and end before the `}` of the city object.
        let cleanBase = fullStr.replace(/,\s*(?:area|line):\s*\[[\s\S]*?(?=\s*\})/g, '');
        if (!cleanBase.endsWith('}')) cleanBase += ' }';

        const queryParams = `q=${encodeURIComponent(name)}`;

        const url = `https://nominatim.openstreetmap.org/search.php?${queryParams}&format=jsonv2&polygon_geojson=1&limit=50`;

        try {
            const res = await fetchWithRetry(url, { headers: { 'User-Agent': USER_AGENT } });
            const data = await res.json();

            let bestMatch = null;

            if (data && data.length > 0) {
                const validCategories = ['waterway', 'natural', 'water', 'boundary', 'leisure', 'place', 'landuse'];
                // Only accept ways and relations, nodes are just points without true geometry boundaries
                let filtered = data.filter((item) => {
                    const isNode = item.osm_type === 'node';
                    const isInvalidCat = !(
                        validCategories.includes(item.category) ||
                        item.type === 'river' ||
                        item.type === 'canal' ||
                        item.type === 'lake' ||
                        item.type === 'national_park'
                    );
                    if (isNode || isInvalidCat) return false;

                    // Enforce Proximity check against Bounding Box
                    if (origLat && origLng && item.boundingbox) {
                        const [minLat, maxLat, minLon, maxLon] = item.boundingbox.map(Number);
                        const isNearBox =
                            origLat >= minLat - 2 &&
                            origLat <= maxLat + 2 &&
                            origLng >= minLon - 2 &&
                            origLng <= maxLon + 2;
                        if (!isNearBox) return false;
                    }
                    return true;
                });

                // Sort by bounding box size (diagonal distance) to get the largest possible representation
                // (e.g. the full river relation instead of a small local segment)
                filtered.sort((a, b) => {
                    const getDiag = (item) => {
                        if (!item.boundingbox) return 0;
                        const [minLat, maxLat, minLng, maxLng] = item.boundingbox.map(Number);
                        return getDistanceKm(minLat, minLng, maxLat, maxLng);
                    };
                    return getDiag(b) - getDiag(a);
                });

                bestMatch = filtered.length > 0 ? filtered[0] : null;
            }

            if (bestMatch && bestMatch.geojson) {
                const geo = bestMatch.geojson;
                let coords = [];
                let key = '';

                if (['lake', 'sea', 'mountain', 'island', 'national_park', 'desert'].includes(type)) {
                    key = 'area';
                    if (geo.type === 'Polygon') {
                        coords = geo.coordinates[0];
                    } else if (geo.type === 'MultiPolygon') {
                        coords = geo.coordinates.reduce((a, b) => (a[0].length > b[0].length ? a : b))[0];
                    }
                } else if (['river', 'canal'].includes(type)) {
                    key = 'line';
                    if (geo.type === 'LineString') {
                        coords = geo.coordinates;
                    } else if (geo.type === 'MultiLineString') {
                        // Pass the array of arrays directly to create disconnected segments
                        coords = geo.coordinates;
                    } else if (geo.type === 'Polygon') {
                        coords = geo.coordinates[0];
                    } else if (geo.type === 'MultiPolygon') {
                        coords = geo.coordinates[0][0];
                    }
                }

                // 10km filter MUST check the OSM boundingbox, NOT the extracted parsed local coordinates (because some coords fail extraction)
                if (bestMatch.boundingbox) {
                    const [minLat, maxLat, minLng, maxLng] = bestMatch.boundingbox.map(Number);
                    const sizeKm = getDistanceKm(minLat, minLng, maxLat, maxLng);
                    if (sizeKm < 10) {
                        console.log(
                            `  -> Ignored (too small, ${sizeKm.toFixed(1)}km): ${bestMatch.category}/${bestMatch.type}`,
                        );
                        newContent = newContent.replace(fullStr, cleanBase);
                        continue; // skips to the next feature in the for-loop
                    }
                }

                if (coords && coords.length > 0) {
                    const leafletCoords = processCoords(coords);

                    const isMulti = Array.isArray(leafletCoords[0][0]);
                    const count = isMulti
                        ? leafletCoords.reduce((acc, val) => acc + val.length, 0)
                        : leafletCoords.length;

                    if (count < 3 && key === 'area') {
                        console.log(
                            `  -> Ignored (too few points after simplify): ${bestMatch.category}/${bestMatch.type}`,
                        );
                        newContent = newContent.replace(fullStr, cleanBase);
                        continue;
                    }

                    const replacement = cleanBase.replace(
                        ' }',
                        `,\n        ${key}: ${formatCoordsArray(leafletCoords)}\n    }`,
                    );
                    newContent = newContent.replace(fullStr, replacement);
                    console.log(`  -> Added ${key} with ${count} points (${bestMatch.category}/${bestMatch.type}).`);
                } else {
                    console.log(`  -> Invalid geom type: ${geo.type} (${bestMatch.category}/${bestMatch.type})`);
                    newContent = newContent.replace(fullStr, cleanBase);
                }
            } else {
                console.log(`  -> Not found in Nominatim (or no valid category).`);
                newContent = newContent.replace(fullStr, cleanBase);
            }
        } catch (e) {
            console.error(`  -> Failed: ${e.message}`);
            newContent = newContent.replace(fullStr, cleanBase);
        }

        await delay(1200);
    }

    if (dryRun) {
        console.log(`[dry-run] Would write updated geometry to ${filePath} (no changes written).`);
    } else {
        fs.writeFileSync(filePath, newContent);
        console.log('Done!');
    }
}

run();
