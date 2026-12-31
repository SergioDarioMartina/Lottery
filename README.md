# Lottery

Strumento per condurre un’estrazione in presenza, con un palco animato e un tabellone dei risultati. Funziona in italiano, anche senza Internet.

**Versione online:** [https://sergiodariomartina.github.io/Lottery/](https://sergiodariomartina.github.io/Lottery/)

In alternativa, apri `index.html` in un browser aggiornato oppure apri `http://localhost/Lottery/` con Apache avviato se la cartella è dentro `htdocs` di XAMPP.

## Preparazione

Usa **Scuro** e **Chiaro** in cima alla pagina per cambiare tema. Lottery ricorda la scelta nello stesso browser. Il pulsante **Istruzioni** apre in qualsiasi momento la guida interna al programma.

1. Indica il totale dei biglietti venduti, da 1 a 15.000, e il numero di premi.
2. Scrivi i premi in ordine dal primo all’ultimo, uno per riga. Lottery elimina le righe vuote e controlla che il conteggio corrisponda. In alternativa, usa **Carica da file (.txt / .csv)** per importare la lista: nei file `.txt` vale un premio per riga; nei file `.csv` il delimitatore può essere il punto e virgola o la virgola, con eventuali virgolette intorno ai testi. Se il CSV ha le colonne **Premio**, **Biglietto** e **Descrizione** (come il file dei risultati esportato da Lottery) viene importata la descrizione; se ha posizione e descrizione, viene importata la descrizione. Dopo l’importazione il numero di premi si aggiorna in base alle righe lette.
3. Inserisci, se necessario, i biglietti da escludere, uno per riga: numeri singoli oppure intervalli, ad esempio `101-120`. Duplicati e intervalli sovrapposti vengono contati una sola volta; i valori non validi o fuori dal totale dei biglietti vengono ignorati. Lottery segnala se i biglietti disponibili sono meno dei premi.
4. Se vuoi, personalizza il titolo e carica un logo PNG, JPEG o WebP fino a 5 MB. Il logo viene ridotto entro 60 × 60 pixel.

Sotto i campi dei premi e delle esclusioni vedi subito il conteggio in tempo reale: premi inseriti rispetto a quelli richiesti, biglietti esclusi e biglietti ancora disponibili.

## Modalità prova

Prima dell’evento puoi scegliere **Modalità prova (Test)** per provare palco, animazioni, audio, proiettore e schermata riepilogativa senza rischiare nulla: sul palco compare l’avviso **MODALITÀ PROVA**, nessun dato viene salvato nel browser, l’eventuale estrazione salvata non viene sostituita e il backup non è disponibile.

La prova usa il totale dei biglietti, le esclusioni, il titolo e il logo inseriti. Se hai compilato la lista dei premi, usa quei premi; se la lasci vuota, Lottery genera dei premi di prova in base al numero di premi indicato (con valori predefiniti se i totali inseriti non sono validi). Per uscire dalla prova e tornare alla preparazione, usa **Nuova estrazione**.

## Estrazione e recupero

- Apri il palco. Ogni clic su **Estrai biglietto** o sul biglietto seleziona un vincitore tra quelli ancora disponibili, dall’ultimo premio al primo.
- Mentre il biglietto scorre, il programma blocca i clic successivi. Usa **F2** o **Metti in pausa** per fermare l’estrazione tra un premio e l’altro, e di nuovo **F2** o **Riprendi** per continuare. Dal pulsante in alto puoi attivare o disattivare l’audio; anche questa scelta viene ricordata nello stesso browser.
- Ogni vincitore viene salvato nel browser prima di animarlo. Per riprendere dopo una chiusura, torna allo stesso indirizzo con lo stesso browser e profilo, scegli **Recupera ultima estrazione** e poi **Riprendi**. Il tabellone include l’ultimo biglietto salvato, anche se la chiusura è avvenuta durante l’animazione. Il primo biglietto di una nuova estrazione sostituisce la sessione precedente.
- A estrazione conclusa trovi la **Lista premi** e la **Lista numerica** divisa in **matrici da 100** (solo per le fasce con almeno un biglietto vincente), con pulsante per stamparle o salvarle in PDF. Nella vista a matrici puoi anche attivare la **descrizione del premio** e usare **Scarica CSV per matrice** per esportare le colonne **Matrice**, **Biglietto**, **Premio** e **Descrizione**.
- Nel tabellone finale, **Cerca il tuo biglietto** dice se un numero ha vinto e mostra il premio assegnato. Segnala anche i numeri esclusi dall’estrazione.
- Nel tabellone finale, **Scarica CSV** esporta i risultati dal primo all’ultimo premio. Il file contiene le colonne **Premio**, **Biglietto** e **Descrizione**. Se Excel mostra tutto in una colonna, importa il file da **Dati → Da testo/CSV** e scegli **Punto e virgola** come delimitatore.

## Proiettore, riepilogo e backup

- Sul palco scegli **Modalità proiettore** per ingrandire il biglietto e il premio. Lottery attiva anche lo schermo intero quando il browser lo consente. Usa **Esci da proiettore** o **Esc** per rivedere il tabellone.
- A estrazione conclusa, **Schermata riepilogativa** mostra a tutto schermo, quando il browser lo consente, il podio dei primi tre premi e tutti i numeri estratti, per presentarli al pubblico. Usa **Esci da riepilogo** o **Esc** per tornare al tabellone.
- Dopo il primo premio estratto, premi **Scarica backup** dal palco o dal riquadro **Estrazione salvata**. Il file JSON contiene premi, biglietti esclusi, risultati già estratti, titolo e logo.
- Per riprendere su un altro dispositivo, apri Lottery e scegli **Carica backup da file** nella schermata iniziale. Il palco si riapre in pausa se ci sono premi rimasti. Se nel browser esiste già una sessione diversa, Lottery chiede conferma prima di sostituirla.
- Il file rappresenta il momento in cui è stato scaricato. Scarica una copia aggiornata dopo ciascun premio se vuoi poter ripartire dallo stato più recente.

## Condizioni d’uso

Lottery è uno **strumento di estrazione**. L’organizzatore è responsabile di verificare le norme applicabili e di provvedere alle eventuali autorizzazioni, comunicazioni al Comune e agli altri adempimenti. **Da usare solo per eventi autorizzati.** Il programma è fornito senza garanzie.

## Sviluppo

Progetto sviluppato con il supporto di strumenti di AI (Google Antigravity e ChatGPT Codex).

Per eseguire i test automatici della logica di estrazione (`draw.js`, solo per sviluppo — non servono per usare il sito):

```bash
node --test
```
