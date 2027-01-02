# Test voor verkoper 26607609

Alleen voor het eigen tweede account. Geen openbare poorten. Gebruik een apart
afzenderaccount en sluit de login na gebruik. Het browserprofiel en de
pogingen blijven op het testvolume staan. Een herstart schakelt verzending uit.

Voer op de server uit als Docker-beheerder

    c=$(docker ps -q --filter label=com.docker.compose.service=mptrial)
    docker inspect "$c" --format '{{range .Mounts}}{{if eq .Destination "/state"}}{{.Source}}/login.sock{{end}}{{end}}'
    docker exec -it "$c" sh control login

Gebruik het getoonde socketpad vanaf een vertrouwde computer via SSH

    ssh -N -L 127.0.0.1:6080:/PAD/NAAR/login.sock root@85.190.105.138

Open http://127.0.0.1:6080/vnc.html en kies Connect. Controleer het domein en
log in als afzender. Accepteer of weiger cookies. Laat Chromium open.
Sluit de verbinding met Ctrl+C in beide terminals. De toegang duurt maximaal
10 minuten. Bij een afgebroken sessie de container herstarten.

In de terminal van de service mptrial in Coolify

    sh control start
    sh control status
    sh control stop

Wacht op de nulmeting vóór het plaatsen. Alleen nieuwe vermeldingen sinds
deze meting tellen mee. Eén profielpagina, minimaal één bestaande advertentie.
Maximaal drie pogingen per ronde van maximaal een uur, één per advertentie
zolang het volume bestaat. Controle iedere minuut plus verwerkingstijd.
Een klik bevestigt geen ontvangst. Bij een onvolledig profiel, fout of
onbekend formulier stopt de ronde. Een reeds uitgevoerde klik is onomkeerbaar.
