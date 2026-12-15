# Min Caritas · Hønefoss

Interaktiv prototype for administrasjon, frivillige og kursdeltakere. Bruk bare oppdiktede data. Alle roller er åpne. Rollebytte er en demonstrasjon, ingen innlogging eller tilgangskontroll. Ingen API-nøkler, personlister eller produksjonsdata skal legges i dette offentlige repoet.

## Prøv selv

Åpne https://caritas.katolsk.workers.dev/ eller server public/ som statiske filer med en lokal HTTP-server på localhost. Ingen byggetrinn. Installer appen fra nettleserens meny eller bruk Legg til på Hjem-skjerm på iPhone.

1. Åpne en aktivitet i oversikten og tilby en ledig vakt til en frivillig.
2. Velg den samme personen via Bytt visning. Svar på forespørselen. Bytt tilbake for å se resultatet.
3. Send en demomelding til én gruppe og bekreft den som mottaker.
4. Prøv en prøvesøknad, registrer oppmøte og se rapportene.

Endringer lagres kun i localStorage på den aktuelle nettleseren. Nullstill i Bytt visning. Installerte utgaver kan ha egen lagring. Service worker mellomlagrer bare statiske appfiler. Ingen deling mellom enheter. Eksterne kanaler og skjemaimport er simulert. Ingen meldinger sendes ut.

## Drift

Cloudflare Worker caritas med statiske filer fra public/. Innhold på main og utrulling er separate steg. Publiser public/ samlet og oppdater hurtigbufferversjonen i sw.js ved endringer. Bruk HTTPS. Kjør node --test for lokale modelltester.

Før virkelig bruk trengs blant annet autentisering, serverstyrte roller per prosjekt, avklart behandlingsansvar, databehandleravtaler, sikker lagring med sletterutiner og sikkerhetskopiering og faktiske integrasjoner. Ikke flytt demodata over til produksjon.
