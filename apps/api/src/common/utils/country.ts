/**
 * Phase 7 / D-01 + D-09 — country-code normalization.
 *
 * The region gate (`RegionGuard`) and the registration write path both compare
 * `User.country` against the `SystemSettings.allowedCountries` allow-list of
 * ISO 3166-1 alpha-2 codes. Shipped mobile builds send a country *display name*
 * (the `react-native-country-picker-modal` `country.name`), so the API must
 * normalize either an ISO-2 code or a display name to a stable ISO-2 code.
 *
 * The `NAME_TO_ISO2` table is deliberately COMPREHENSIVE — it covers the full
 * ISO 3166-1 English display-name set the picker dataset can emit (plus common
 * aliases). A missing entry returns `null` (never a default), and the guard
 * DENIES a `null`/unresolvable country while gating is enabled with a non-empty
 * allow-list. A short partial map could therefore silently resolve a
 * disallowed country to an allow-listed default — that is the bug this table
 * exists to prevent.
 *
 * UK is `GB` (ISO 3166-1 alpha-2), never `UK`.
 */

/** Lower-cased ISO 3166-1 English display-name (and common alias) -> alpha-2. */
const NAME_TO_ISO2: Record<string, string> = {
  afghanistan: 'AF',
  'åland islands': 'AX',
  'aland islands': 'AX',
  albania: 'AL',
  algeria: 'DZ',
  'american samoa': 'AS',
  andorra: 'AD',
  angola: 'AO',
  anguilla: 'AI',
  antarctica: 'AQ',
  'antigua and barbuda': 'AG',
  argentina: 'AR',
  armenia: 'AM',
  aruba: 'AW',
  australia: 'AU',
  austria: 'AT',
  azerbaijan: 'AZ',
  bahamas: 'BS',
  bahrain: 'BH',
  bangladesh: 'BD',
  barbados: 'BB',
  belarus: 'BY',
  belgium: 'BE',
  belize: 'BZ',
  benin: 'BJ',
  bermuda: 'BM',
  bhutan: 'BT',
  bolivia: 'BO',
  'bolivia, plurinational state of': 'BO',
  'bonaire, sint eustatius and saba': 'BQ',
  'bosnia and herzegovina': 'BA',
  botswana: 'BW',
  'bouvet island': 'BV',
  brazil: 'BR',
  'british indian ocean territory': 'IO',
  'brunei darussalam': 'BN',
  brunei: 'BN',
  bulgaria: 'BG',
  'burkina faso': 'BF',
  burundi: 'BI',
  'cabo verde': 'CV',
  'cape verde': 'CV',
  cambodia: 'KH',
  cameroon: 'CM',
  canada: 'CA',
  'cayman islands': 'KY',
  'central african republic': 'CF',
  chad: 'TD',
  chile: 'CL',
  china: 'CN',
  'christmas island': 'CX',
  'cocos (keeling) islands': 'CC',
  colombia: 'CO',
  comoros: 'KM',
  congo: 'CG',
  'congo, democratic republic of the': 'CD',
  'congo, the democratic republic of the': 'CD',
  'democratic republic of the congo': 'CD',
  'cook islands': 'CK',
  'costa rica': 'CR',
  "côte d'ivoire": 'CI',
  "cote d'ivoire": 'CI',
  'ivory coast': 'CI',
  croatia: 'HR',
  cuba: 'CU',
  curaçao: 'CW',
  curacao: 'CW',
  cyprus: 'CY',
  czechia: 'CZ',
  'czech republic': 'CZ',
  denmark: 'DK',
  djibouti: 'DJ',
  dominica: 'DM',
  'dominican republic': 'DO',
  ecuador: 'EC',
  egypt: 'EG',
  'el salvador': 'SV',
  'equatorial guinea': 'GQ',
  eritrea: 'ER',
  estonia: 'EE',
  eswatini: 'SZ',
  swaziland: 'SZ',
  ethiopia: 'ET',
  'falkland islands (malvinas)': 'FK',
  'faroe islands': 'FO',
  fiji: 'FJ',
  finland: 'FI',
  france: 'FR',
  'french guiana': 'GF',
  'french polynesia': 'PF',
  'french southern territories': 'TF',
  gabon: 'GA',
  gambia: 'GM',
  georgia: 'GE',
  germany: 'DE',
  ghana: 'GH',
  gibraltar: 'GI',
  greece: 'GR',
  greenland: 'GL',
  grenada: 'GD',
  guadeloupe: 'GP',
  guam: 'GU',
  guatemala: 'GT',
  guernsey: 'GG',
  guinea: 'GN',
  'guinea-bissau': 'GW',
  guyana: 'GY',
  haiti: 'HT',
  'heard island and mcdonald islands': 'HM',
  'holy see': 'VA',
  'holy see (vatican city state)': 'VA',
  'vatican city': 'VA',
  honduras: 'HN',
  'hong kong': 'HK',
  'hong kong sar': 'HK',
  hungary: 'HU',
  iceland: 'IS',
  india: 'IN',
  indonesia: 'ID',
  iran: 'IR',
  'iran, islamic republic of': 'IR',
  iraq: 'IQ',
  ireland: 'IE',
  'isle of man': 'IM',
  israel: 'IL',
  italy: 'IT',
  jamaica: 'JM',
  japan: 'JP',
  jersey: 'JE',
  jordan: 'JO',
  kazakhstan: 'KZ',
  kenya: 'KE',
  kiribati: 'KI',
  "korea, democratic people's republic of": 'KP',
  'north korea': 'KP',
  'korea, republic of': 'KR',
  'south korea': 'KR',
  'korea (republic of)': 'KR',
  "korea (democratic people's republic of)": 'KP',
  kuwait: 'KW',
  kyrgyzstan: 'KG',
  "lao people's democratic republic": 'LA',
  laos: 'LA',
  latvia: 'LV',
  lebanon: 'LB',
  lesotho: 'LS',
  liberia: 'LR',
  libya: 'LY',
  liechtenstein: 'LI',
  lithuania: 'LT',
  luxembourg: 'LU',
  macao: 'MO',
  macau: 'MO',
  madagascar: 'MG',
  malawi: 'MW',
  malaysia: 'MY',
  maldives: 'MV',
  mali: 'ML',
  malta: 'MT',
  'marshall islands': 'MH',
  martinique: 'MQ',
  mauritania: 'MR',
  mauritius: 'MU',
  mayotte: 'YT',
  mexico: 'MX',
  'micronesia, federated states of': 'FM',
  micronesia: 'FM',
  moldova: 'MD',
  'moldova, republic of': 'MD',
  monaco: 'MC',
  mongolia: 'MN',
  montenegro: 'ME',
  montserrat: 'MS',
  morocco: 'MA',
  mozambique: 'MZ',
  myanmar: 'MM',
  burma: 'MM',
  namibia: 'NA',
  nauru: 'NR',
  nepal: 'NP',
  netherlands: 'NL',
  'netherlands, kingdom of the': 'NL',
  'new caledonia': 'NC',
  'new zealand': 'NZ',
  nicaragua: 'NI',
  niger: 'NE',
  nigeria: 'NG',
  niue: 'NU',
  'norfolk island': 'NF',
  'north macedonia': 'MK',
  macedonia: 'MK',
  'northern mariana islands': 'MP',
  norway: 'NO',
  oman: 'OM',
  pakistan: 'PK',
  palau: 'PW',
  'palestine, state of': 'PS',
  palestine: 'PS',
  panama: 'PA',
  'papua new guinea': 'PG',
  paraguay: 'PY',
  peru: 'PE',
  philippines: 'PH',
  pitcairn: 'PN',
  poland: 'PL',
  portugal: 'PT',
  'puerto rico': 'PR',
  qatar: 'QA',
  réunion: 'RE',
  reunion: 'RE',
  romania: 'RO',
  'russian federation': 'RU',
  russia: 'RU',
  rwanda: 'RW',
  'saint barthélemy': 'BL',
  'saint barthelemy': 'BL',
  'saint helena, ascension and tristan da cunha': 'SH',
  'saint helena': 'SH',
  'saint kitts and nevis': 'KN',
  'saint lucia': 'LC',
  'saint martin (french part)': 'MF',
  'saint pierre and miquelon': 'PM',
  'saint vincent and the grenadines': 'VC',
  samoa: 'WS',
  'san marino': 'SM',
  'sao tome and principe': 'ST',
  'são tomé and príncipe': 'ST',
  'são tomé and principe': 'ST',
  'saudi arabia': 'SA',
  senegal: 'SN',
  serbia: 'RS',
  seychelles: 'SC',
  'sierra leone': 'SL',
  singapore: 'SG',
  'sint maarten (dutch part)': 'SX',
  slovakia: 'SK',
  slovenia: 'SI',
  'solomon islands': 'SB',
  somalia: 'SO',
  'south africa': 'ZA',
  'south georgia and the south sandwich islands': 'GS',
  'south sudan': 'SS',
  spain: 'ES',
  'sri lanka': 'LK',
  sudan: 'SD',
  suriname: 'SR',
  'svalbard and jan mayen': 'SJ',
  sweden: 'SE',
  switzerland: 'CH',
  'syrian arab republic': 'SY',
  syria: 'SY',
  taiwan: 'TW',
  'taiwan, province of china': 'TW',
  tajikistan: 'TJ',
  'tanzania, united republic of': 'TZ',
  tanzania: 'TZ',
  thailand: 'TH',
  'timor-leste': 'TL',
  'east timor': 'TL',
  togo: 'TG',
  tokelau: 'TK',
  tonga: 'TO',
  'trinidad and tobago': 'TT',
  tunisia: 'TN',
  türkiye: 'TR',
  turkiye: 'TR',
  turkey: 'TR',
  turkmenistan: 'TM',
  'turks and caicos islands': 'TC',
  tuvalu: 'TV',
  uganda: 'UG',
  ukraine: 'UA',
  'united arab emirates': 'AE',
  'united kingdom': 'GB',
  'united kingdom of great britain and northern ireland': 'GB',
  uk: 'GB',
  'great britain': 'GB',
  'united states': 'US',
  'united states of america': 'US',
  usa: 'US',
  'united states minor outlying islands': 'UM',
  uruguay: 'UY',
  uzbekistan: 'UZ',
  vanuatu: 'VU',
  venezuela: 'VE',
  'venezuela, bolivarian republic of': 'VE',
  'viet nam': 'VN',
  vietnam: 'VN',
  'virgin islands (british)': 'VG',
  'british virgin islands': 'VG',
  'virgin islands (u.s.)': 'VI',
  'virgin islands (us)': 'VI',
  'u.s. virgin islands': 'VI',
  'us virgin islands': 'VI',
  'wallis and futuna': 'WF',
  'western sahara': 'EH',
  yemen: 'YE',
  zambia: 'ZM',
  zimbabwe: 'ZW',
};

/**
 * Normalize a country input to an ISO 3166-1 alpha-2 code.
 *
 * - Empty/blank/null/undefined -> `null`.
 * - A KNOWN display name / alias (incl. two-letter aliases like `UK`) -> its
 *   alpha-2 code. WR-02: this MUST run before the generic two-letter
 *   passthrough, otherwise `'UK'` matches `/^[A-Za-z]{2}$/` and is returned
 *   verbatim instead of the canonical `'GB'` — making the `uk: 'GB'` table
 *   entry dead code and falsely denying a legitimate UK user whose stored value
 *   is the colloquial `'UK'`.
 * - An already-ISO-2 value (`/^[A-Za-z]{2}$/`) -> upper-cased.
 * - Anything else -> `null` (never a default; the caller must DENY).
 */
export function normalizeCountryToIso(input?: string | null): string | null {
  if (input === null || input === undefined) return null;
  const value = String(input).trim();
  if (!value) return null;
  // WR-02: resolve a known alias first so `UK` -> `GB` (and any other
  // two-letter alias in the table) is not swallowed by the ISO-2 passthrough.
  const alias = NAME_TO_ISO2[value.toLowerCase()];
  if (alias) return alias;
  if (/^[A-Za-z]{2}$/.test(value)) return value.toUpperCase();
  return null;
}

/**
 * Reverse of `NAME_TO_ISO2`: canonical ISO-2 -> English display name. Several
 * aliases can map to one ISO (e.g. `united states` / `united states of america`
 * / `usa` -> `US`); FIRST-wins keeps the simplest canonical alias as the display
 * name. Built once from the same comprehensive table so the two directions share
 * one source of truth.
 */
const ISO2_TO_NAME: Record<string, string> = (() => {
  const map: Record<string, string> = {};
  for (const [name, iso] of Object.entries(NAME_TO_ISO2)) {
    if (!map[iso]) map[iso] = name;
  }
  return map;
})();

/** Title-case a lower-cased display name (e.g. `united states` -> `United States`). */
function toDisplayName(name: string): string {
  return name.replace(/\b\w/g, (char) => char.toUpperCase());
}

/**
 * Map a stored ISO 3166-1 alpha-2 code back to its canonical English display
 * name for user-visible read edges (`dashboard`, `/users/me`, public profiles).
 *
 * Display-only: the STORED `User.country` stays ISO (D-09) — this only rebuilds
 * the name the UI used to show before the representation switch. Case-insensitive;
 * blank/unknown -> `null` so the caller keeps its existing fallback.
 */
export function isoToCountryName(iso?: string | null): string | null {
  if (iso === null || iso === undefined) return null;
  const value = String(iso).trim().toUpperCase();
  if (!value) return null;
  const name = ISO2_TO_NAME[value];
  return name ? toDisplayName(name) : null;
}
