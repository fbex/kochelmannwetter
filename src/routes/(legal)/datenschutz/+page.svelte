<script lang="ts">
	import Operator from '#lib/components/Operator.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<!-- Describes what the code does. Change it together with the code, see docs/architecture.md. -->

<section>
	<h2>Kurz gesagt</h2>
	<div>
		<p>
			Kochelmannwetter hat keine Konten, keine Werbung, kein Tracking und keine Cookies, mit einer
			Ausnahme: der Bot-Prüfung vor Impressum und Datenschutz. Damit du Wetter siehst, spricht dein
			Browser direkt mit dem Hoster und zwei Wetterdiensten, im Regenradar auch mit einem
			Kartendienst. Sie erfahren dabei deine IP-Adresse, die Wetterdienste auch den ungefähren Ort
			und der Kartendienst den Ausschnitt, den du ansiehst.
		</p>
	</div>
</section>

<section>
	<h2>Verantwortlich</h2>
	<div><Operator operator={data.operator} /></div>
</section>

<section>
	<h2>Beim Öffnen der Seite</h2>
	<div>
		<p>
			Die Seite liegt bei Cloudflare, Inc. in den USA. Cloudflare verarbeitet in meinem Auftrag
			deine IP-Adresse, die aufgerufene Adresse, den Zeitpunkt und technische Angaben deines
			Browsers, um die Seite auszuliefern und vor Angriffen zu schützen. Klappt eine Verbindung
			nicht, kann dein Browser den Fehler an Cloudflare melden. Ich selbst führe keine
			Zugriffsprotokolle.
		</p>
		<p>
			Vor dem Impressum und dieser Seite prüft Cloudflare, ob ein Mensch sie öffnet. Das schützt
			meine Anschrift davor, automatisch ausgelesen zu werden. Cloudflare wertet dafür technische
			Merkmale deines Browsers aus und merkt sich die bestandene Prüfung für begrenzte Zeit in dem
			Cookie „cf_clearance“.
		</p>
		<p>
			Dabei können Daten in die USA gelangen. Cloudflare ist nach dem Datenschutzrahmen zwischen der
			EU und den USA zertifiziert. Mehr in der
			<a href="https://www.cloudflare.com/privacypolicy/">Datenschutzerklärung von Cloudflare</a>.
		</p>
	</div>
</section>

<section>
	<h2>Vorhersage, Luft und Ortssuche</h2>
	<div>
		<p>
			Alles drei kommt von der OpenMeteo GmbH in der Schweiz. Für die Vorhersage und für
			Luftqualität und Pollen sendet dein Browser jeweils die Koordinaten des Ortes, auf zwei
			Nachkommastellen gerundet, also auf etwa einen Kilometer genau. Bei der Ortssuche sendet er
			den eingegebenen Text schon während des Tippens, ab zwei Zeichen. Open-Meteo sieht dabei auch
			deine IP-Adresse. Hast du schon einen Ort gewählt oder öffnest du den Link zu einem Ort,
			verbindet sich die App gleich beim Öffnen mit Open-Meteo, sonst erst, wenn du suchst oder
			deinen Standort verwendest. Kennt dein Gerät den Ort eines Links noch nicht, fragt die App ihn
			anhand seiner Nummer bei Open-Meteo ab. Öffnest du den Überblick, fragt sie die Vorhersage für
			alle Orte ab, die er zeigt, und für die Orte in Deutschland auch die Warnungen.
		</p>
		<p>
			Open-Meteo speichert nach eigenen Angaben Protokolle, die IP-Adressen und Koordinaten
			enthalten können, und löscht sie nach 90 Tagen. Für die Schweiz hat die EU-Kommission ein
			angemessenes Datenschutzniveau festgestellt. Mehr in den
			<a href="https://open-meteo.com/en/terms">Bedingungen von Open-Meteo</a>.
		</p>
	</div>
</section>

<section>
	<h2>Warnungen und Radarbilder</h2>
	<div>
		<p>
			Die amtlichen Warnungen und die Bilder des Regenradars liefert Bright Sky, ein Dienst von
			Jakob de Maeyer, der bei Hetzner in Deutschland läuft. Der Dienst bekommt deine IP-Adresse und
			dieselben gerundeten Koordinaten, aber nur bei Orten in Deutschland oder wenn das Land nicht
			bekannt ist, etwa bei deinem eigenen Standort. Die Radarbilder ruft die App erst ab, wenn du
			das Regenradar öffnest, und solange es offen ist alle paar Minuten neu.
		</p>
		<p>
			Bright Sky protokolliert nach eigenen Angaben Zeitpunkt und Anfrage samt Koordinaten, aber
			keine IP-Adressen. Fehler und einzelne Anfragen gehen ohne IP-Adresse an den Dienst Sentry in
			den USA. Mehr in der <a href="https://brightsky.dev/privacy/">
				Datenschutzerklärung von Bright Sky
			</a>.
		</p>
	</div>
</section>

<section>
	<h2>Karte im Regenradar</h2>
	<div>
		<p>
			Die Landkarte kommt von OpenFreeMap, einem Dienst der Hyperknot Software Kft. in Ungarn. Erst
			wenn du das Regenradar öffnest, lädt dein Browser dort die Kartenteile, die du ansiehst.
			OpenFreeMap bekommt dabei deine IP-Adresse, die Adresse dieser App und technische Angaben
			deines Browsers. Aus den Kartenteilen ergibt sich der angezeigte Ausschnitt, der beim Öffnen
			deinen gewählten Ort zeigt.
		</p>
		<p>
			OpenFreeMap liefert die Karte über Cloudflare aus, die eigenen Server stehen bei Hetzner in
			Deutschland und Finnland. Die Zugriffsprotokolle enthalten nach eigenen Angaben keine
			IP-Adressen, Fehlerprotokolle können sie enthalten. Beide werden nach 7 Tagen gelöscht,
			Protokolle zu Sicherheitsvorfällen nach höchstens 30 Tagen. Mehr in der
			<a href="https://openfreemap.org/privacy/">Datenschutzerklärung von OpenFreeMap</a>.
		</p>
	</div>
</section>

<section>
	<h2>Dein Standort</h2>
	<div>
		<p>
			Die App fragt erst nach deinem Standort, wenn du auf „Meinen Standort verwenden“ tippst, und
			nur mit deiner Erlaubnis im Browser. Sie rundet ihn sofort auf deinem Gerät. Den genauen
			Standort speichert und versendet sie nicht. Der gerundete bleibt als zuletzt gewählter Ort
			gespeichert und wird auch beim nächsten Besuch verwendet, bis du einen anderen Ort wählst.
		</p>
		<p>
			Die Erlaubnis kannst du jederzeit in den Einstellungen deines Browsers zurücknehmen. Wie der
			Browser den Standort bestimmt, entscheidet er selbst.
		</p>
	</div>
</section>

<section>
	<h2>Links zu Orten</h2>
	<div>
		<p>
			Die Adresse im Browser nennt den gezeigten Ort, zum Beispiel „#stuttgart-2825297“. So kannst
			du ihn als Lesezeichen speichern oder den Link teilen. Der Teil hinter dem „#“ bleibt im
			Browser, Cloudflare erfährt ihn nicht. Er kann aber wie jede Adresse im Verlauf deines
			Browsers stehen, und wer den Link von dir bekommt, sieht den Ort. „Mein Standort“ steht nie in
			der Adresse und lässt sich nicht teilen.
		</p>
		<p>
			Wenn du auf „Teilen“ tippst, öffnet sich das Menü deines Geräts oder der Link landet in der
			Zwischenablage. Wohin er geht, entscheidest du, und die App erfährt es nicht.
		</p>
	</div>
</section>

<section>
	<h2>Auf deinem Gerät</h2>
	<div>
		<p>
			Im lokalen Speicher deines Browsers liegen deine Favoriten, der zuletzt gewählte Ort und das
			gewählte helle oder dunkle Design, damit du sie beim nächsten Besuch wiederfindest. Ich habe
			darauf keinen Zugriff. Die Einträge bleiben, bis du die Websitedaten im Browser löschst.
		</p>
		<p>
			Damit die App auch ohne Netz startet, speichert dein Browser außerdem eine Kopie der App und
			die letzte Vorhersage von bis zu zwölf Orten. Die Vorhersage für deinen Standort löscht die
			App, sobald du einen anderen Ort wählst.
		</p>
	</div>
</section>

<section>
	<h2>Rechtsgrundlagen</h2>
	<div>
		<p>
			Die Seite auszuliefern und Wetter und Karte abzurufen beruht auf meinem berechtigten
			Interesse, eine funktionierende und sichere Wetter-App anzubieten (Art. 6 Abs. 1 Buchst. f
			DSGVO). Deinen Standort verwende ich mit deiner Einwilligung (Art. 6 Abs. 1 Buchst. a DSGVO).
			Der lokale Speicher und das Cookie der Bot-Prüfung sind für die gewünschten Funktionen und
			Seiten nötig (§ 25 Abs. 2 Nr. 2 TDDDG).
		</p>
	</div>
</section>

<section>
	<h2>Deine Rechte</h2>
	<div>
		<p>
			Du hast das Recht auf Auskunft, Berichtigung, Löschung, Einschränkung der Verarbeitung und
			Datenübertragbarkeit. Du kannst der Verarbeitung aus berechtigtem Interesse widersprechen und
			eine Einwilligung für die Zukunft widerrufen. Außerdem kannst du dich bei einer
			Datenschutz-Aufsichtsbehörde beschweren.
		</p>
		<p>Stand: Dezember 2026</p>
	</div>
</section>
