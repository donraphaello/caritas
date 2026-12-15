# Kurs i Caritas Hønefoss

Egen Worker caritas-kurs. Hold den adskilt fra public/ og demoens service worker. Publiser kurs.mjs direkte som ES-modul uten minifisering eller bundling. Klientkode hentes med Function.toString(). Logoen er inkludert. Sett DB til egen D1 (EU), AUD til applikasjonens audience og beskytt /admin med Cloudflare Access og individuell e-postliste. Kontroller utsteder ved flytting. Ingen reelle deltakerdata i Git eller testmiljø.

## Ny database

```sql
CREATE TABLE courses(id TEXT PRIMARY KEY, rev INTEGER, data TEXT NOT NULL);
CREATE TABLE requests(id INTEGER PRIMARY KEY, course TEXT, data TEXT, created TEXT DEFAULT CURRENT_TIMESTAMP, UNIQUE(course,data));
```

## Kontroll

Kjør npm install --no-save exceljs jsdom og node test.cjs fra kurs/ med Node 26. Testene bruker minnedatabase og simulert innlogging. Kontroller i tillegg innlogging med engangskode, lagring og gjenåpning, utlogging samt import i KStud før bruk. Avklar databehandling, tilgang, sletting og gjenoppretting før personopplysninger registreres. Offentlig skjema har ingen automatisk plassbekreftelse eller e-post. Følg med på innkommende påmeldinger og vurder spamvern før bred annonsering.

## Registrering

Opprett hvert kurs separat med semester i navnet. Bruk Flere datoer for like samlinger og Lim inn fra Excel for de seks kolonnene. Før oppmøte, lagre og last ned begge filer. Bare én samling per dato. For vårkurs må offentlig tekst inneholde kontaktinformasjon og personverninformasjon før åpning. Behandle én påmelding om gangen og lagre etter hver.