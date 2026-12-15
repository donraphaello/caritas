# Kurs og frivilligarbeid

## Før bruk
Kjør portal/schema.sql på D1 ved førstegangsoppsett eller oppgradering. Behold tilgangslisten i Access og bindingene DB, AUD og OWNER. Produksjon har en timejobb med uttrykket 5 * * * * for å fjerne navn og e-post etter arrangementsdagen i Oslo når bare statistikk skal beholdes. Test jobben og sjekk at den er aktiv etter hver utrulling. Anonymisering gjelder den aktive tabellen. Vurder også sikkerhetskopier, rutiner for sletting av andre opplysninger og registrertes rettigheter.

## Kurs
- Kursadministrator oppretter kurs, velger én eller flere kursholdere med e-post og administrerer kapasitet, samlinger og påmelding. Gi kursholdere rollen Kursholder og individuell Access-tilgang. Bare kursadministrator og systemansvarlig har KStud-rapporter. Start med fiktive data i demoen, og prøv begge eksportene i KStud.
- Deltakeren får en personlig kode ved påmelding. Registrering gir ingen tilgang til beskjeder før plassen er godkjent. Kontroller identiteten ved godkjenning, særlig når en deltaker ber om ny kode. Ingen e-postbekreftelse blir sendt. Behandle koden som et passord. Deltakeren kan bruke samme kode og e-post på neste kurs. Ved tap utstedes ny kode per kurs. Deltakeren kan logge ut og koden ligger bare i fanen. Koder lagres som SHA-256 av en tilfeldig verdi i databasen.
- Velg samling ved godkjenning for å registrere oppmøte direkte. Kursmeldinger er synlige for alle godkjente i kurset. Ikke del personlige opplysninger i dem. Deltakeren kan melde fravær og angre. Faktisk oppmøte føres separat.
- Blindkopiknappene kopierer adresser. Ingen utsendelse eller pushvarsling er aktivert.

## Frivillighet og arrangementer
Ved godkjenning erstattes søknaden av en redigerbar profil. Ved eksisterende e-post beholdes profilfeltene og oppgaver suppleres. En profil i registeret gir ingen innlogging. Aktiviteter eies av den som oppretter dem, systemansvarlig kan omfordele ansvar til andre med aktivitetsrollen. Velg mellom åpent og påmelding, samt navn eller kun antall etter avslutning. Antallet som møtte registreres separat. I navngitt historikk inkluderer kopieringsknappen bare tidligere påmeldte som ba om invitasjoner.

## Oppgaver og kategorier
Personer → Administrer kategorier er tilgjengelig for brukere med tilgang til Personer. Lagre endringer per rad. Pilene lagrer samtidig og flytter én plass. Valgene for oversikten (inkludert blindkopi) og interesseskjemaet på Bidra er uavhengige. I profilene kan alle kategorier fortsatt tildeles. Bare kategorier uten tilordninger eller ubehandlede ønsker kan slettes. Kategoriene lagres i portal_records med stabile nøkler, slik at det er trygt å endre navn.

## Bidra
Hovedsiden bruker originalfilen for Vipps #858984 som innebygd PNG. Mobilknappen peker til nøyaktig samme URL som QR-koden. Ved bytte av mottaker må både nummer, lenke og bilde oppdateres. Betalingslenken er deaktivert og QR-koden utelatt i demoen. Gateadresse, telefon og e-post ligger i den felles bunnteksten.
