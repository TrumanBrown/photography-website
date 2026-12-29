/**
 * What people type into Getting warmer that isn't one of its 199 names: old
 * names, other languages, nicknames and common slips, which count as the
 * country, and real places that aren't countries here, which cost nothing and
 * get told what they are. Good neighbors' own list of names is left alone.
 */
import {
  fold,
  named as match,
  suggest,
  type Named,
  type Suggestion,
} from "./good-neighbors-core";

/** More names for a country, by its code. */
const ALSO: Record<string, string> = {
  AFG: "Afganistan",
  ALB: "Shqiperia",
  ARE: "Trucial States|United Emirates|Dubai|Abu Dhabi",
  ARG: "Argentine Republic|The Argentine",
  ARM: "Hayastan",
  ATG: "Antigua|Barbuda",
  AUS: "Oz|Down Under|Austrailia",
  AUT: "Osterreich",
  AZE: "Azerbaidjan|Azerbajan",
  BEL: "Belgique|Belgie",
  BEN: "Dahomey",
  BFA: "Upper Volta|Burkina",
  BGD: "East Pakistan",
  BIH: "Bosnia Herzegovina",
  BLR: "Byelorussia|Belorussia|White Russia|Belorus",
  BLZ: "British Honduras",
  BRA: "Brasil",
  BRB: "Barbadoes|Bimshire",
  BRN: "Brunei Darussalam",
  BWA: "Bechuanaland",
  CAF: "Central Africa",
  CHE: "Schweiz|Suisse|Svizzera|Helvetia|Swiss Confederation",
  CHN: "People's Republic of China|Mainland China|Zhongguo|Cathay",
  CIV: "Cote dIvoire",
  COL: "Columbia",
  COM: "Comoro Islands",
  CZE: "Bohemia|Cesko|Chechia",
  DEU: "Deutschland|Federal Republic of Germany",
  DNK: "Danmark",
  DOM: "DR",
  ECU: "Equador",
  EGY: "Misr|United Arab Republic",
  ERI: "Eritria",
  ESH: "Spanish Sahara",
  ESP: "Espana",
  EST: "Eesti",
  ETH: "Abyssinia",
  FIN: "Suomi",
  FJI: "Fiji Islands",
  FSM: "Federated States of Micronesia|FSM",
  GBR: "Albion|UK of GB",
  GEO: "Sakartvelo|Republic of Georgia",
  GHA: "Gold Coast",
  GIN: "French Guinea|Guinea Conakry",
  GNB: "Portuguese Guinea",
  GNQ: "Spanish Guinea",
  GRC: "Hellas|Hellenic Republic",
  GUY: "British Guiana",
  HRV: "Hrvatska",
  HUN: "Magyarorszag",
  IDN: "Dutch East Indies",
  IND: "Bharat|Hindustan",
  IRL: "Emerald Isle|Irish Free State",
  IRN: "Persia",
  IRQ: "Mesopotamia",
  ISL: "Island",
  ISR: "State of Israel",
  ITA: "Italia",
  JOR: "Transjordan",
  JPN: "Nippon|Nihon",
  KAZ: "Kazakstan|Khazakstan|Kazakhistan",
  KGZ: "Kyrgyz Republic|Kirgizstan|Kyrgistan|Kirghizstan",
  KHM: "Kampuchea|Khmer Republic",
  KIR: "Gilbert Islands",
  KNA: "St Kitts|Saint Kitts|Nevis|Saint Christopher",
  KOR: "ROK",
  LIE: "Lichtenstein|Leichtenstein",
  LSO: "Basutoland",
  LTU: "Lietuva",
  LUX: "Luxemburg|Luxembourgh",
  LVA: "Latvija",
  MAR: "Maroc|Morroco|Marocco",
  MDA: "Moldavia",
  MDG: "Malagasy Republic",
  MDV: "Maldive Islands",
  MEX: "Mejico",
  MKD: "Former Yugoslav Republic of Macedonia",
  MLI: "French Sudan",
  MNE: "Crna Gora",
  MNG: "Outer Mongolia",
  MRT: "Mauretania",
  MUS: "Mauritious",
  MWI: "Nyasaland",
  MYS: "Malaya",
  NAM: "South West Africa",
  NLD: "Nederland",
  NOR: "Norge",
  NZL: "Aotearoa|NZ",
  PHL: "Phillipines|Phillippines|Philipines|Pilipinas",
  POL: "Polska",
  PRK: "Democratic People's Republic of Korea",
  QAT: "Katar",
  ROU: "Rumania|Roumania",
  SAU: "KSA|Kingdom of Saudi Arabia|Saudi",
  SLB: "Solomons|British Solomon Islands",
  SMR: "Most Serene Republic of San Marino",
  SRB: "Srbija",
  STP: "Sao Tome|Principe",
  SUR: "Surinam|Dutch Guiana",
  SVK: "Slovak Republic|Slovensko",
  SVN: "Slovenija",
  SWE: "Sverige",
  TCD: "Tchad",
  THA: "Siam",
  TJK: "Tadjikistan|Tadzhikistan",
  TKM: "Turkmenia",
  TLS: "Portuguese Timor|Timor",
  TTO: "Trinidad|Tobago",
  TUV: "Ellice Islands",
  TWN: "Formosa|Chinese Taipei",
  TZA: "Tanganyika",
  UKR: "The Ukraine",
  USA: "The States|United States of America USA|US of A",
  UZB: "Uzbekhistan",
  VCT: "St Vincent|Saint Vincent|The Grenadines",
  VNM: "Viet Nam",
  VUT: "New Hebrides",
  WSM: "Western Samoa",
  ZAF: "RSA|SA",
  ZMB: "Northern Rhodesia",
  ZWE: "Rhodesia|Southern Rhodesia",
};

/** Names that fit two countries as well, so a press never picks one for you. */
const EITHER = new Set(["Congo"]);

export function moreNames<T extends Named>(names: readonly T[]): T[] {
  return names.map((n) => {
    const a = [
      ...(n.a ?? []).filter((x) => !EITHER.has(x)),
      ...(ALSO[n.c]?.split("|") ?? []),
    ];
    return a.length ? { ...n, a } : n;
  });
}

/** A real place that can't be guessed, and what's said about it. */
export interface Place extends Named {
  /** The country it's drawn and measured with, by code. */
  of?: string;
  /** Or what's said after its name, whole. */
  is?: string;
}

/** Part of a country on the globe, and counted with it. */
const PARTS: Record<string, string> = {
  AUS: "Tasmania|Queensland|New South Wales|Victoria|Western Australia|South Australia|Northern Territory",
  AZE: "Nagorno-Karabakh=Artsakh|Nakhchivan",
  CAN: "Quebec|Ontario|Alberta|Manitoba|Saskatchewan|Nova Scotia|New Brunswick|Newfoundland|Labrador|Prince Edward Island|Yukon|Nunavut|Northwest Territories|Vancouver Island",
  CHN: "Hong Kong|Macau=Macao|Tibet|Xinjiang|Inner Mongolia|Hainan|Manchuria",
  CYP: "Northern Cyprus",
  DEU: "Bavaria|Saxony|Prussia",
  ECU: "Galapagos Islands=Galapagos",
  ESP: "Canary Islands=Canaries|Balearic Islands|Majorca=Mallorca|Ibiza|Catalonia|Basque Country|Ceuta|Melilla|Andalusia|Galicia",
  FIN: "Aland Islands=Aland",
  FRA: "Corsica|Brittany|Normandy",
  GBR: "Northern Ireland|Shetland|Orkney|Hebrides|Cornwall",
  GEO: "Abkhazia|South Ossetia",
  GRC: "Crete|Rhodes|Corfu",
  IDN: "Bali|Java|Sumatra|Sulawesi|West Papua",
  IND: "Andaman Islands|Nicobar Islands|Goa|Punjab|Kerala",
  ITA: "Sicily|Sardinia|Tuscany",
  JPN: "Okinawa|Hokkaido|Honshu|Kyushu",
  MDA: "Transnistria",
  MYS: "Sabah|Sarawak",
  NOR: "Svalbard=Spitsbergen",
  PRT: "Azores|Madeira",
  RUS: "Siberia|Kaliningrad|Chechnya|Dagestan|Tatarstan|Kamchatka|Sakhalin",
  SOM: "Somaliland|Puntland",
  TZA: "Zanzibar",
  UKR: "Crimea",
  USA: "Alabama|Alaska|Arizona|Arkansas|California|Colorado|Connecticut|Delaware|Florida|Hawaii|Idaho|Illinois|Indiana|Iowa|Kansas|Kentucky|Louisiana|Maine|Maryland|Massachusetts|Michigan|Minnesota|Mississippi|Missouri|Montana|Nebraska|Nevada|New Hampshire|New Jersey|New Mexico|New York|North Carolina|North Dakota|Ohio|Oklahoma|Oregon|Pennsylvania|Rhode Island|South Carolina|South Dakota|Tennessee|Texas|Utah|Vermont|Virginia|Washington|West Virginia|Wisconsin|Wyoming",
  YEM: "Socotra",
};

/** Somebody's, drawn as plain land and measured with nobody. */
const APART: Record<string, string> = {
  American:
    "Puerto Rico|Guam|US Virgin Islands=Virgin Islands|American Samoa|Northern Mariana Islands=Saipan|Wake Island|Midway",
  Australian:
    "Christmas Island|Cocos Islands=Keeling Islands=Cocos Keeling Islands|Norfolk Island|Heard Island|Macquarie Island",
  British:
    "Bermuda|Cayman Islands|British Virgin Islands=BVI|Turks and Caicos Islands|Anguilla|Montserrat|Falkland Islands=Falklands=Malvinas|Gibraltar|Saint Helena|Ascension Island|Tristan da Cunha|Pitcairn Islands|South Georgia|British Indian Ocean Territory=Diego Garcia=Chagos Islands|Akrotiri and Dhekelia",
  Chilean: "Easter Island=Rapa Nui",
  Danish: "Greenland|Faroe Islands=Faeroe Islands=Faroes",
  Dutch:
    "Aruba|Curacao|Sint Maarten|Bonaire|Saba|Sint Eustatius|Netherlands Antilles|Caribbean Netherlands",
  French:
    "Guadeloupe|Martinique|Reunion|Mayotte|Saint Martin|Saint Barthelemy=St Barts|Saint Pierre and Miquelon|New Caledonia|French Polynesia=Tahiti=Bora Bora|Wallis and Futuna|Clipperton Island|Kerguelen Islands|French Southern and Antarctic Lands=French Southern Territories",
  Indian: "Lakshadweep",
  Norwegian: "Jan Mayen|Bouvet Island",
};

const OTHERS: Place[] = [
  ...["Jersey", "Guernsey", "Isle of Man", "Channel Islands", "Sark"].map(
    (n) => ({ n, is: "a British Crown dependency, not counted here" }),
  ),
  ...["Cook Islands", "Niue", "Tokelau"].map((n) => ({
    n,
    is: "tied to New Zealand, not counted here",
  })),
  { n: "Antarctica", is: "nobody's country" },
  ...[
    "Africa",
    "Asia",
    "Europe",
    "North America",
    "South America",
    "Oceania",
  ].map((n) => ({ n, is: "a continent" })),
  ...[
    "Caribbean",
    "Central America",
    "Scandinavia",
    "Middle East",
    "Balkans",
    "Polynesia",
    "Melanesia",
    "Kurdistan",
    "Kashmir",
    "Patagonia",
    "Borneo",
    "Lapland",
    "Korean Peninsula",
    "Iberia",
    "Benelux",
  ].map((n) => ({ n, is: "a region, not a country" })),
  ...[
    "Soviet Union=USSR=CCCP",
    "Yugoslavia=Jugoslavia",
    "Czechoslovakia",
    "East Germany=GDR=DDR",
    "West Germany",
    "Serbia and Montenegro",
    "Austria-Hungary",
    "Ottoman Empire",
    "Roman Empire",
    "Byzantium",
    "South Vietnam",
    "North Vietnam",
    "South Yemen",
    "North Yemen",
    "Gran Colombia",
    "Sikkim",
    "Biafra",
    "French Indochina=Indochina",
    "Newfoundland Colony",
  ].map((n) => ({ n, is: "not a country any more" })),
].map(({ n, is }) => named(n, { is }));

function named(text: string, rest: { of?: string; is?: string }): Place {
  const [n, ...a] = text.split("=");
  return { c: `~${n}`, n, ...(a.length && { a }), ...rest };
}

export const PLACES: readonly Place[] = [
  ...Object.entries(PARTS).flatMap(([of, list]) =>
    list.split("|").map((n) => named(n, { of })),
  ),
  ...Object.entries(APART).flatMap(([whose, list]) =>
    list
      .split("|")
      .map((n) => named(n, { is: `${whose}, and not counted here` })),
  ),
  ...OTHERS,
];

export const isPlace = (n: Named): n is Place => n.c.startsWith("~");

/** "Greenland is Danish, and not counted here", given the country's own name. */
export function aboutPlace(p: Place, said: (c: string) => string): string {
  const many = /(Islands|Azores|Balkans|Hebrides|Antilles)$/.test(p.n);
  const the =
    many ||
    /^(Isle|Caribbean|Middle|Soviet|Ottoman|Roman|Korean|Basque|Northern Territory|Northwest)/.test(
      p.n,
    );
  const what = p.of ? `part of ${said(p.of)} on this globe` : p.is!;
  return `${the ? "The " : ""}${p.n} ${many ? "are" : "is"} ${what}`;
}

/** "Republic of Angola" without its title, "angola". */
const bare = (query: string): string =>
  fold(query).replace(
    /^(?:(?:islamic|federal|federative|federated|democratic|peoples|socialist|cooperative|co operative|plurinational|hashemite|arab|independent|sovereign|and) )*(?:republic|kingdom|states?|commonwealth|union|principality|nation|federation|sultanate|grand duchy|territory|bailiwick) of (?:the )?/,
    "",
  );
const find = <T extends Named>(query: string, names: readonly T[]) =>
  match(query, names) ?? match(bare(query), names);

/** The country whose name this is, by any name it goes by. */
export const countryNamed = <T extends Named>(
  query: string,
  names: readonly T[],
): T | undefined => find(query, names);
/** The real place it is, when it isn't a country. */
export const placeNamed = (query: string): Place | undefined =>
  find(query, PLACES);

/**
 * What a half-typed name could be, countries first and then the places that
 * aren't, but a place typed out in full before a country it's only part of.
 */
export function lookUp<T extends Named>(
  query: string,
  names: readonly T[],
  skip: ReadonlySet<string>,
  limit: number,
): Suggestion<T | Place>[] {
  const any = [...names, ...PLACES];
  let all = suggest<T | Place>(query, any, skip, 500);
  if (!all.length) all = suggest<T | Place>(bare(query), any, skip, 500);
  const whole = match(query, names) ? undefined : match(query, PLACES);
  const rank = ({ name }: Suggestion<T | Place>) =>
    name === whole ? 0 : isPlace(name) ? 2 : 1;
  return all.sort((a, b) => rank(a) - rank(b)).slice(0, limit);
}
