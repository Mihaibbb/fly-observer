// Date de referință și funcții de formatare, fără dependențe.
export const RAD = Math.PI / 180, R_KM = 6371.0088;

// Alocarea adreselor ICAO de 24 de biți pe țări: început, sfârșit, cod ISO.
const HEX = `004000 0043FF ZW,006000 006FFF MZ,008000 00FFFF ZA,010000 017FFF EG,018000 01FFFF LY,020000 027FFF MA,028000 02FFFF TN,030000 0303FF BW,032000 032FFF BI,034000 034FFF CM,036000 036FFF CG,038000 038FFF CI,03E000 03EFFF GA,040000 040FFF ET,042000 042FFF GQ,044000 044FFF GH,046000 046FFF GN,04C000 04CFFF KE,050000 050FFF LR,054000 054FFF MG,058000 058FFF MW,05A000 05A3FF MV,05C000 05CFFF ML,05E000 05E3FF MR,060000 0603FF MU,062000 062FFF NE,064000 064FFF NG,068000 068FFF UG,06A000 06AFFF QA,06C000 06CFFF CF,06E000 06EFFF RW,070000 070FFF SN,074000 0743FF SC,076000 0763FF SL,078000 078FFF SO,07C000 07CFFF SD,080000 080FFF TZ,084000 084FFF TD,088000 088FFF TG,08A000 08AFFF ZM,08C000 08CFFF CD,090000 090FFF AO,094000 0943FF BJ,096000 0963FF CV,098000 0983FF DJ,09A000 09AFFF GM,09C000 09CFFF BF,0A0000 0A7FFF DZ,0A8000 0A8FFF BS,0AA000 0AA3FF BB,0AB000 0AB3FF BZ,0AC000 0ACFFF CO,0AE000 0AEFFF CR,0B0000 0B0FFF CU,0B2000 0B2FFF SV,0B4000 0B4FFF GT,0B6000 0B6FFF GY,0B8000 0B8FFF HT,0BA000 0BAFFF HN,0BE000 0BEFFF JM,0C0000 0C0FFF NI,0C2000 0C2FFF PA,0C4000 0C4FFF DO,0C6000 0C6FFF TT,0C8000 0C8FFF SR,0D0000 0D7FFF MX,0D8000 0DFFFF VE,100000 1FFFFF RU,201000 2013FF NA,202000 2023FF ER,300000 33FFFF IT,340000 37FFFF ES,380000 3BFFFF FR,3C0000 3FFFFF DE,400000 43FFFF GB,440000 447FFF AT,448000 44FFFF BE,450000 457FFF BG,458000 45FFFF DK,460000 467FFF FI,468000 46FFFF GR,470000 477FFF HU,478000 47FFFF NO,480000 487FFF NL,488000 48FFFF PL,490000 497FFF PT,498000 49FFFF CZ,4A0000 4A7FFF RO,4A8000 4AFFFF SE,4B0000 4B7FFF CH,4B8000 4BFFFF TR,4C0000 4C7FFF RS,4C8000 4C83FF CY,4CA000 4CAFFF IE,4CC000 4CCFFF IS,4D0000 4D03FF LU,4D2000 4D2FFF MT,4D4000 4D43FF MC,500000 5003FF SM,501000 5013FF AL,501C00 501FFF HR,502C00 502FFF LV,503C00 503FFF LT,504C00 504FFF MD,505C00 505FFF SK,506C00 506FFF SI,507C00 507FFF UZ,508000 50FFFF UA,510000 5103FF BY,511000 5113FF EE,512000 5123FF MK,513000 5133FF BA,514000 5143FF GE,515000 5153FF TJ,516000 5163FF ME,600000 6003FF AM,600800 600BFF AZ,601000 6013FF KG,601800 601BFF TM,680000 6803FF BT,682000 6823FF MN,683000 6833FF KZ,700000 700FFF AF,702000 702FFF BD,704000 704FFF MM,706000 706FFF KW,708000 708FFF LA,70A000 70AFFF NP,70C000 70C3FF OM,70E000 70EFFF KH,710000 717FFF SA,718000 71FFFF KR,720000 727FFF KP,728000 72FFFF IQ,730000 737FFF IR,738000 73FFFF IL,740000 747FFF JO,748000 74FFFF LB,750000 757FFF MY,758000 75FFFF PH,760000 767FFF PK,768000 76FFFF SG,770000 777FFF LK,778000 77FFFF SY,780000 7BFFFF CN,7C0000 7FFFFF AU,800000 83FFFF IN,840000 87FFFF JP,880000 887FFF TH,888000 88FFFF VN,890000 890FFF YE,894000 894FFF BH,895000 8953FF BN,896000 896FFF AE,898000 898FFF PG,899000 8993FF TW,8A0000 8A7FFF ID,A00000 AFFFFF US,C00000 C3FFFF CA,C80000 C87FFF NZ,C88000 C88FFF FJ,E00000 E3FFFF AR,E40000 E7FFFF BR,E80000 E80FFF CL,E84000 E84FFF EC,E88000 E88FFF PY,E8C000 E8CFFF PE,E90000 E90FFF UY,E94000 E94FFF BO`
  .split(',').map(s => { const [a, b, c] = s.split(' '); return [parseInt(a, 16), parseInt(b, 16), c]; });
export function hexCountry(hex) {
  const n = parseInt(hex, 16); let lo = 0, hi = HEX.length - 1;
  while (lo <= hi) { const m = (lo + hi) >> 1, r = HEX[m]; if (n < r[0]) hi = m - 1; else if (n > r[1]) lo = m + 1; else return r[2]; }
  return '';
}
const regionNames = (() => { try { return new Intl.DisplayNames(['en'], { type: 'region' }); } catch { return null; } })();
// Numele uzuale acolo unde cel oficial e lung sau diferă de la un browser la altul. data/tari.json folosește aceleași nume.
const SHORT = { CD: 'DR Congo', CG: 'Congo', CI: 'Ivory Coast', CZ: 'Czechia', HK: 'Hong Kong', MM: 'Myanmar', MO: 'Macau', PS: 'Palestine', SZ: 'Eswatini', TR: 'Turkey' };
export const country = iso => { try { return SHORT[iso] || (iso && regionNames ? regionNames.of(iso).replace(' & ', ' and ') : iso || ''); } catch { return iso || ''; } };

export const TYPES = {
  A19N: 'Airbus A319neo', A20N: 'Airbus A320neo', A21N: 'Airbus A321neo', A318: 'Airbus A318', A319: 'Airbus A319', A320: 'Airbus A320', A321: 'Airbus A321', A306: 'Airbus A300-600', A310: 'Airbus A310', A332: 'Airbus A330-200', A333: 'Airbus A330-300', A338: 'Airbus A330-800neo', A339: 'Airbus A330-900neo', A343: 'Airbus A340-300', A346: 'Airbus A340-600', A359: 'Airbus A350-900', A35K: 'Airbus A350-1000', A388: 'Airbus A380-800', A400: 'Airbus A400M Atlas',
  B37M: 'Boeing 737 MAX 7', B38M: 'Boeing 737 MAX 8', B39M: 'Boeing 737 MAX 9', B3XM: 'Boeing 737 MAX 10', B733: 'Boeing 737-300', B734: 'Boeing 737-400', B735: 'Boeing 737-500', B736: 'Boeing 737-600', B737: 'Boeing 737-700', B738: 'Boeing 737-800', B739: 'Boeing 737-900', B744: 'Boeing 747-400', B748: 'Boeing 747-8', B752: 'Boeing 757-200', B753: 'Boeing 757-300', B762: 'Boeing 767-200', B763: 'Boeing 767-300', B764: 'Boeing 767-400', B772: 'Boeing 777-200', B77L: 'Boeing 777-200LR/F', B773: 'Boeing 777-300', B77W: 'Boeing 777-300ER', B779: 'Boeing 777-9', B788: 'Boeing 787-8', B789: 'Boeing 787-9', B78X: 'Boeing 787-10', MD11: 'McDonnell Douglas MD-11', B712: 'Boeing 717',
  AT43: 'ATR 42-300', AT45: 'ATR 42-500', AT72: 'ATR 72', AT75: 'ATR 72-500', AT76: 'ATR 72-600', DH8A: 'Dash 8-100', DH8C: 'Dash 8-300', DH8D: 'Dash 8 Q400', SF34: 'Saab 340', SB20: 'Saab 2000',
  E135: 'Embraer ERJ-135', E145: 'Embraer ERJ-145', E170: 'Embraer E170', E75L: 'Embraer E175', E75S: 'Embraer E175', E190: 'Embraer E190', E195: 'Embraer E195', E290: 'Embraer E190-E2', E295: 'Embraer E195-E2', CRJ2: 'Bombardier CRJ200', CRJ7: 'Bombardier CRJ700', CRJ9: 'Bombardier CRJ900', CRJX: 'Bombardier CRJ1000', BCS1: 'Airbus A220-100', BCS3: 'Airbus A220-300', C919: 'COMAC C919', AJ27: 'COMAC C909', SU95: 'Sukhoi Superjet 100',
  C25A: 'Cessna Citation CJ2', C25B: 'Cessna Citation CJ3', C25C: 'Cessna Citation CJ4', C510: 'Cessna Citation Mustang', C56X: 'Cessna Citation Excel', C68A: 'Cessna Citation Latitude', C700: 'Cessna Citation Longitude', CL30: 'Challenger 300', CL35: 'Challenger 350', CL60: 'Challenger 600', E35L: 'Embraer Legacy 600', E50P: 'Embraer Phenom 100', E55P: 'Embraer Phenom 300', F2TH: 'Dassault Falcon 2000', F900: 'Dassault Falcon 900', FA7X: 'Dassault Falcon 7X', FA8X: 'Dassault Falcon 8X', GLEX: 'Bombardier Global Express', GL5T: 'Bombardier Global 5000', GL7T: 'Bombardier Global 7500', GLF4: 'Gulfstream IV', GLF5: 'Gulfstream V', GLF6: 'Gulfstream G650', H25B: 'Hawker 800', LJ35: 'Learjet 35', PC12: 'Pilatus PC-12', PC24: 'Pilatus PC-24', B350: 'Beechcraft King Air 350', BE20: 'Beechcraft King Air 200',
  C130: 'Lockheed C-130 Hercules', C30J: 'Lockheed C-130J', C17: 'Boeing C-17 Globemaster III', C27J: 'Leonardo C-27J Spartan', K35R: 'Boeing KC-135', A124: 'Antonov An-124', AN26: 'Antonov An-26', E3TF: 'Boeing E-3 Sentry', P8: 'Boeing P-8 Poseidon', F16: 'F-16', F35: 'F-35',
  C150: 'Cessna 150', C152: 'Cessna 152', C172: 'Cessna 172', C182: 'Cessna 182', C208: 'Cessna 208 Caravan', DA40: 'Diamond DA40', DA42: 'Diamond DA42', P28A: 'Piper PA-28', SR20: 'Cirrus SR20', SR22: 'Cirrus SR22', BE36: 'Beechcraft Bonanza',
  EC35: 'Airbus H135', EC45: 'Airbus H145', EC30: 'Airbus H130', AS50: 'Airbus H125', A139: 'Leonardo AW139', A169: 'Leonardo AW169', R44: 'Robinson R44', R22: 'Robinson R22', B06: 'Bell 206', B407: 'Bell 407', H60: 'Sikorsky Black Hawk', S76: 'Sikorsky S-76',
};
const HELI = /^(EC|H1[2-7]|H60|H64|AS[356]|A1[0-6]9|R22|R44|R66|B0[67]|B4[0-3]|S76|S92|MI)/;
const CARGO = new Set('FDX UPS GTI CLX BCS DHK DHX DAE GEC CAO ABX ABW BOX TAY SQC CKS LCO MPH NCA CLU ICL AZG KYE PAC CSS CSG CYZ TPA MAA AJT WGN BDA GSS SWN'.split(' '));
export const KINDS = [['linie', 'Airline'], ['marfa', 'Cargo'], ['mic', 'Private and light'], ['heli', 'Helicopter'], ['mil', 'Military']];
export function kindOf(ac) {
  if (ac.mil) return 'mil';
  if (ac.cat === 'A7' || (ac.type && HELI.test(ac.type) && !/^A1[0-6]9N/.test(ac.type))) return 'heli';
  const p = ac.cs && /^[A-Z]{3}\d/.test(ac.cs) ? ac.cs.slice(0, 3) : '';
  if (p && CARGO.has(p)) return 'marfa';
  return p && ac.cat !== 'A1' ? 'linie' : 'mic';
}
export const SQUAWK = { 7500: 'Hijacking', 7600: 'Radio failure', 7700: 'General emergency' };
// Codurile de urgență din lista mondială (OpenSky) sunt des greșite. Contează doar dacă ultima poziție vine de la adsb.fi sau adsb.lol și are încă semnalul.
export const confirmed = a => !!a.raw && !/^os/.test(a.src || '');
export const alertCode = a => SQUAWK[a.sq] && confirmed(a) ? a.sq : '';
// Datele brute au uneori altitudini sau viteze imposibile: doar valorile plauzibile intră la recorduri (alt în metri, gs în m/s).
export const sane = a => !a.gnd && a.alt > 0 && a.alt <= 18000 && a.gs <= 390 && !(a.alt > 11000 && a.gs < 80) && !(a.alt > 1000 && a.gs < 30 && a.kind !== 'heli');
// Starea de urgență transmisă de avion (câmpul „emergency” din ADS-B)
export const EMERGENCY = { general: 'General emergency', lifeguard: 'Medical flight', minfuel: 'Low on fuel', nordo: 'Radio failure', unlawful: 'Unlawful interference', downed: 'Aircraft down' };
export const SRC = { adsb_icao: 'ADS-B', adsb_icao_nt: 'ADS-B', adsb_other: 'ADS-B', adsr_icao: 'ADS-R', tisb_icao: 'TIS-B', tisb_other: 'TIS-B', mlat: 'MLAT, worked out from several receivers', mode_s: 'Mode S', adsc: 'ADS-C, by satellite', os0: 'ADS-B', os1: 'ASTERIX', os2: 'MLAT, worked out from several receivers', os3: 'FLARM' };

// Companii redenumite, contopite sau care lipsesc din data/airlines.json: cod ICAO, nume, cod IATA (doar la cele care lipsesc)
export const AIRLINES = `TOM TUI Airways|TUI TUIfly|JAF TUI fly Belgium|TFL TUI fly Netherlands|BLX TUI fly Nordic|CCM Air Corsica|TAP TAP Air Portugal|TRA Transavia|AVA Avianca|LRC Avianca Costa Rica|SAS Scandinavian Airlines|AFL Aeroflot|CFG Condor|IBE Iberia|PGT Pegasus Airlines|THA Thai Airways|PDT Piedmont Airlines|SLI Aeromexico Connect|TGW Scoot|MXD Batik Air Malaysia|TVS Smartwings|LBT Nouvelair|MXA Mexicana|GAP PAL Express|MAC Air Arabia Maroc|LAN LATAM Airlines|SHT British Airways Shuttle
BEL Brussels Airlines=SN|JIA PSA Airlines=OH|EDV Endeavor Air=9E|MXY Breeze Airways=MX|ROU Air Canada Rouge=RV|FLE Flair Airlines=F8|QLK QantasLink=QF|HOP Air France HOP=A5|OCN Discover Airlines=4Y|LHX Lufthansa City Airlines=VL|EFW BA Euroflyer=A8|EAI Emerald Airlines=EA|ENT Enter Air=E4|NOS Neos=NO|SWT Swiftair=WT|FHY Freebird Airlines=FH|SFR FlySafair=FA|LVL LEVEL=LL|DWI Arajet=DM|MSC Air Cairo=SM|KNE flynas=XY|FAD flyadeal=F3|AKJ Akasa Air=QP|RYS Buzz=RR|LDA Lauda Europe=LW|MAY Malta Air=AL|GLR Central Mountain Air=9M|PVL PAL Airlines=PB|JSX JSX=XE|VTE Contour Airlines=LF|LXJ Flexjet|WUP Wheels Up|JRE flyExclusive|VJT VistaJet|NJE NetJets Europe|EJM Executive Jet Management|JTL Jet Linx|ASP AirSprint
BOX AeroLogic=3S|TAY ASL Airlines Belgium=3V|FPO ASL Airlines France=5O|ATN Air Transport International=8C|ABX ABX Air=GB|CKS Kalitta Air=K4|CSS SF Airlines=O3|CAO Air China Cargo=CA|CJT Cargojet=W8|DHK DHL Air UK=D0|DHX DHL International=ES|AHK Air Hong Kong=LD|AZG Silk Way West Airlines=7L|BDA Blue Dart Aviation=BZ|HKC Hong Kong Air Cargo=RH|CTM French Air and Space Force|RRR Royal Air Force|GAF German Air Force|IAM Italian Air Force|CFC Royal Canadian Air Force|BAF Belgian Air Force|ASY Royal Australian Air Force`.split(/[|\n]/).map(s => { const [n, iata = ''] = s.slice(4).split('='); return [s.slice(0, 3), iata, n]; });

const nf = new Intl.NumberFormat('en-GB'), nf1 = new Intl.NumberFormat('en-GB', { maximumFractionDigits: 1 });
export const N = x => nf.format(Math.round(x)), N1 = x => nf1.format(x);
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const DIRS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
export const compass = deg => DIRS[Math.round(((deg % 360) + 360) % 360 / 45) % 8];
export const hm = s => { s = Math.max(0, Math.round(s / 60)); const h = Math.floor(s / 60); return h ? `${h} h ${s % 60} min` : `${s} min`; };
export const clock = sec => new Date(sec * 1000).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });

export function gcDist(lo1, la1, lo2, la2) { // radiani -> radiani
  const s1 = Math.sin((la2 - la1) / 2), s2 = Math.sin((lo2 - lo1) / 2);
  return 2 * Math.asin(Math.min(1, Math.sqrt(s1 * s1 + Math.cos(la1) * Math.cos(la2) * s2 * s2)));
}
export function gcBearing(lo1, la1, lo2, la2) {
  const d = lo2 - lo1;
  return Math.atan2(Math.sin(d) * Math.cos(la2), Math.cos(la1) * Math.sin(la2) - Math.sin(la1) * Math.cos(la2) * Math.cos(d));
}
export function gcDest(lo, la, trk, ang) {
  const s = Math.sin(la) * Math.cos(ang) + Math.cos(la) * Math.sin(ang) * Math.cos(trk), la2 = Math.asin(s);
  return [lo + Math.atan2(Math.sin(trk) * Math.sin(ang) * Math.cos(la), Math.cos(ang) - Math.sin(la) * s), la2];
}
export function gcInterp(lo1, la1, lo2, la2, f) {
  const d = gcDist(lo1, la1, lo2, la2); if (d < 1e-9) return [lo1, la1];
  const a = Math.sin((1 - f) * d) / Math.sin(d), b = Math.sin(f * d) / Math.sin(d);
  const x = a * Math.cos(la1) * Math.cos(lo1) + b * Math.cos(la2) * Math.cos(lo2), y = a * Math.cos(la1) * Math.sin(lo1) + b * Math.cos(la2) * Math.sin(lo2), z = a * Math.sin(la1) + b * Math.sin(la2);
  return [Math.atan2(y, x), Math.atan2(z, Math.hypot(x, y))];
}
// Poziția estimată la momentul t, din ultima poziție, viteză și direcție.
export const MAX_DR = 900;
export function posAt(ac, t, out = {}) {
  const dt = Math.max(0, Math.min(MAX_DR, t - ac.t)), ang = ac.gnd ? 0 : ac.gs * dt / (R_KM * 1000), s = Math.sin(ac.trk), c = Math.cos(ac.trk);
  const la = ac.lat + ang * c - .5 * ang * ang * s * s * Math.tan(ac.lat);
  out.lat = la; out.lon = ac.lon + ang * s / Math.cos((la + ac.lat) / 2);
  out.alt = ac.gnd ? 0 : Math.max(0, ac.alt + ac.vr * Math.min(dt, 60)); return out;
}
// Punctul de pe Pământ aflat sub Soare.
export function subsolar(sec) {
  const d = sec / 86400 + 2440587.5 - 2451545, g = (357.529 + .98560028 * d) * RAD, q = 280.459 + .98564736 * d;
  const L = (q + 1.915 * Math.sin(g) + .02 * Math.sin(2 * g)) * RAD, e = (23.439 - 3.6e-7 * d) * RAD;
  const ra = Math.atan2(Math.cos(e) * Math.sin(L), Math.cos(L)), gmst = (18.697374558 + 24.06570982441908 * d) % 24 * 15 * RAD;
  let lon = ra - gmst; lon -= 2 * Math.PI * Math.floor((lon + Math.PI) / (2 * Math.PI));
  return [lon, Math.asin(Math.sin(e) * Math.sin(L))];
}
