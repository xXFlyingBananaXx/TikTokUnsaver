# TikTok Saves-Räumer

Nimmt die Videos aus deinen TikTok-Favoriten (Saves) zurück. Nur dein Speichern
verschwindet — die Videos selbst, fremde Konten und deine Likes bleiben unberührt.

Prototyp: funktioniert, Oberfläche roh.

## Installieren (iPhone, ohne Rechner)

1. In FlareStore unter Sources diese Adresse hinzufügen:
   https://raw.githubusercontent.com/xXFlyingBananaXx/TikTokUnsaver/main/apps.json
2. Saves-Räumer öffnen, IPA laden, mit deinem Zertifikat signieren, installieren.
3. In der App bei TikTok einloggen, im WebView dein Profil → Favoriten öffnen,
   dann Scannen und Saves entfernen.

Die IPA wird von GitHub Actions gebaut (unsigned) und von FlareStore signiert.
Jeder Push auf main baut neu; die neueste Version liegt unter
https://github.com/xXFlyingBananaXx/TikTokUnsaver/releases/latest.

## In der App

- Scannen: zeigt Konto und Anzahl deiner Saves
- Saves entfernen: nimmt bis zu 25 auf einmal zurück, danach erneut tippen
- Stop: hält nach dem aktuellen Eintrag an
- Debug: zeigt, was das Skript auf der Seite findet
- Reload: lädt TikTok neu (nach dem Login nötig)

Die App lädt tiktok.com in der Desktop-Ansicht (eigener User-Agent), weil die
mobile Ansicht keinen Favoriten-Tab hat. Login läuft über TikToks eigene Seite —
die App sieht dein Passwort nicht.

## Selbst bauen

Voraussetzung: xtool eingerichtet (siehe xtool.sh).

    xtool dev build --ipa --configuration release   # xtool/TikTokUnsaver.ipa

Die CI macht dasselbe auf einem macOS-Runner. Sie braucht kein Apple-Konto, weil
ohne Signatur gebaut wird; der Signatur-Schalter wäre --sign.

## Wie es funktioniert

web/unsaver.js läuft in der TikTok-Seite und ruft TikToks eigene
Web-Schnittstellen auf:

- /api/user/collect/item_list/ — die Favoriten, seitenweise
- /api/item/collect/ mit action=0 — ein Save zurücknehmen

Weil die Aufrufe aus der Seite selbst kommen, hängt TikToks Skript die nötige
Signatur (X-Bogus, msToken) selbst an. Wir bauen nichts nach. Genau so arbeiten
auch Unpost und die Browser-Erweiterungen.

Das Skript wird per scripts/embed.sh als Swift-String eingebettet;
TikToken.swift wird in der CI erzeugt und ist nicht eingecheckt.

## Grenzen

- Nur Favoriten. Videos, Likes, Kommentare und Verlauf sind nicht drin.
- Endgültig, kein Papierkorb.
- Pausen von 1,4–2,6 s; nach drei Ablehnungen in Folge hält das Skript an.
- App im Vordergrund lassen und das Konto währenddessen nicht benutzen.

## Nächster Schritt

Kommentare. TikTok zeigt sie im Web nur als Aktivitäten-Panel ohne feste
Adresse; falls das nicht auftaucht, ist der ehrliche Umweg der Datenexport, den
die App einliest, um jeden Kommentar gezielt aufzusuchen.
