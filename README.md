# FC Bayern Spielplan

Eine statische Website für FC Bayern Spiele, Wettbewerbsfilter und eine Abokarte für Deutschland.

## Start

Öffne `index.html` direkt im Browser oder starte einen lokalen Server:

```powershell
python -m http.server 8080
```

Danach `http://localhost:8080` aufrufen.

## Datenquelle

- Spielplan und Ergebnisse: [OpenLigaDB](https://api.openligadb.de)
- Übertragungsrechte: nicht von OpenLigaDB bereitgestellt. Die app enthält eine verifizierte Auswahl für Deutschland und prüft alle weiteren Fälle als Einschätzung.
- Aktueller Senderplan: [bundesliga.com TV-Plan](https://www.bundesliga.com/de/bundesliga/news/bundesliga-spiele-im-fernsehen-tv-sender-rtl-dazn-sky-prime-363)

Die Abokarte speichert die Auswahl lokal im Browser.

## Abo-Planer

Spiele per „Merken“ auswählen (über alle Wettbewerbe der Saison). Der Planer prüft alle Kombinationen aus
Amazon Prime, DAZN und WOW, wählt die günstigste und legt die Abo-Monate so, dass möglichst viele Spiele in
einen Monat fallen (Start am Tag des ersten noch nicht abgedeckten Spiels). Senderregeln und Preise stehen in
`app.js` (`getBroadcast`, `providers`) und müssen bei neuen Rechtezyklen bzw. Preisänderungen angepasst werden.
