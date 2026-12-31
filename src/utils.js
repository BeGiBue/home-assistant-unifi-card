/**
 * Reine Hilfsfunktionen (ohne DOM), damit sie mit `node --test` getestet werden können.
 */

const TYPE_RULES = [
  ["gateway", /^(UDM|UDR|UXG|UCG|UDW|USG|UDMA|EFG|UCK|UNVR)/i],
  ["switch", /^(USW|US-|US\d|USL|USM|USF|ECS|Flex|Switch)/i],
  ["camera", /^(UVC|G3|G4|G5|G6|AI ?Port|Camera|UP-?Cam)/i],
  ["phone", /^(UP-|UTP|Talk)/i],
  ["access", /^(UA-|Access|UAH)/i],
  ["ap", /^(U6|U7|UAP|UWB|UAL|UK|E7|U5|nano|AC-|BeaconHD|FlexHD|IW|Mesh|AP)/i],
];

/** Integrationen, aus denen die Karte Geräte liest (Core-Integration und Community-Integration UniFi Network+) */
const UNIFI_PLATFORMS = ["unifi", "unifi_network_plus"];

export const TYPE_ORDER = ["gateway", "switch", "ap", "camera", "phone", "access", "other", "external"];

const norm = (s) => String(s || "").trim().toLowerCase();

/** MAC-Adresse aus den Verbindungen eines Registry-Geräts */
export function macOf(d) {
  return ((d.connections || []).find((c) => c && c[0] === "mac") || [])[1] || "";
}

/** Registry-Gerät in die kurze Form für die Port-Erkennung bringen */
export function linkDevice(d, byDevice) {
  const name = d.name_by_user || d.name || "";
  return {
    id: d.id,
    name,
    haName: name,
    type: typeOf(d.model || ""),
    mac: macOf(d),
    entityIds: (byDevice[d.id] || []).map((e) => e.entity_id),
  };
}

/** Portname eines Sensors: "Port 5" -> 5, ein eigener Name ("NAS") bleibt Text */
function portIdOf(label) {
  const m = /^(?:port|anschluss)\s*0*(\d+)$/i.exec(label);
  return m ? Number(m[1]) : label;
}

/**
 * Die UniFi-Integration legt neben echten Geräten auch Dienst-Einträge an
 * (z. B. WLAN-SSIDs mit Modell "UniFi WLAN" oder den Controller). Die gehören nicht in die Topologie.
 */
export function isNetworkDevice(device) {
  if (!device) return false;
  if (device.entry_type === "service") return false;
  // "Network Controller" ist der Sammel-Eintrag von UniFi Network+, kein echtes Gerät
  return !/^(UniFi\s*(WLAN|Network|Protect|Client|Controller)|Network Controller$)/i.test(device.model || "");
}

/** Modellname -> Gerätetyp */
export function typeOf(model = "") {
  for (const [type, re] of TYPE_RULES) if (re.test(model)) return type;
  return "other";
}

const RATE_FACTORS = {
  "bit/s": 1e-6,
  "kbit/s": 1e-3,
  "mbit/s": 1,
  "gbit/s": 1e3,
  "b/s": 8e-6,
  "kb/s": 8e-3,
  "mb/s": 8,
  "gb/s": 8e3,
  "kib/s": 8.192e-3,
  "mib/s": 8.388608,
};

/** Wert + Einheit -> Mbit/s (null wenn nicht umrechenbar) */
export function toMbit(value, unit = "Mbit/s") {
  const n = Number(value);
  if (!Number.isFinite(n)) return null;
  const f = RATE_FACTORS[String(unit).toLowerCase()];
  return f === undefined ? n : n * f;
}

/** Datenrate für die Anzeige formatieren (Mbit/s) */
export function formatRate(mbit, locale) {
  if (mbit === null || mbit === undefined || !Number.isFinite(mbit)) return "–";
  if (mbit >= 1000) return `${(mbit / 1000).toLocaleString(locale, { maximumFractionDigits: 2 })} Gb/s`;
  if (mbit >= 100) return `${Math.round(mbit).toLocaleString(locale)} Mb/s`;
  if (mbit >= 1) return `${mbit.toLocaleString(locale, { maximumFractionDigits: 1 })} Mb/s`;
  return `${(mbit * 1000).toLocaleString(locale, { maximumFractionDigits: 0 })} kb/s`;
}

/** Leistung formatieren (W) */
export function formatPower(watt, locale) {
  if (watt === null || watt === undefined || !Number.isFinite(watt)) return "–";
  return `${watt.toLocaleString(locale, { maximumFractionDigits: 1 })} W`;
}

/**
 * Sucht beim Switch den Sensor für einen Port.
 * `states`: Array von { entity_id, attributes: { friendly_name, device_class, unit_of_measurement } }
 * `kind`: "poe" | "rx" | "tx"
 */
export function findPortEntity(states, port, kind, opts = {}) {
  if (port === undefined || port === null || port === "") return undefined;
  const wantClass = kind === "poe" ? "power" : "data_rate";
  const sensorKind = ["poe", "rx", "tx"].includes(kind);
  const domain = { poe_switch: "switch", cycle: "button" }[kind] || "sensor";
  // Port mit eigenem Namen (z. B. "NAS"): über Gerätenamen und Sensor-Art zuordnen
  if (typeof port === "string" && !/^\d+$/.test(port)) {
    const want = port.trim().toLowerCase();
    return states.find((s) => {
      const k = portSensorKey(s, opts);
      if (!k || k.kind !== kind) return false;
      const dc = s.attributes?.device_class;
      return k.label.toLowerCase() === want && (!sensorKind || !dc || dc === wantClass);
    });
  }
  const portRe = new RegExp(`(?:port|anschluss)[\\s_]*0*${Number(port)}(?!\\d)`, "i");
  const kindRe = {
    poe: /poe/i,
    rx: /(^|[\s_])rx([\s_]|$)|download|empfang/i,
    tx: /(^|[\s_])tx([\s_]|$)|upload|sende/i,
    poe_switch: /poe/i,
    cycle: /power[\s_-]*cycle|stromzyklus/i,
    link: /link[\s_-]*speed|verbindungsgeschwindigkeit/i,
  }[kind];
  return states.find((s) => {
    if (!String(s.entity_id).startsWith(`${domain}.`)) return false;
    // Die Art der Entität steht im translation_key (sprachunabhängig): "PoE Standard" ist keine "PoE Power"
    const tk = PORT_TK[opts.entities?.[s.entity_id]?.translation_key];
    if (tk && tk !== kind) return false;
    if (opts.entities?.[s.entity_id]?.translation_key === "port_poe_standard") return false;
    const name = `${s.attributes?.friendly_name || ""} ${s.entity_id}`;
    // Mit passendem translation_key zählt der Name der Messung nicht: Er hängt von der Sprache ab
    if (!portRe.test(name) || (tk !== kind && !kindRe.test(name))) return false;
    // Ohne translation_key: Text-Sensor "PoE Standard" (z. B. 802.3at) nicht für die Leistung verwenden
    if (kind === "poe" && /poe[\s_-]*(standard|norm)/i.test(name)) return false;
    const dc = s.attributes?.device_class;
    return !sensorKind || !dc || dc === wantClass;
  });
}

const PORT_TK = {
  port_link_speed: "link",
  port_poe_power: "poe",
  port_download: "rx",
  port_upload: "tx",
  port_poe_switch: "poe_switch",
  power_cycle_port: "cycle",
  // Schlüssel der UniFi-Integration von Home Assistant
  port_bandwidth_rx: "rx",
  port_bandwidth_tx: "tx",
  poe_port_control: "poe_switch",
  port_power_cycle: "cycle",
};
const PORT_SUFFIX = [
  ["sensor", "link", /\s*(link[\s-]*speed|verbindungsgeschwindigkeit)$/i],
  ["sensor", "poe", /\s*poe[\s-]*(power|leistung)$/i],
  ["sensor", "rx", /\s*download$/i],
  ["sensor", "tx", /\s*upload$/i],
  ["switch", "poe_switch", /\s*poe$/i],
  ["button", "cycle", /\s*(power[\s-]*cycle|stromzyklus)$/i],
];

/**
 * Port-Sensor (UniFi Network+) in Art und Port-Namen zerlegen. Die Sensoren heißen
 * "{Gerät} {Portname} {Messwert}", der Portname ist der in UniFi vergebene Name ("Port 5", "NAS", …).
 * opts: { deviceName, entities } – entities = hass.entities (translation_key macht die Art sprachunabhängig)
 */
export function portSensorKey(s, opts = {}) {
  if (!s) return null;
  const domain = String(s.entity_id).split(".")[0];
  let name = String(s.attributes?.friendly_name || "").trim();
  const dn = String(opts.deviceName || "").trim();
  if (dn && name.toLowerCase().startsWith(dn.toLowerCase())) name = name.slice(dn.length).trim();
  const tk = PORT_TK[opts.entities?.[s.entity_id]?.translation_key];
  for (const [dom, kind, re] of PORT_SUFFIX) {
    if (dom === domain && re.test(name) && (!tk || tk === kind)) return { kind, label: name.replace(re, "").trim() };
  }
  return null;
}

/** Zahl aus einem State lesen (null bei unavailable/unknown) */
export function numericState(stateObj) {
  if (!stateObj) return null;
  const n = Number(stateObj.state);
  return Number.isFinite(n) ? n : null;
}

/** Only a single color value may enter an inline CSS declaration. */
function isColorValue(value, depth = 0) {
  if (depth > 8) return false;
  if (/^#[0-9a-f]{3}(?:[0-9a-f]|[0-9a-f]{3}|[0-9a-f]{5})?$/i.test(value)) return true;
  if (/^(?:rgb|rgba|hsl|hsla)\(\s*[-+0-9.,%/\s]+\)$/i.test(value)) return true;
  if (/^[a-z]+$/i.test(value)) return true;
  const variable = /^var\(\s*--[a-z0-9_-]+\s*(?:,\s*(.+))?\)$/i.exec(value);
  return !!variable && (!variable[1] || isColorValue(variable[1].trim(), depth + 1));
}

/** HA-Farbwert (ui_color liefert z.B. "red" oder "#ff0000") in CSS umwandeln */
export function resolveColor(value, fallback) {
  if (typeof value === "string") {
    const color = value.trim();
    if (/^[a-z-]+$/i.test(color)) return `var(--${color}-color, ${fallback})`;
    if (isColorValue(color)) return color;
  }
  if (Array.isArray(value) && value.length === 3 && value.every((n) => typeof n === "number" && Number.isFinite(n) && n >= 0 && n <= 255)) {
    return `rgb(${value.join(",")})`;
  }
  return fallback;
}

/** Validate the scheme before HTML escaping a configured image URL. */
export function safeImageUrl(value, base = globalThis.location?.href || "http://localhost/") {
  if (typeof value !== "string") return null;
  const image = value.trim();
  if (!image || /[\u0000-\u001f\u007f]/.test(image)) return null;
  if (/^data:image\/(?:png|jpeg|gif|webp|avif);base64,[a-z0-9+/=]+$/i.test(image)) return image;
  try {
    const url = new URL(image, base);
    return ["http:", "https:"].includes(url.protocol) && !url.username && !url.password ? image : null;
  } catch {
    return null;
  }
}

/** Geräteliste in einen Baum nach Elternbeziehung bringen */
export function buildTree(devices) {
  const ids = new Set(devices.map((d) => d.id));
  const children = {};
  devices.forEach((d) => {
    if (d.parent && ids.has(d.parent)) (children[d.parent] ||= []).push(d);
  });
  const rank = (d) => TYPE_ORDER.indexOf(d.type);
  const sortFn = (a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name);
  Object.values(children).forEach((list) => list.sort(sortFn));
  const roots = devices.filter((d) => !d.parent || !ids.has(d.parent)).sort(sortFn);
  return { roots, children };
}

/**
 * Bestimmt das übergeordnete Gerät jedes Geräts.
 * Reihenfolge: 1. in der Karte gesetzt (`cfgParent`), 2. aus der Geräte-Registry (`viaParent`),
 * 3. wenn `auto` aktiv ist: Switches hängen am Gateway, alle anderen am einzigen Switch
 *    (gibt es mehrere Switches, hängen sie am Gateway und können per `parent` zugeordnet werden).
 */
export function resolveParents(devices, auto = true) {
  const byId = Object.fromEntries(devices.map((d) => [d.id, d]));
  const valid = (id, self) => id && id !== self && Object.hasOwn(byId, id);
  const parentOf = {};
  devices.forEach((d) => {
    parentOf[d.id] = valid(d.cfgParent, d.id) ? d.cfgParent : valid(d.viaParent, d.id) ? d.viaParent : null;
  });

  if (auto) {
    const gateway = devices.find((d) => d.type === "gateway");
    const switches = devices.filter((d) => d.type === "switch");
    devices.forEach((d) => {
      if (parentOf[d.id] || d.type === "gateway") return;
      if (d.type === "switch") parentOf[d.id] = gateway ? gateway.id : null;
      else if (switches.length === 1) parentOf[d.id] = switches[0].id;
      else parentOf[d.id] = gateway ? gateway.id : null;
    });
  }

  // Zyklen auflösen (z. B. A -> B -> A durch falsche Konfiguration)
  devices.forEach((d) => {
    const seen = new Set([d.id]);
    let cur = parentOf[d.id];
    while (cur) {
      if (seen.has(cur)) {
        parentOf[d.id] = null;
        break;
      }
      seen.add(cur);
      cur = parentOf[cur];
    }
  });

  return devices.map((d) => ({ ...d, parent: parentOf[d.id] }));
}

/**
 * Alle UniFi-Netzwerkgeräte aus der Geräte-/Entitäts-Registry von Home Assistant
 * (`hass.devices` / `hass.entities`, auch für Nicht-Administratoren verfügbar).
 * Liefert die Geräteliste und die Entitäten pro Gerät.
 */
export function collectUnifiDevices(hass, configEntry) {
  const byDevice = {};
  Object.values(hass?.entities || {}).forEach((e) => {
    if (e.device_id) (byDevice[e.device_id] ||= []).push(e);
  });
  let list = Object.values(hass?.devices || {}).filter((d) => {
    const own = byDevice[d.id] || [];
    if (!own.some((e) => UNIFI_PLATFORMS.includes(e.platform)) || !isNetworkDevice(d)) return false;
    if (configEntry && !(d.config_entries || []).includes(configEntry)) return false;
    const ubnt = /ubiquiti|ubnt|unifi/i.test(d.manufacturer || "");
    return ubnt || typeOf(d.model || "") !== "other";
  });
  // Laufen Core-Integration und UniFi Network+ parallel, gibt es dasselbe Gerät doppelt:
  // Das Network+-Gerät wird (über den Namen) in das Core-Gerät eingemischt, seine Entitäten bleiben nutzbar.
  const isPlus = (d) => (byDevice[d.id] || []).some((e) => e.platform === "unifi_network_plus");
  const isCore = (d) => (byDevice[d.id] || []).some((e) => e.platform === "unifi");
  const core = new Map();
  list.filter((d) => isCore(d) && !isPlus(d)).forEach((d) => {
    [d.name, d.name_by_user].filter(Boolean).forEach((n) => core.set(norm(n), d));
  });
  list = list.filter((d) => {
    if (!isPlus(d) || isCore(d)) return true;
    const target = core.get(norm(d.name_by_user)) || core.get(norm(d.name));
    if (!target) return true;
    byDevice[target.id] = [...(byDevice[target.id] || []), ...(byDevice[d.id] || [])];
    return false;
  });
  return { list, byDevice };
}

/**
 * Erkennt automatisch, welches Gerät an welchem Port eines Switches/Gateways hängt.
 * Quelle: die Port-Sensoren „Port N Link Speed“ von UniFi Network+ (Attribute connected_mac / connected_device).
 * devices: [{id, name, type, mac, entityIds}], states: hass.states
 * Ergebnis: { [kindId]: { parent, ports: [..] } } – mehrere Ports zum selben Elternteil = Link Aggregation.
 */
export function detectLinks(devices, states, entities = {}) {
  const byMac = Object.create(null);
  // Device names are external data and may equal Object.prototype keys.
  const byName = Object.create(null);
  devices.forEach((d) => {
    if (d.mac) byMac[norm(d.mac)] = d;
    if (d.name) byName[norm(d.name)] = d;
  });
  // Der Name im Controller kann vom (umbenannten) HA-Namen abweichen: zusätzlich über haName finden
  devices.forEach((d) => {
    if (d.haName && !byName[norm(d.haName)]) byName[norm(d.haName)] = d;
  });
  const rank = { gateway: 0, switch: 1 };
  const rankOf = (d) => rank[d.type] ?? 2;
  const found = {};
  devices.forEach((p) => {
    if (!(p.type in rank)) return;
    (p.entityIds || []).forEach((id) => {
      const s = states?.[id];
      if (!s) return;
      const a = s.attributes || {};
      const k = portSensorKey({ entity_id: id, attributes: a }, { deviceName: p.haName || p.name, entities });
      if (!k || k.kind !== "link" || !k.label) return;
      const portId = portIdOf(k.label);
      const child = (a.connected_mac && byMac[norm(a.connected_mac)]) || (a.connected_device && byName[norm(a.connected_device)]);
      if (!child || child.id === p.id) return;
      (((found[child.id] ||= {})[p.id]) ||= []).push(portId);
    });
  });
  const out = {};
  const byId = Object.fromEntries(devices.map((d) => [d.id, d]));
  Object.entries(found).forEach(([cid, parents]) => {
    const child = byId[cid];
    // Nur Eltern, die in der Hierarchie über dem Kind stehen (Gateway > Switch > Rest);
    // gleichrangige Geräte (zwei Switches sehen sich gegenseitig) bleiben der manuellen Zuordnung überlassen.
    const cands = Object.keys(parents)
      .filter((pid) => rankOf(byId[pid]) < rankOf(child))
      .sort((x, y) => rankOf(byId[x]) - rankOf(byId[y]));
    if (!cands.length) return;
    const ports = [...new Set(parents[cands[0]])].sort((x, y) =>
      typeof x === "number" && typeof y === "number" ? x - y : typeof x === "number" ? -1 : typeof y === "number" ? 1 : String(x).localeCompare(String(y))
    );
    out[cid] = { parent: cands[0], ports };
  });

  // Zweite Quelle: der Sensor „Uplink“ von UniFi Network+ (translation_key device_uplink).
  // Zustand = Name des übergeordneten Geräts, Attribut `port` = Port an diesem Gerät (uplink_remote_port).
  // Die Link-Speed-Sensoren haben Vorrang (MAC-genau, Link Aggregation); der Uplink-Sensor füllt Lücken,
  // z. B. wenn die Port-Sensoren deaktiviert sind (sie sind standardmäßig aus). Er ist gerichtet, daher
  // sind auch kaskadierte Switches (Switch an Switch) eindeutig.
  devices.forEach((child) => {
    if (out[child.id] || child.type === "gateway") return;
    for (const id of child.entityIds || []) {
      const s = states?.[id];
      if (!s || !String(id).startsWith("sensor.")) continue;
      const tk = entities?.[id]?.translation_key;
      const named = !tk && /(^|\s)uplink$/i.test(String(s.attributes?.friendly_name || "").trim());
      if (tk !== "device_uplink" && !named) continue;
      if (["unavailable", "unknown", "", "none"].includes(String(s.state).toLowerCase())) continue;
      const parent = byName[norm(s.state)];
      if (!parent || parent.id === child.id || !(parent.type in rank)) continue;
      const n = Number(s.attributes?.port);
      out[child.id] = { parent: parent.id, ports: Number.isInteger(n) && n > 0 ? [n] : [] };
      break;
    }
  });
  return out;
}

/**
 * Erkannte Port-Zuordnung als Geräte-Einträge für die Konfiguration (Editor-Button).
 * Es werden nur leere Felder gefüllt; was der Nutzer selbst eingetragen hat, bleibt unverändert.
 * Bei Link Aggregation (mehrere Ports) werden nur Eltern und Ports eingetragen – die Karte addiert die Ports selbst.
 * Ergebnis: { devices: neue devices[]-Liste, changed: Anzahl betroffener Geräte }
 */
export function buildAutoDeviceEntries(list, byDevice, states, existing = [], entities = {}) {
  const devs = list.map((d) => linkDevice(d, byDevice));
  const links = detectLinks(devs, states, entities);
  const out = (existing || []).map((e) => ({ ...e, ...(e.auto_detected ? { auto_detected: { ...e.auto_detected } } : {}) }));
  const empty = (v) => v === undefined || v === null || v === "";
  let changed = 0;

  // Felder, die die Automatik geschrieben hat, merkt sich der Eintrag in `auto_detected` (Feld -> Wert).
  // Beim erneuten Lauf werden nur Felder aktualisiert, die noch genau diesen Wert haben.
  // Alles andere (selbst eingetragen oder nachträglich geändert) bleibt unangetastet.
  const apply = (entry, wanted) => {
    const auto = (entry.auto_detected ||= {});
    let touched = false;
    ["name", "parent", "switch_port", "poe_entity", "down_entity", "up_entity"].forEach((k) => {
      const w = wanted[k];
      const cur = entry[k];
      const owned = auto[k] !== undefined && String(cur) === String(auto[k]);
      if (empty(cur)) {
        delete auto[k];
        if (w) {
          entry[k] = w;
          auto[k] = w;
          touched = true;
        }
      } else if (owned) {
        if (!w) {
          delete entry[k];
          delete auto[k];
          touched = true;
        } else if (String(w) !== String(cur)) {
          entry[k] = w;
          auto[k] = w;
          touched = true;
        }
      } else {
        delete auto[k]; // vom Nutzer geändert oder selbst eingetragen: bleibt manuell
      }
    });
    if (!Object.keys(auto).length) delete entry.auto_detected;
    return touched;
  };

  // Jedes UniFi-Gerät bekommt einen Eintrag (damit er einzeln gelöscht werden kann); Port-Zuordnung kommt dazu, wenn erkannt.
  devs.forEach((dev) => {
    const l = links[dev.id];
    const wanted = { name: dev.name };
    if (l) {
      const parentStates = (byDevice[l.parent] || []).map((e) => states[e.entity_id]).filter(Boolean);
      wanted.parent = l.parent;
      wanted.switch_port = l.ports.join(", ");
      if (l.ports.length === 1) {
        const p = l.ports[0];
        const o = { deviceName: devs.find((x) => x.id === l.parent)?.haName, entities };
        wanted.poe_entity = findPortEntity(parentStates, p, "poe", o)?.entity_id;
        wanted.down_entity = findPortEntity(parentStates, p, "tx", o)?.entity_id;
        wanted.up_entity = findPortEntity(parentStates, p, "rx", o)?.entity_id;
      }
    }
    let entry = out.find((e) => e.device === dev.id);
    if (!entry) {
      entry = { device: dev.id };
      out.push(entry);
    }
    if (apply(entry, wanted)) changed++;
  });
  return { devices: out, changed };
}

/** Port-Angabe als Liste: 5, "5", "6, 7" oder [6, 7] -> [6, 7] (mehrere Ports = Link Aggregation) */
export function parsePorts(value) {
  if (value === undefined || value === null || value === "") return [];
  let raw;
  if (Array.isArray(value)) raw = value;
  else {
    const str = String(value).trim();
    // nur Zahlen: "6 7", "6, 7"; sonst Namen, getrennt durch Komma/Semikolon ("NAS 1; NAS 2")
    raw = /^[\d\s,;]+$/.test(str) ? str.split(/[,;\s]+/) : str.split(/[,;]/);
  }
  const out = [];
  raw.forEach((x) => {
    const t = String(x).trim();
    if (!t) return;
    const n = Number(t);
    const v = /^\d+$/.test(t) ? n : t;
    if (v === 0 || out.includes(v)) return;
    out.push(v);
  });
  return out;
}

/** Reduziert eine Messreihe auf höchstens n Punkte (Mittelwert je Abschnitt). */
export function downsample(values, n = 120) {
  const v = (values || []).filter(Number.isFinite);
  if (v.length <= n) return v;
  const step = v.length / n;
  const out = [];
  for (let i = 0; i < n; i++) {
    const chunk = v.slice(Math.floor(i * step), Math.floor((i + 1) * step) || undefined);
    if (chunk.length) out.push(chunk.reduce((a, b) => a + b, 0) / chunk.length);
  }
  return out;
}

/** SVG-Pfade (Linie und Fläche) für einen kleinen Verlaufsgraphen. */
export function sparkline(values, w = 100, h = 30, pad = 2) {
  const v = (values || []).filter(Number.isFinite);
  if (v.length < 2) return null;
  const min = Math.min(...v);
  const max = Math.max(...v);
  const span = max - min || 1;
  const pts = v.map((y, i) => [(i / (v.length - 1)) * w, h - pad - ((y - min) / span) * (h - 2 * pad)]);
  const line = "M" + pts.map((p) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(" L");
  return { line, area: `${line} L${w},${h} L0,${h} Z`, min, max };
}

/** Dauer in Sekunden als kurzer Text: "3 T 4 Std 12 Min" / "3d 4h 12m" */
export function formatDuration(seconds, lang = "en") {
  const s = Math.max(0, Math.floor(Number(seconds)));
  if (!Number.isFinite(s)) return "–";
  const key = String(lang).toLowerCase().split(/[-_]/)[0];
  const units = { de: ["T", "Std", "Min"], es: ["d", "h", "min"], fr: ["j", "h", "min"], it: ["g", "h", "min"], pt: ["d", "h", "min"], uk: ["д", "год", "хв"] };
  const own = Object.hasOwn(units, key);
  const [ud, uh, um] = own ? units[key] : ["d", "h", "m"];
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sep = own ? " " : "";
  const parts = [];
  if (d) parts.push(`${d}${sep}${ud}`);
  if (d || h) parts.push(`${h}${sep}${uh}`);
  parts.push(`${m}${sep}${um}`);
  return parts.join(" ");
}

/** Betriebszeit eines Geräts in Sekunden aus einem Uptime-Sensor (Zeitstempel oder Dauer); null wenn unbekannt */
export function uptimeSeconds(stateObj, now = Date.now()) {
  if (!stateObj || ["unavailable", "unknown", ""].includes(stateObj.state)) return null;
  const a = stateObj.attributes || {};
  if (a.device_class === "timestamp" || /^\d{4}-\d{2}-\d{2}T/.test(stateObj.state)) {
    const t = Date.parse(stateObj.state);
    return Number.isFinite(t) ? Math.max(0, (now - t) / 1000) : null;
  }
  const n = Number(stateObj.state);
  if (!Number.isFinite(n)) return null;
  const f = { s: 1, min: 60, h: 3600, d: 86400 }[String(a.unit_of_measurement || "s").toLowerCase()] ?? 1;
  return n * f;
}

/** Latenz-Sensoren (WAN-Ping): an UniFi-Geräten sowie global (UniFi Network+) */
export function detectLatency(devs, states) {
  const defs = [];
  (devs || []).forEach((d) =>
    (d.entityIds || []).forEach((id) => {
      if (id.startsWith("sensor.") && /laten(c|z)/i.test(id) && states[id]) defs.push({ entity: id, dev: d.name });
    })
  );
  Object.values(states || {}).forEach((s) => {
    const id = s.entity_id;
    if (id.startsWith("sensor.") && /wan.*laten(c|z)/i.test(id) && !defs.some((x) => x.entity === id)) defs.push({ entity: id, global: true });
  });
  return defs;
}

/** Anzeigename und Symbol eines Latenz-Sensors */
export function latencyLabel(def, s, wanLabel = "WAN") {
  const fn = s?.attributes?.friendly_name || def.entity;
  let name = def.name;
  if (!name && def.global) name = wanLabel;
  if (!name) {
    name = fn;
    if (def.dev && name.toLowerCase().startsWith(def.dev.toLowerCase())) name = name.slice(def.dev.length);
    name = name.replace(/\s*(wan\s*)?laten(cy|z)\s*$/i, "").replace(/^\s*(wan\s*)?laten(cy|z)\s*/i, "").trim() || fn;
  }
  const guess = /cloudflare/i.test(name) ? "mdi:cloud-outline" : /google/i.test(name) ? "mdi:google" : /microsoft/i.test(name) ? "mdi:microsoft" : null;
  return { name, icon: def.icon || s?.attributes?.icon || guess || "mdi:network-outline" };
}

/** WAN-Durchsatz-Sensoren (Download/Upload) am Namen erkennen; Speedtest, Verfügbarkeit usw. werden ignoriert */
export function detectWan(states) {
  const find = (re) =>
    Object.values(states || {})
      .filter((s) => s.entity_id.startsWith("sensor."))
      .filter((s) => {
        const txt = `${s.entity_id} ${s.attributes?.friendly_name || ""}`;
        return (
          /wan/i.test(txt) &&
          re.test(txt) &&
          !/speed_?test|usage|total|volume|laten(c|z)|availab|verf[uü]gbar|paketverlust|packet|abbr|drops|monat/i.test(txt) &&
          !/wan_?[2-9]/i.test(s.entity_id)
        );
      })
      .map((s) => s.entity_id)
      .sort()[0];
  return {
    down: find(/(download|downstream|_down\b|\bdown\b)/i),
    up: find(/(upload|upstream|_up\b|\bup\b)/i),
  };
}

/** Erkannte Latenz-Sensoren als Einträge ergänzen (nur fehlende; vorhandene und gelöschte Entscheidungen bleiben) */
export function mergeLatencyEntries(existing, defs, states, wanLabel) {
  const out = (existing || []).map((x) => (typeof x === "string" ? { entity: x } : { ...x }));
  let added = 0;
  defs.forEach((d) => {
    if (out.some((x) => x.entity === d.entity)) return;
    const l = latencyLabel(d, states[d.entity], wanLabel);
    out.push({ entity: d.entity, name: l.name, icon: l.icon });
    added++;
  });
  return { entries: out, added };
}

const ICON_GUESS = [
  [/nas|synology|diskstation|qnap|truenas|unraid/i, "mdi:nas"],
  [/drucker|printer|brother|epson|canon|hp[\s-]?(laser|officejet)/i, "mdi:printer"],
  [/macbook|laptop|notebook|thinkpad/i, "mdi:laptop"],
  [/imac|mac[\s-]?(mini|studio|pro)?$|desktop|(^|[\s-])pc($|[\s-])|workstation/i, "mdi:desktop-tower-monitor"],
  [/server|proxmox|esxi|docker/i, "mdi:server"],
  [/\btv\b|fernseher|television|samsung[\s-]?q|lg[\s-]?(oled|webos)|apple[\s-]?tv|chromecast|fire[\s-]?tv|shield/i, "mdi:television"],
  [/playstation|ps[345]|xbox|nintendo|switch[\s-]?oled/i, "mdi:controller"],
  [/home[\s-]?assistant|homeassistant|raspberry|\bpi\b|\bha\b/i, "mdi:home-assistant"],
  [/hue|bridge|zigbee|shelly|tasmota/i, "mdi:lightning-bolt-circle"],
  [/sonos|denon|marantz|yamaha|receiver|avr/i, "mdi:speaker"],
  [/camera|kamera|cam\b/i, "mdi:cctv"],
  [/switch|hub/i, "mdi:switch"],
];

/**
 * Vorschläge für externe Geräte aus der Portbelegung: Geräte, die an einem Port des Switches/Gateways hängen
 * (Sensor „Port N Link Speed“ von UniFi Network+ mit connected_device/connected_mac), aber kein UniFi-Gerät sind.
 * Mehrere Ports zum selben Gerät ergeben eine Link Aggregation. Bereits vorhandene externe Geräte werden übersprungen.
 * Ergebnis: [{ name, parent, parentName, ports, ip, mac, icon, entity }]
 */
export function suggestExternalDevices(list, byDevice, states, entities = {}, existing = []) {
  const devs = list.map((d) => linkDevice(d, byDevice));
  const knownMac = new Set(devs.map((d) => norm(d.mac)).filter(Boolean));
  const knownName = new Set(devs.map((d) => norm(d.name)).filter(Boolean));
  const groups = {};
  devs.forEach((p) => {
    if (p.type !== "switch" && p.type !== "gateway") return;
    p.entityIds.forEach((id) => {
      const s = states?.[id];
      if (!s) return;
      const a = s.attributes || {};
      const k = portSensorKey({ entity_id: id, attributes: a }, { deviceName: p.name, entities });
      if (!k || k.kind !== "link" || !k.label) return;
      if (!a.connected_device && !a.connected_mac) return;
      if ((a.connected_mac && knownMac.has(norm(a.connected_mac))) || (a.connected_device && knownName.has(norm(a.connected_device)))) return; // UniFi-Gerät
      const portId = portIdOf(k.label);
      const key = `${p.id}|${norm(a.connected_mac) || norm(a.connected_device)}`;
      const g = (groups[key] ||= { name: a.connected_device || a.connected_mac, parent: p.id, parentName: p.name, ports: [], ip: a.connected_ip || "", mac: a.connected_mac || "", linkSensor: id });
      if (!g.ports.includes(portId)) g.ports.push(portId);
      if (!g.ip && a.connected_ip) g.ip = a.connected_ip;
    });
  });
  const skip = (g) =>
    (existing || []).some((e) => {
      if (!e) return false;
      if (norm(e.name) === norm(g.name)) return true;
      const ep = parsePorts(e.switch_port).map(String);
      return e.parent === g.parent && g.ports.some((p) => ep.includes(String(p)));
    });
  const trackers = Object.values(states || {}).filter((s) => s.entity_id.startsWith("device_tracker."));
  return Object.values(groups)
    .filter((g) => !skip(g))
    .map((g) => {
      g.ports.sort((x, y) => (typeof x === "number" && typeof y === "number" ? x - y : String(x).localeCompare(String(y))));
      const tr = trackers.find((s) => {
        const a = s.attributes || {};
        const mac = a.mac || a.mac_address;
        return (g.mac && mac && norm(mac) === norm(g.mac)) || (a.friendly_name && norm(a.friendly_name) === norm(g.name));
      });
      const icon = (ICON_GUESS.find(([re]) => re.test(g.name)) || [])[1] || "mdi:ethernet";
      // Status: der Link-Speed-Sensor des Ports (verfügbar, solange das Kabel steckt) ist verlässlicher als ein Tracker
      return { ...g, icon, entity: g.linkSensor || tr?.entity_id || "" };
    })
    .sort((x, y) => x.parentName.localeCompare(y.parentName) || String(x.ports[0]).localeCompare(String(y.ports[0]), undefined, { numeric: true }));
}
