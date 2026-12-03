# Zanzara Tigre

Giorno 4 di "Videogiochi della mia infanzia". Una zanzara tigre vola di notte tra i balconi, schivando le racchette elettriche. Un tasto solo. Genere one-tap flapper (ispirato a Flappy Bird), tema e grafica originali disegnati nel codice, audio Web Audio.

- `bun run dev` → http://localhost:5350 · `bun run check` · `itch/shots.sh` (screenshot + copertina) · `../tools/itch-push.sh zanzara-tigre`
- Progressione: ogni 10 punti un ostacolo nuovo con cartello (10 racchetta agitata, 20 zampirone, 30 lampada blu che attira, 40 geco con la lingua, 50 doppia racchetta, 60+ tutto mischiato); velocità e varco si stringono fino a ~70; dopo 50 si sale sui tetti, a 100 è l'alba. "PELO!" con rallentatore quando passi a meno di 5 px. Easter egg: dopo la racchetta 42 c'è una finestra aperta con la paperella del canale (`public/art/paperella.webp`, scontornata da `dacoder/brand/quackbot/ref-duck.png`): volaci dentro, la punge, parte il rickroll (il video ufficiale da YouTube dal ritornello, ~9 s, un tocco lo chiude dopo 2,5 s; mai con `?bot`, `?cover`, `?norick`) e la zanzara diventa d'oro.
- Prove: `?bot` gioca da solo (`&egg` punta alla finestra), `?via` salta il titolo, `?x=20` simulazione 20× più veloce, `?da=N` parte dal punteggio N, `?touch` barra comandi da desktop, `?muto`, `?cover` copertina. `window.zt` per lo stato (`zt.runs`: punteggio, causa e oro di ogni partita).
- Classifica: `src/scores.ts`, gioco `zanzara-tigre`.
