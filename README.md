<p align="center">
  <img src="https://raw.githubusercontent.com/BeGiBue/home-assistant-unifi-card/main/images/unifi-card-logo-160.png?v=2" alt="UniFi Card" width="160">
</p>

# UniFi Card

**English** | [Deutsch](https://github.com/BeGiBue/home-assistant-unifi-card#deutsch)

## English

Home Assistant card that shows your UniFi network as a topology: gateway → switches → access points, cameras and other devices. Every connection shows PoE power and data rates.

<img src="https://raw.githubusercontent.com/BeGiBue/home-assistant-unifi-card/main/screenshots/unifi-normal-350-light.png?v=2" width="350" alt="UniFi topology with gateway, switch, two access points and a PC, 350 px wide, light theme">

### Features

- Reads devices directly from the [UniFi integration](https://www.home-assistant.io/integrations/unifi/) without an extra backend
- Optional [UniFi Network+](https://github.com/42bios/unifi-network-plus): port usage, hierarchy and WAN data are detected automatically
- Animated lines for PoE, download and upload, PoE budget per switch, link aggregation
- Tap a device for status, IP, uptime and restart. Tap a connection to turn PoE off/on or power-cycle it
- Internet throughput and ping with history
- Adapts to the width: tree, compact tiles or list. Follows your theme. Visual editor

The card follows the language of Home Assistant: English, French, German, Italian, Portuguese, Spanish and Ukrainian. All other languages show English.

### Requirements

- Home Assistant with the UniFi integration and/or UniFi Network+.
- A current Home Assistant version (the editor uses the `object` selector with `fields`).

### Installation

1. Open the card in the Marketplace and install it:

   [![Open in the Marketplace](https://my.home-assistant.io/badges/hacs_repository.svg)](https://my.home-assistant.io/redirect/hacs_repository/?owner=BeGiBue&repository=home-assistant-unifi-card&category=plugin)

   Without the button: go to Settings → Marketplace and search for "UniFi Card". Before Home Assistant 2026.11 the same button opens HACS.
2. Reload the browser. The Marketplace adds the dashboard resource itself. If you manage resources in YAML, add the line shown in the install dialog.

### Quick start

Add a card and choose "UniFi Network Card". Without further settings it shows all UniFi devices.

To show values on the connections, the card needs the switch's port sensors (PoE power, download/upload or RX/TX). They are **disabled by default** in both integrations and must be enabled on the switch under *Entities*.

### How the card detects your network

**Hierarchy (what connects to what).** For each device the card uses the first available source:

1. `devices[].parent` in the card ("Upstream device" in the editor)
2. the relationship from the Home Assistant device registry
3. with UniFi Network+: the detected port usage (see below)
4. with `auto_parent: true` a rule of thumb: switches connect to the gateway and all other devices to the only switch. With several switches they connect to the gateway until you assign the right switch with `parent`.

**Port (for PoE and data values).** A connection's values come from the port sensors of the upstream device. The port is set in `devices[].switch_port` or detected automatically with UniFi Network+. The card finds the sensors by their type or by name ("Port 5 PoE Power", "… Download", "… RX"). If the names don't match, set `poe_entity`, `down_entity` and `up_entity` on the device directly. A port sensor measures from the switch's point of view: data received on the port is the upload of the connected device. The card converts this. If the arrows are still reversed for you, set `swap_port_direction: true`.

**With UniFi Network+.** The card reads devices from the core integration and from Network+, even when both run in parallel. Devices with the same name are merged. Network+ adds:

- **Port usage:** the "Port N Link Speed" sensors name the device at the other end of the cable. The card uses this to assign access points, cameras and switches to the right port. Several ports to the same device count as link aggregation.
- **Uplink:** the "Uplink" sensor of each access point and switch (Network+ 0.3 and later, enabled by default) names the upstream device and port. It works without link speed sensors and detects switches connected to another switch. If both sources exist, the link speed sensors win.
- **Named ports:** ports renamed in UniFi ("NAS") work too. You can enter the name in `switch_port`.
- **WAN throughput and WAN latency** for the internet and ping tiles.

Manual settings always take precedence over detection.

**Automatic detection in the editor.** The **"Restart automatic detection"** button (below the device list) writes everything detected into the configuration: one entry per UniFi device in `devices`, the ping sensors in `latency_entities` and the internet sensors. It also sets `managed: true`. From then on the card shows only what is in the list, so a deleted entry hides the device. Clicking again only updates fields that the detection wrote itself (stored in `auto_detected`), e.g. after moving a cable. Your own values stay unchanged. For a new card, detection runs once when the editor first opens. With `managed: false` the card shows everything again.

Independent community project with no affiliation to Ubiquiti or Home Assistant. UniFi is a trademark of Ubiquiti Inc. License: [AGPL-3.0-only](https://github.com/BeGiBue/home-assistant-unifi-card/blob/main/LICENSE).

## Deutsch

[English](https://github.com/BeGiBue/home-assistant-unifi-card#english) | **Deutsch**

Home-Assistant-Karte, die dein UniFi-Netzwerk als Topologie zeigt: Gateway → Switches → Access Points, Kameras und weitere Geräte. An jeder Verbindung stehen PoE-Leistung und Datenraten.

<img src="https://raw.githubusercontent.com/BeGiBue/home-assistant-unifi-card/main/screenshots/unifi-normal-350-light.png?v=2" width="350" alt="UniFi-Topologie mit Gateway, Switch, zwei Access Points und PC, 350 px breit, helles Theme">

### Funktionen

- Liest die Geräte direkt aus der [UniFi-Integration](https://www.home-assistant.io/integrations/unifi/) ohne zusätzliches Backend
- Optional mit [UniFi Network+](https://github.com/42bios/unifi-network-plus): Portbelegung, Hierarchie und WAN-Daten werden automatisch erkannt
- Animierte Linien für PoE, Download und Upload, PoE-Budget je Switch, Link Aggregation
- Tippen auf ein Gerät zeigt Status, IP und Betriebszeit und bietet einen Neustart. Tippen auf eine Verbindung schaltet PoE aus oder ein oder startet PoE neu
- Internet-Durchsatz und Ping mit Verlauf
- Passt sich der Breite an: Baum, kompakte Kacheln oder Liste. Folgt dem Theme. Grafischer Editor

Die Karte folgt der Sprache von Home Assistant: Deutsch, Englisch, Französisch, Italienisch, Portugiesisch, Spanisch und Ukrainisch. Bei allen anderen Sprachen erscheint sie auf Englisch.

### Voraussetzungen

- Home Assistant mit der UniFi-Integration und/oder UniFi Network+.
- Eine aktuelle Home-Assistant-Version (der Editor nutzt den `object`-Selektor mit `fields`).

### Installation

1. Karte im Marketplace öffnen und installieren:

   [![Im Marketplace öffnen](https://my.home-assistant.io/badges/hacs_repository.svg)](https://my.home-assistant.io/redirect/hacs_repository/?owner=BeGiBue&repository=home-assistant-unifi-card&category=plugin)

   Ohne Button: Einstellungen → Marketplace, nach „UniFi Card“ suchen. Vor Home Assistant 2026.11 führt derselbe Button zu HACS.
2. Browser neu laden. Die Dashboard-Ressource trägt der Marketplace selbst ein. Wer Ressourcen in YAML pflegt, ergänzt die Zeile aus dem Installationsdialog.

### Schnellstart

Karte hinzufügen und „UniFi Network Card“ wählen. Ohne weitere Einstellungen zeigt sie alle UniFi-Geräte an.

Damit an den Verbindungen Werte stehen, braucht die Karte die Port-Sensoren des Switches (PoE-Leistung, Download/Upload bzw. RX/TX). Sie sind in beiden Integrationen **standardmäßig deaktiviert** und müssen am Switch unter *Entitäten* aktiviert werden.

### Wie die Karte dein Netzwerk erkennt

**Hierarchie (wer hängt woran).** Für jedes Gerät nimmt die Karte die erste Angabe, die vorhanden ist:

1. `devices[].parent` aus der Karte (im Editor „Übergeordnetes Gerät“)
2. die Beziehung aus der Geräte-Registry von Home Assistant
3. mit UniFi Network+: die erkannte Portbelegung (siehe unten)
4. bei `auto_parent: true` eine Faustregel: Switches hängen am Gateway und alle anderen Geräte am einzigen Switch. Gibt es mehrere Switches, hängen sie am Gateway, bis du per `parent` den richtigen Switch zuweist.

**Port (für PoE- und Datenwerte).** Die Werte einer Verbindung kommen von den Port-Sensoren des übergeordneten Geräts. Welcher Port gemeint ist, steht in `devices[].switch_port` oder wird mit UniFi Network+ automatisch erkannt. Die Sensoren findet die Karte an ihrer Art oder am Namen („Port 5 PoE Power“, „… Download“, „… RX“). Passen die Namen nicht, gibst du `poe_entity`, `down_entity` und `up_entity` am Gerät direkt an. Ein Port-Sensor misst aus Sicht des Switches: Empfang am Port ist der Upload des angeschlossenen Geräts. Die Karte rechnet das um. Sind die Pfeile trotzdem vertauscht, setze `swap_port_direction: true`.

**Mit UniFi Network+.** Die Karte liest Geräte aus der Core-Integration und aus Network+, auch wenn beide parallel laufen. Gleichnamige Geräte werden zusammengeführt. Network+ bringt diese Erkennung mit:

- **Portbelegung:** Die Sensoren „Port N Link Speed“ nennen das Gerät am anderen Kabelende. Damit ordnet die Karte Access Points, Kameras und Switches dem richtigen Port zu. Mehrere Ports zum selben Gerät gelten als Link Aggregation.
- **Uplink:** Der Sensor „Uplink“ je Access Point und Switch (ab Network+ 0.3, standardmäßig aktiv) nennt das übergeordnete Gerät und den Port. Er reicht auch ohne Link-Speed-Sensoren und erkennt Switches, die an einem anderen Switch hängen. Sind beide Quellen da, gewinnen die Link-Speed-Sensoren.
- **Benannte Ports:** In UniFi umbenannte Ports („NAS“) funktionieren ebenfalls. In `switch_port` kannst du dann den Namen eintragen.
- **WAN-Durchsatz und WAN-Latenz** für die Internet- und Ping-Kacheln.

Manuelle Angaben haben immer Vorrang vor der Erkennung.

**Automatische Erkennung im Editor.** Der Button **„Automatische Erkennung neu starten“** (unter der Geräteliste) schreibt alles Erkannte in die Konfiguration: je UniFi-Gerät einen Eintrag in `devices`, die Ping-Sensoren in `latency_entities` und die Internet-Sensoren. Außerdem setzt er `managed: true`. Ab dann zeigt die Karte nur, was in der Liste steht. Ein gelöschter Eintrag blendet das Gerät also aus. Ein erneuter Klick aktualisiert nur die Felder, die die Erkennung selbst geschrieben hat (gemerkt unter `auto_detected`), etwa nach dem Umstecken eines Kabels. Eigene Werte bleiben unangetastet. Bei einer neuen Karte läuft die Erkennung beim ersten Öffnen des Editors einmal von selbst. Mit `managed: false` zeigt die Karte wieder alles an.

Unabhängiges Community-Projekt ohne Verbindung zu Ubiquiti oder Home Assistant. UniFi ist eine Marke der Ubiquiti Inc. Lizenz: [AGPL-3.0-only](https://github.com/BeGiBue/home-assistant-unifi-card/blob/main/LICENSE).
