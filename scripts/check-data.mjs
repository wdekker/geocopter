import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

function loadTsModule(entryPath) {
    const cache = new Map();

    function resolveModule(fromFile, specifier) {
        const base = path.resolve(path.dirname(fromFile), specifier);
        const candidates = [base, `${base}.ts`, `${base}.tsx`, path.join(base, 'index.ts')];
        for (const candidate of candidates) {
            if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
                return candidate;
            }
        }
        throw new Error(`Cannot resolve module "${specifier}" from ${fromFile}`);
    }

    function requireTs(filePath) {
        if (cache.has(filePath)) return cache.get(filePath).exports;

        const source = fs.readFileSync(filePath, 'utf8');
        const { outputText } = ts.transpileModule(source, {
            fileName: filePath,
            compilerOptions: {
                module: ts.ModuleKind.CommonJS,
                target: ts.ScriptTarget.ES2022,
                esModuleInterop: true,
            },
        });

        const moduleObj = { exports: {} };
        cache.set(filePath, moduleObj);

        const localRequire = (specifier) => {
            if (specifier.startsWith('.')) {
                return requireTs(resolveModule(filePath, specifier));
            }
            throw new Error(`Unsupported external import "${specifier}" in ${filePath}`);
        };

        const wrapper = vm.runInThisContext(
            `(function (exports, require, module, __filename, __dirname) { ${outputText}\n})`,
            { filename: filePath },
        );
        wrapper(moduleObj.exports, localRequire, moduleObj, filePath, path.dirname(filePath));
        return moduleObj.exports;
    }

    return requireTs(path.resolve(entryPath));
}

function isValidCoordPair(pair) {
    return (
        Array.isArray(pair) &&
        pair.length === 2 &&
        typeof pair[0] === 'number' &&
        typeof pair[1] === 'number' &&
        Number.isFinite(pair[0]) &&
        Number.isFinite(pair[1]) &&
        pair[0] >= -90 &&
        pair[0] <= 90 &&
        pair[1] >= -180 &&
        pair[1] <= 180
    );
}

const errors = [];

// 1. Validate regions & cities
async function main() {
    const citiesPath = path.join(rootDir, 'src', 'data', 'cities.ts');
    const { REGIONS, loadRegionCities } = loadTsModule(citiesPath);

    if (!Array.isArray(REGIONS) || REGIONS.length === 0) {
        errors.push('REGIONS must be a non-empty array.');
    } else {
        for (const regionMeta of REGIONS) {
            if (!regionMeta || typeof regionMeta.id !== 'string' || regionMeta.id.trim() === '') {
                errors.push('Encountered a region with missing or invalid id.');
                continue;
            }
            const cities = await loadRegionCities(regionMeta.id);
            const region = { ...regionMeta, cities };
            if (!Array.isArray(region.cities) || region.cities.length === 0) {
                errors.push(`[${region.id}] Region has no cities.`);
                continue;
            }
            if (!Array.isArray(region.bounds) || region.bounds.length !== 4) {
                errors.push(`[${region.id}] Region bounds must be [north, south, east, west].`);
                continue;
            }

            const [north, south, east, west] = region.bounds;
            if (![north, south, east, west].every((v) => typeof v === 'number' && Number.isFinite(v))) {
                errors.push(`[${region.id}] Region bounds contain non-finite numbers.`);
                continue;
            }
            if (north <= south) {
                errors.push(`[${region.id}] Region north bound (${north}) must be greater than south (${south}).`);
            }

            const seen = new Set();

            for (const [index, city] of region.cities.entries()) {
                const label = `[${region.id}] #${index} "${city?.name ?? '<unnamed>'}"`;

                if (!city || typeof city.name !== 'string' || city.name.trim() === '') {
                    errors.push(`${label}: missing or empty name.`);
                    continue;
                }
                if (typeof city.country !== 'string' || city.country.trim() === '') {
                    errors.push(`${label}: missing or empty country.`);
                }
                if (typeof city.lat !== 'number' || !Number.isFinite(city.lat) || city.lat < -90 || city.lat > 90) {
                    errors.push(`${label}: invalid latitude (${city.lat}).`);
                }
                if (typeof city.lng !== 'number' || !Number.isFinite(city.lng) || city.lng < -180 || city.lng > 180) {
                    errors.push(`${label}: invalid longitude (${city.lng}).`);
                }

                // Bounds check for non-world regions (handle antimeridian-crossing regions like Oceania)
                if (region.id !== 'world' && Number.isFinite(city.lat) && Number.isFinite(city.lng)) {
                    if (city.lat < south || city.lat > north) {
                        errors.push(`${label}: lat ${city.lat} out of bounds [${south}, ${north}].`);
                    }
                    if (east > 180) {
                        const normLng = city.lng < 0 ? city.lng + 360 : city.lng;
                        if (normLng < west || normLng > east) {
                            errors.push(
                                `${label}: lng ${city.lng} (normalized ${normLng}) out of bounds [${west}, ${east}].`,
                            );
                        }
                    } else if (city.lng < west || city.lng > east) {
                        errors.push(`${label}: lng ${city.lng} out of bounds [${west}, ${east}].`);
                    }
                }

                // Duplicate check within region by (name, country, type)
                const entryType = city.type || 'city';
                const dedupeKey = `${city.name}|${city.country}|${entryType}`;
                if (seen.has(dedupeKey)) {
                    errors.push(`${label}: duplicate entry for (${city.name}, ${city.country}, ${entryType}).`);
                } else {
                    seen.add(dedupeKey);
                }

                // Area polygon geometry check
                if (city.area !== undefined) {
                    if (!Array.isArray(city.area) || city.area.length < 3) {
                        errors.push(`${label}: area polygon must contain at least 3 coordinate pairs.`);
                    } else {
                        const invalidIdx = city.area.findIndex((p) => !isValidCoordPair(p));
                        if (invalidIdx !== -1) {
                            errors.push(`${label}: invalid area coordinate at index ${invalidIdx}.`);
                        }
                    }
                }

                // Line / MultiLine geometry check
                if (city.line !== undefined) {
                    if (!Array.isArray(city.line) || city.line.length === 0) {
                        errors.push(`${label}: line must be a non-empty coordinate array.`);
                    } else {
                        const isMultiLine = Array.isArray(city.line[0]) && Array.isArray(city.line[0][0]);
                        const segments = isMultiLine ? city.line : [city.line];
                        for (const [segIdx, seg] of segments.entries()) {
                            if (!Array.isArray(seg) || seg.length < 2) {
                                errors.push(
                                    `${label}: line segment ${segIdx} must contain at least 2 coordinate pairs.`,
                                );
                            } else {
                                const invalidIdx = seg.findIndex((p) => !isValidCoordPair(p));
                                if (invalidIdx !== -1) {
                                    errors.push(
                                        `${label}: invalid line coordinate in segment ${segIdx} at index ${invalidIdx}.`,
                                    );
                                }
                            }
                        }
                    }
                }
            }
        }
    }

    // 2. Validate translation key parity
    const translationsPath = path.join(rootDir, 'src', 'i18n', 'translations.ts');
    const { translations } = loadTsModule(translationsPath);

    if (!translations || typeof translations !== 'object' || !translations.en) {
        errors.push('translations.en must exist.');
    } else {
        const enKeys = Object.keys(translations.en).sort();
        const enKeySet = new Set(enKeys);
        const locales = Object.keys(translations);

        for (const locale of locales) {
            const table = translations[locale];
            const localeKeys = Object.keys(table).sort();
            const localeKeySet = new Set(localeKeys);

            for (const key of enKeys) {
                if (!localeKeySet.has(key)) {
                    errors.push(`[i18n:${locale}] Missing key "${key}".`);
                }
            }
            for (const key of localeKeys) {
                if (!enKeySet.has(key)) {
                    errors.push(`[i18n:${locale}] Extra key "${key}" not present in "en".`);
                }
                if (typeof table[key] !== 'string' || table[key].trim() === '') {
                    errors.push(`[i18n:${locale}] Key "${key}" must be a non-empty string.`);
                }
            }
        }

        if (errors.length === 0) {
            console.log(
                `Data check passed: ${REGIONS.length} regions, ${locales.length} locales (${enKeys.length} keys each).`,
            );
        }
    }

    if (errors.length > 0) {
        console.error(`Data check failed with ${errors.length} error(s):`);
        for (const err of errors) {
            console.error(`  - ${err}`);
        }
        process.exit(1);
    }
}

main().catch((err) => {
    console.error('Data check crashed:', err);
    process.exit(1);
});
