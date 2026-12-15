# Caritas Hønefoss

Hovedside og arbeidsområde kjører på https://caritas.katolsk.workers.dev. Kilde i portal/. Eldre public/ og kurs/ er historiske prototyper. Ikke rull dem ut over hovedsiden.

## Bruk

- /norsk viser påmeldinger fra kursmodulen. Under Frivillig → Norskkurs oppretter man kurset, velger kapasitet, legger inn samlinger og limer inn deltakere fra Excel. Alternativt kan et tomt kurs lese én original KStud-fil (.xlsx). Fremmøte inkluderer også deltakere. Kontroller før lagring. Ikke importer begge. Ingen direkte innsending til KStud.
- /bidra samler frivillighet og gaver. Henvendelser går via e-post.
- /frivillig er inngangen til oppslag, vakter, kurs og register. Interne aktiviteter er synlige for alle innloggede. Én vakt per person per aktivitet. Avpublisering varsler ingen. En datoflytting endrer også datoen for alle som har tatt vakt.
- /minside åpner egne kontaktopplysninger. Personer er en egen katalog med e-post som nøkkel. Import oppretter ingen konto. Kursdata er adskilt fra katalogen.
- /admin åpner nettsider. Utkast erstatter ikke siste publiserte versjon. Endringer fra historikk lagres som ny versjon. Offentlige innlegg vises på forsiden. Interne innlegg vises kun etter innlogging. Publiser aldri personopplysninger i et innlegg eller åpne kursfelt. Gamle versjoner blir liggende.
- /demo viser en separat demo uten database. Bruk kun fiktive opplysninger.

## Drift

Kjør npm install og npm test i portal/ med Node 26. Testene bruker SQLite i minnet og simulerer identitet. Test også reell innlogging, utlogging og KStud-import før ordinær bruk. Avklar behandling, sletting, sikkerhetskopi og gjenoppretting. Ingen persondata i Git. Ikke bruk request-body-logging.

Publiser portal/site.mjs som én ES-modul uten minifisering eller omskriving av funksjonsnavn. Klientkode benytter Function.toString(). Opprett D1 med portal/schema.sql for ny installasjon. Bind DB, OWNER (systemansvarlig, e-post i små bokstaver) og AUD (audience fra Access). Access må beskytte /frivillig med navngitte adresser. Sjekk utsteder i authorized. Legg hver ny bruker til både i Access og under Tilgang. Fjerning fra Tilgang stanser tilgang i Worker. Fjern også personen i Access. Tilgang til nettsider gir ikke kursrettigheter.

Demoen er en egen Worker uten bindinger (portal/demo.mjs). Tidligere caritas-kurs bruker portal/legacy.mjs uten database. Ved domenebytte må Access, AUD, demoens frame-ancestors og viderekoblinger oppdateres. Appmanifestet omfatter hele domenet. Ingen persondata i frakoblet mellomlager.

## Demo

I portal/ kjører du npm run build etter endringer i site.mjs. Dette henter felles visninger, stilark, skjemaer, validering og eksport fra hovedløsningen inn i demo.mjs. demo-client.js gir eksempeldata og lokal lagring i sessionStorage. Ved nye spørringer i site.mjs må også memory() oppdateres. Kjør npm test og publiser demo.mjs som caritas-demo, uten noen bindinger. Kjør node demo-test.mjs --live etterpå. Testen laster sidene og bruker en simulert nettleser med isolert tilstand.
